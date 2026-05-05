import { addMinutes } from 'date-fns';
import prisma from '../lib/prisma';
import { combineLocal, localDayStart, logicalDateKey } from '../lib/datetime';
import { calculateShiftHours, FALLBACK_SHIFT_CONFIG } from '../lib/shiftCalculator';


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

    const tz = policy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
    const startTime = policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
    const graceMinutes = policy?.graceMinutes ?? 10;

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
    let grossHours: number | null = null;
    let breakHours = 0;
    let hours: number | null = null; // net hours stored in the record
    let overtime = 0;

    if (clockOut) {
      const policyConfig = {
        startTime: policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime,
        endTime: policy?.endTime ?? FALLBACK_SHIFT_CONFIG.endTime,
        halfDayThresholdMinutes: policy?.halfDayThresholdMinutes ?? FALLBACK_SHIFT_CONFIG.halfDayThresholdMinutes,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakMinutes: (policy as any)?.breakMinutes ?? 0,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakPolicy: (policy as any)?.breakPolicy ?? 'NONE',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakStartTime: (policy as any)?.breakStartTime ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakEndTime: (policy as any)?.breakEndTime ?? null,
        timezone: tz,
      };
      const calc = calculateShiftHours(clockIn, clockOut, policyConfig);
      grossHours = calc.grossHours;
      breakHours = calc.breakHours;
      hours = calc.netHours;
      overtime = calc.overtimeHours;
      if (calc.isHalfDay) status = 'HALF_DAY';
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
        data: { clockIn, clockOut, grossHours, breakHours, hours, overtime, status },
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
          grossHours,
          breakHours,
          hours,
          overtime,
          status,
        },
      });
    }

    return true;
  }
}
