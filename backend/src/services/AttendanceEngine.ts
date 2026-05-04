import prisma from '../lib/prisma';
import { isAfter, isBefore } from 'date-fns';

export class AttendanceEngine {
  /**
   * Evaluates the clock-in/out bounds based on a single-shift assumption
   */
  public static async processDailyRecords(orgId: string, deviceUserId: string, date: Date, logs: any[]): Promise<boolean> {
    // 1. Resolve employee mapping
    const employee = await prisma.employee.findUnique({
      where: {
        orgId_deviceUserId: { orgId, deviceUserId }
      }
    });

    if (!employee) {
      console.warn(`No employee mapping found for deviceUserId: ${deviceUserId} in org ${orgId}. Leaving logs unprocessed for retry.`);
      return false;
    }

    // 2. Identify the first and last log within the single-shift assumption
    // `logs` are already sorted chronologically by the worker
    const clockInLog = logs[0];
    const clockOutLog = logs[logs.length - 1];

    const clockIn = clockInLog.timestamp;

    // If there's only one punch, it's just a clock-in and clock-out remains null.
    // Otherwise, we consider the last punch as the clock-out.
    const clockOut = logs.length > 1 ? clockOutLog.timestamp : null;

    // 3. Simple Late detection (V1 MVP)
    // We arbitrarily assume shift starts at 09:00 AM local time for all.
    const shiftStart = new Date(date);
    shiftStart.setHours(9, 0, 0, 0); // 9:00 AM

    const isLate = isAfter(clockIn, shiftStart);

    // Simple Half-Day logic (Worked less than 4 hours between punch points)
    let isHalfDay = false;
    let status = isLate ? 'LATE' : 'PRESENT';

    if (clockOut) {
      const hoursWorked = (clockOut.getTime() - clockIn.getTime()) / (1000 * 60 * 60);
      if (hoursWorked < 4) {
        isHalfDay = true;
        status = 'HALF_DAY';
      }
    }

    // Since date mapping is exact per day (midnight based bounds), we save to DB
    const recordDate = new Date(date);
    recordDate.setHours(0, 0, 0, 0);

    const existingRecord = await prisma.attendanceRecord.findUnique({
      where: {
        orgId_employeeId_date: {
          orgId,
          employeeId: employee.id,
          date: recordDate
        }
      }
    });

    if (existingRecord) {
      // Only update if the bounds extend or change effectively
      await prisma.attendanceRecord.update({
        where: { id: existingRecord.id },
        data: {
          clockIn: existingRecord.clockIn && isBefore(existingRecord.clockIn, clockIn) ? existingRecord.clockIn : clockIn,
          clockOut: existingRecord.clockOut && clockOut && isAfter(existingRecord.clockOut, clockOut) ? existingRecord.clockOut : clockOut,
          status: existingRecord.status === 'HALF_DAY' ? 'HALF_DAY' : status as any // V1 basic overwrite
        }
      });
    } else {
      await prisma.attendanceRecord.create({
        data: {
          orgId,
          employeeId: employee.id,
          date: recordDate,
          clockIn,
          clockOut,
          status: status as any
        }
      });
    }

    return true;
  }
}
