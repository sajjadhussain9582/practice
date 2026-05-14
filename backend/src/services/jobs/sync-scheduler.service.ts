
import * as cron from 'node-cron';
import prisma from '../../lib/prisma';
import { ZKTecoDeviceService } from '../zkteco/zkteco.device-service';
import { attendanceQueue } from '../queue/attendance-queue';
import { AttendanceEngine } from '../AttendanceEngine';

export class SyncSchedulerService {
  private static isRunning = false;
  private static isReconciling = false;

  public static start() {
    console.log('Starting SyncSchedulerService cron job...');

    // Dynamic interval from environment, defaults to 10 minutes
    const interval = process.env.ATTENDANCE_SYNC_INTERVAL || '*/10 * * * *';
    console.log(`Scheduling SyncSchedulerService with interval: ${interval}`);

    cron.schedule(interval, async () => {
       if (this.isRunning) {
         console.log('Previous sync still running, skipping this tick.');
         return;
       }
       this.isRunning = true;
       try {
         const devices = await prisma.device.findMany({
           where: { status: 'ONLINE', connectionMode: 'PULL' }
         });
         console.log(`Cron tick: ${devices.length} active device(s) to sync.`);

         for (const device of devices) {
           try {
             await this.syncDevice(device);
           } catch (deviceError) {
             console.error(`Error syncing device ${device.id} (${device.ipAddress}):`, deviceError);
           }
         }
       } catch (err) {
         console.error('Fatal error in cron schedule:', err);
       } finally {
         this.isRunning = false;
       }
    });

    // Rule 3 — Missing clock-out recovery.
    // Runs every 30 minutes. Finds all attendance sessions where the shift window
    // has passed but clockOut is still null (device never sent a clock-out, or the
    // employee forgot to scan out) and auto-closes them at min(now, shiftEnd).
    const reconcileInterval = process.env.ATTENDANCE_RECONCILE_INTERVAL || '*/30 * * * *';
    cron.schedule(reconcileInterval, async () => {
      if (this.isReconciling) {
        console.log('Previous reconciliation still running, skipping this tick.');
        return;
      }
      this.isReconciling = true;
      try {
        const closed = await AttendanceEngine.reconcileOpenSessions();
        if (closed > 0) {
          console.log(`Reconciliation: auto-closed ${closed} open session(s).`);
        }
      } catch (err) {
        console.error('Error during attendance reconciliation:', err);
      } finally {
        this.isReconciling = false;
      }
    });
  }

  public static async syncDevice(device: any) {
    console.log(`Initiating sync for device ${device.id} at ${device.ipAddress}`);
    const deviceService = new ZKTecoDeviceService(device.ipAddress, device.port);
    
    await deviceService.connect();
    const logs = await deviceService.getRecentAttendanceLogs();
    await deviceService.disconnect();

    console.log(`================================`);
    console.log(`[VERIFICATION] Fetched ${logs.length} logs from Device ID ${device.id}`);
    if (logs.length > 0) {
      console.log(`[VERIFICATION] Sample Log Record:`, logs[0]);
    }
    console.log(`================================`);

    if (logs.length === 0) {
      console.log(`No recent logs for device ${device.id}`);
      return;
    }

    const { count: insertedCount } = await prisma.attendanceLog.createMany({
      data: logs.map((log) => ({
        orgId: device.orgId,
        deviceId: device.id,
        deviceUserId: String(log.uid),
        timestamp: log.timestamp,
        rawPayload: JSON.parse(JSON.stringify(log)),
      })),
      skipDuplicates: true,
    });

    console.log(`Successfully imported ${insertedCount} NEW logs from device ${device.id}`);

    // Enqueue worker if there are NEW logs OR any unprocessed leftovers from prior runs
    // (e.g. logs whose deviceUserId wasn't paired to an employee yet).
    const unprocessedCount = await prisma.attendanceLog.count({
      where: { deviceId: device.id, processed: false }
    });

    if (insertedCount > 0 || unprocessedCount > 0) {
      await attendanceQueue.add('process-logs', {
        deviceId: device.id,
        orgId: device.orgId
      });
      console.log(`Job queued (new=${insertedCount}, unprocessed=${unprocessedCount}) for device ${device.id}`);
    }
  }
}
