import * as cron from 'node-cron';
import prisma from '../../lib/prisma';
import { ZKTecoDeviceService } from '../zkteco/zkteco.device-service';
import { attendanceQueue } from '../queue/attendance-queue';

export class SyncSchedulerService {
  public static start() {
    console.log('Starting SyncSchedulerService cron job...');
    
    // Dynamic interval from environment, defaults to 10 minutes
    const interval = process.env.ATTENDANCE_SYNC_INTERVAL || '*/10 * * * *';
    console.log(`Scheduling SyncSchedulerService with interval: ${interval}`);

    cron.schedule(interval, async () => {
       console.log('Running scheduled sync for all active devices...');
       try {
         const devices = await prisma.device.findMany({
           where: { status: 'ONLINE', connectionMode: 'PULL' }
         });

         for (const device of devices) {
           // Safeguard: Sync Isolation with try/catch
           try {
             await this.syncDevice(device);
           } catch (deviceError) {
             console.error(`Error syncing device ${device.id} (${device.ipAddress}):`, deviceError);
             // One device failure will NOT break the rest
           }
         }
       } catch (err) {
         console.error('Fatal error in cron schedule:', err);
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

    let insertedCount = 0;
    
    for (const log of logs) {
       // Safeguard: DB-Level unique constraint will reject duplicates seamlessly
       try {
         await prisma.attendanceLog.create({
           data: {
             orgId: device.orgId,
             deviceId: device.id,
             deviceUserId: String(log.uid), 
             timestamp: log.timestamp,
             rawPayload: JSON.parse(JSON.stringify(log))
           }
         });
         insertedCount++;
       } catch (e: any) {
         // Prisma unique constraint violation code is P2002
         if (e.code === 'P2002') {
           // Silently ignore duplicates
         } else {
           console.error(`Failed to insert log for ${log.uid} at ${log.timestamp}:`, e.message);
         }
       }
    }

    console.log(`Successfully imported ${insertedCount} NEW logs from device ${device.id}`);
    
    if (insertedCount > 0) {
      await attendanceQueue.add('process-logs', {
        deviceId: device.id,
        orgId: device.orgId
      });
      console.log(`Jobs added to Attendance Queue for device ${device.id}`);
    }
  }
}
