import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import prisma from '../../lib/prisma';
import { AttendanceEngine } from '../AttendanceEngine';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});

export interface AttendanceSyncJobPayload {
  deviceId: string;
  orgId: string;
}

export const attendanceWorker = new Worker('AttendanceSync', async (job: Job<AttendanceSyncJobPayload>) => {
  const { deviceId, orgId } = job.data;
  console.log(`Processing attendance logs for device: ${deviceId}, org: ${orgId}`);

  // Fetch all unprocessed logs for this device
  const unprocessedLogs = await prisma.attendanceLog.findMany({
    where: {
      deviceId,
      orgId,
      processed: false,
    },
    orderBy: {
      timestamp: 'asc', // Sort chronologically to satisfy Single-Shift bounds logic
    }
  });

  if (unprocessedLogs.length === 0) {
    console.log('No unprocessed logs found.');
    return;
  }

  // Deduplication: Actually already safely handled by Prisma @@unique constraint at insertion time!
  // Sort into daily buckets per user
  const groupedLogs = new Map<string, typeof unprocessedLogs>();

  for (const log of unprocessedLogs) {
    // Basic local calendar date grouping assumption
    const dateStr = log.timestamp.toISOString().split('T')[0];
    const key = `${log.deviceUserId}_${dateStr}`;
    
    if (!groupedLogs.has(key)) {
      groupedLogs.set(key, []);
    }
    groupedLogs.get(key)!.push(log);
  }

  for (const [key, logs] of groupedLogs.entries()) {
    const [deviceUserId, dateStr] = key.split('_');
    const date = new Date(dateStr);

    try {
      const matched = await AttendanceEngine.processDailyRecords(orgId, deviceUserId, date, logs);

      // Only mark logs processed when an employee match was found. Otherwise leave them
      // as `processed: false` so they get retried after HR pairs the deviceUserId.
      if (matched) {
        await prisma.attendanceLog.updateMany({
          where: { id: { in: logs.map(l => l.id) } },
          data: { processed: true }
        });
      }
    } catch (e) {
      console.error(`Error processing logs for user ${deviceUserId} on ${dateStr}:`, e);
    }
  }
  console.log(`Finished processing ${unprocessedLogs.length} logs for device ${deviceId}.`);
}, { connection });

// Initialize the worker setup when imported
attendanceWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed with error:`, err);
});
