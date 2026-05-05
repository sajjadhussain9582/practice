import { addMinutes } from 'date-fns';
import prisma from '../lib/prisma';
import {
  combineLocal,
  diffHours,
  localDayStart,
  logicalDateKey,
  nextDateKey,
  round2,
} from '../lib/datetime';

const FALLBACK = {
  startTime: '09:00',
  endTime: '17:00',
  graceMinutes: 10,
  halfDayThresholdMinutes: 240,
  timezone: 'Asia/Karachi',
};

export class AttendanceEngine {
  /**
   * Process a chronologically-sorted batch of raw logs for one (employee, day).
   * Returns true when the logs were applied to an attendance_records row, false
   * when no employee mapping exists yet (caller should leave logs unprocessed).
   */
  public static async processDailyRecords(
    orgId: string,
    deviceUserId: string,
    _legacyDate: Date,
    logs: { timestamp: Date }[],
  ): Promise<boolean> {
    if (logs.length === 0) return true;

    const employee = await prisma.employee.findUnique({
      where: { orgId_deviceUserId: { orgId, deviceUserId } },
      include: { shiftPolicy: true },
    });

    if (!employee) {
      console.warn(`No employee mapping found for deviceUserId: ${deviceUserId} in org ${orgId}. Leaving logs unprocessed for retry.`);
      return false;
    }

    const policy =
      employee.shiftPolicy ??
      (await prisma.shiftPolicy.findFirst({ where: { orgId, isDefault: true } }));

    const tz = policy?.timezone ?? FALLBACK.timezone;
    const startTime = policy?.startTime ?? FALLBACK.startTime;
    const endTime = policy?.endTime ?? FALLBACK.endTime;
    const graceMinutes = policy?.graceMinutes ?? FALLBACK.graceMinutes;
    const halfDayMinutes = policy?.halfDayThresholdMinutes ?? FALLBACK.halfDayThresholdMinutes;

    // Use the policy's timezone for day-keying — fixes the prior local-server-tz bug.
    const dateKey = logicalDateKey(logs[0].timestamp, tz);
    const recordDate = localDayStart(dateKey, tz);

    const clockIn = logs[0].timestamp;
    const clockOut = logs.length > 1 ? logs[logs.length - 1].timestamp : null;

    // Status calculation against shift start + grace.
    const shiftStart = combineLocal(dateKey, startTime, tz);
    const graceCutoff = addMinutes(shiftStart, graceMinutes);
    const isLate = clockIn > graceCutoff;

    let status: 'PRESENT' | 'LATE' | 'HALF_DAY' = isLate ? 'LATE' : 'PRESENT';
    let hours: number | null = null;
    let overtime = 0;

    if (clockOut) {
      const h = diffHours(clockIn, clockOut);
      hours = round2(h);
      // If endTime < startTime (string compare valid for "HH:MM" 24h format),
      // the shift crosses midnight — end is on the next calendar day.
      const shiftEndDateKey = endTime < startTime ? nextDateKey(dateKey, tz) : dateKey;
      const standard = diffHours(shiftStart, combineLocal(shiftEndDateKey, endTime, tz));
      overtime = round2(Math.max(0, h - standard));
      if (h * 60 < halfDayMinutes) status = 'HALF_DAY';
    }

    const existing = await prisma.attendanceRecord.findFirst({
      where: {
        orgId,
        employeeId: employee.id,
        shiftPolicyId: policy?.id ?? null,
        date: recordDate,
      },
    });

    if (existing) {
      // Manual HR edits are sticky — sync must not clobber them.
      if (existing.editedByHr) return true;
      await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: { clockIn, clockOut, hours, overtime, status },
      });
    } else {
      await prisma.attendanceRecord.create({
        data: {
          orgId,
          employeeId: employee.id,
          shiftPolicyId: policy?.id ?? null,
          date: recordDate,
          clockIn,
          clockOut,
          hours,
          overtime,
          status,
        },
      });
    }

    return true;
  }
}
