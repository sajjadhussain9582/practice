import { combineLocal, diffHours, logicalDateKey, nextDateKey, round2 } from './datetime';

export interface ShiftBreakConfig {
  startTime: string;
  endTime: string;
  halfDayThresholdMinutes: number;
  breakMinutes: number;
  breakPolicy: string; // "NONE" | "FIXED_MINUTES" | "FIXED_WINDOW" | "FLEXIBLE"
  breakStartTime: string | null;
  breakEndTime: string | null;
  timezone: string;
}

export interface ShiftCalcResult {
  grossHours: number;
  breakHours: number;  // hours deducted (not minutes)
  netHours: number;    // grossHours - breakHours, clamped to ≥ 0
  overtimeHours: number;
  isHalfDay: boolean;
}

/**
 * Single source of truth for shift hours / break / overtime calculation.
 * Used by AttendanceEngine (sync), clock-out route, and HR manual edit.
 */
export function calculateShiftHours(
  clockIn: Date,
  clockOut: Date,
  policy: ShiftBreakConfig,
): ShiftCalcResult {
  const tz = policy.timezone;
  const dateKey = logicalDateKey(clockIn, tz);

  const grossHours = round2(diffHours(clockIn, clockOut));

  // ── Break deduction ──────────────────────────────────────────────────────
  let deductedMinutes = 0;

  if (policy.breakPolicy === 'FIXED_MINUTES' || policy.breakPolicy === 'FLEXIBLE') {
    deductedMinutes = policy.breakMinutes;
  } else if (
    policy.breakPolicy === 'FIXED_WINDOW' &&
    policy.breakStartTime &&
    policy.breakEndTime
  ) {
    // If breakEndTime < breakStartTime (string compare valid for "HH:MM" 24h format),
    // the break window crosses midnight — breakEnd is on the next calendar day.
    const breakEndDateKey =
      policy.breakEndTime < policy.breakStartTime
        ? nextDateKey(dateKey, tz)
        : dateKey;

    const breakWindowStart = combineLocal(dateKey, policy.breakStartTime, tz);
    const breakWindowEnd = combineLocal(breakEndDateKey, policy.breakEndTime, tz);

    // Intersect the break window with the actual work period.
    const overlapStart = Math.max(clockIn.getTime(), breakWindowStart.getTime());
    const overlapEnd = Math.min(clockOut.getTime(), breakWindowEnd.getTime());
    const overlapMinutes = Math.max(0, overlapEnd - overlapStart) / 60_000;

    // Clamp at breakMinutes if set; otherwise use the full overlap.
    deductedMinutes =
      policy.breakMinutes > 0
        ? Math.min(overlapMinutes, policy.breakMinutes)
        : overlapMinutes;
  }

  const breakHours = round2(deductedMinutes / 60);
  const netHours = round2(Math.max(0, grossHours - breakHours));

  // ── Standard shift duration (cross-midnight safe) ────────────────────────
  const shiftStart = combineLocal(dateKey, policy.startTime, tz);
  // If endTime < startTime (string compare valid for "HH:MM" 24h format),
  // the shift crosses midnight — end is on the next calendar day.
  const shiftEndDateKey =
    policy.endTime < policy.startTime ? nextDateKey(dateKey, tz) : dateKey;
  const shiftEnd = combineLocal(shiftEndDateKey, policy.endTime, tz);
  const standardHours = diffHours(shiftStart, shiftEnd);

  const overtimeHours = round2(Math.max(0, netHours - standardHours));

  // Half-day is based on net hours so break time does not count toward presence.
  const isHalfDay = netHours * 60 < policy.halfDayThresholdMinutes;

  return { grossHours, breakHours, netHours, overtimeHours, isHalfDay };
}

// Fallback used when no shift policy is assigned to an employee or org.
export const FALLBACK_SHIFT_CONFIG: ShiftBreakConfig = {
  startTime: '09:00',
  endTime: '17:00',
  halfDayThresholdMinutes: 240,
  breakMinutes: 0,
  breakPolicy: 'NONE',
  breakStartTime: null,
  breakEndTime: null,
  timezone: 'Asia/Karachi',
};
