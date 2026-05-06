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

  // Rule 5 — Idempotent ingest: the @@unique([deviceId, deviceUserId, timestamp])
  // constraint on AttendanceLog and skipDuplicates:true in the sync-scheduler
  // prevent duplicate rows from entering the DB. Here we additionally deduplicate
  // the in-memory batch by (deviceUserId, timestamp) so that any two logs with the
  // same user+time arriving in the same worker run are collapsed to one.
  const seen = new Set<string>();
  const dedupedLogs = unprocessedLogs.filter(log => {
    const key = `${log.deviceUserId}_${log.timestamp.getTime()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Group by deviceUserId only — no UTC-date split. AttendanceEngine uses the
  // policy timezone and shift-epoch logic to assign each log to the correct session,
  // which prevents night-shift sessions from being fragmented across midnight.
  const groupedLogs = new Map<string, typeof unprocessedLogs>();

  for (const log of dedupedLogs) {
    if (!groupedLogs.has(log.deviceUserId)) {
      groupedLogs.set(log.deviceUserId, []);
    }
    groupedLogs.get(log.deviceUserId)!.push(log);
  }

  for (const [deviceUserId, logs] of groupedLogs.entries()) {
    try {
      const matched = await AttendanceEngine.processUserLogs(orgId, deviceUserId, logs);

      // Only mark logs processed when an employee match was found. Otherwise leave them
      // as `processed: false` so they get retried after HR pairs the deviceUserId.
      if (matched) {
        await prisma.attendanceLog.updateMany({
          where: { id: { in: logs.map(l => l.id) } },
          data: { processed: true },
        });
      }
    } catch (e) {
      console.error(`Error processing logs for user ${deviceUserId}:`, e);
    }
  }
  console.log(`Finished processing ${unprocessedLogs.length} logs for device ${deviceId}.`);
}, { connection });

// Initialize the worker setup when imported
attendanceWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed with error:`, err);
});
