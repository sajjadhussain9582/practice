import { addMinutes } from "date-fns";
import prisma from "../lib/prisma";
import {
  combineLocal,
  localDayStart,
  logicalDateKey,
  nextDateKey,
  previousDateKey,
} from "../lib/datetime";
import {
  calculateShiftHours,
  FALLBACK_SHIFT_CONFIG,
  type ShiftBreakConfig,
} from "../lib/shiftCalculator";

// Two logs within this window (ms) are treated as a clock-in immediately followed
// by a clock-out — covers biometric double-scans and duplicate device pushes.
const DUPLICATE_WINDOW_MS = 60_000;

// ─── Internal type alias (Prisma infers these; we name them for readability) ──

type ResolvedPolicy = Awaited<ReturnType<typeof prisma.shiftPolicy.findFirst>>;
type AttendanceRow = Awaited<
  ReturnType<typeof prisma.attendanceRecord.findFirst>
>;

export class AttendanceEngine {
  // ─── Private helpers ─────────────────────────────────────────────────────────

  /**
   * Returns the shift-epoch date key for a raw log timestamp.
   *
   * Non-overnight shifts (09:00–17:00, 14:00–23:00): a scan belongs to its own
   * calendar date, with a 3-hour late-sitting grace window past the shift end.
   * A scan at 00:30 for a 14:00–23:00 shift is still assigned to yesterday's
   * session; a scan at 03:00+ opens a new session on its own calendar date.
   *
   * Overnight shifts (17:00–02:00): a scan before today's shift start belongs
   * to yesterday's session (e.g. a 01:30 scan when the shift starts at 17:00).
   */
  private static shiftEpochDateKey(
    timestamp: Date,
    shiftStartTime: string,
    shiftEndTime: string,
    tz: string,
  ): string {
    const logDateKey = logicalDateKey(timestamp, tz);
    const isOvernight = shiftEndTime < shiftStartTime;

    if (!isOvernight) {
      // 3-hour late-sitting grace: scans within 3 h past the previous day's
      // shift end belong to that session, not a new calendar-day session.
      const GRACE_MS = 3 * 3_600_000;
      const prevDateKey = previousDateKey(logDateKey, tz);
      const prevShiftEnd = combineLocal(prevDateKey, shiftEndTime, tz);
      if (timestamp.getTime() <= prevShiftEnd.getTime() + GRACE_MS) {
        return prevDateKey;
      }
      return logDateKey;
    }

    const shiftStartOnDate = combineLocal(logDateKey, shiftStartTime, tz);
    return timestamp >= shiftStartOnDate
      ? logDateKey
      : previousDateKey(logDateKey, tz);
  }

  /**
   * Returns the shift-end instant for a given session date, cross-midnight safe.
   * Rule 4: if endTime < startTime (HH:MM string compare) the shift crosses midnight.
   */
  private static shiftEndForDateKey(
    dateKey: string,
    startTime: string,
    endTime: string,
    tz: string,
  ): Date {
    const shiftEndDateKey =
      endTime < startTime ? nextDateKey(dateKey, tz) : dateKey;
    return combineLocal(shiftEndDateKey, endTime, tz);
  }

  /** Builds ShiftBreakConfig from a DB policy row (or fallback). */
  private static buildPolicyConfig(policy: ResolvedPolicy): ShiftBreakConfig {
    if (!policy) return FALLBACK_SHIFT_CONFIG;
    return {
      startTime: policy.startTime,
      endTime: policy.endTime,
      halfDayThresholdMinutes: policy.halfDayThresholdMinutes,
      breakMinutes: policy.breakMinutes,
      breakPolicy: policy.breakPolicy,
      breakStartTime: policy.breakStartTime ?? null,
      breakEndTime: policy.breakEndTime ?? null,
      timezone: policy.timezone,
    };
  }

  /**
   * CLOCK_IN event handler.
   * - If an ABSENT placeholder exists for the session date, updates it in place.
   * - If a record with clockIn already exists for that date, returns it (idempotent).
   * - Otherwise creates a new AttendanceRecord.
   */
  private static async clockIn(
    orgId: string,
    employeeId: string,
    shiftPolicyId: string | null,
    policy: ResolvedPolicy,
    clockInTime: Date,
    tz: string,
  ): Promise<NonNullable<AttendanceRow>> {
    const startTime = policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
    const endTime = policy?.endTime ?? FALLBACK_SHIFT_CONFIG.endTime;
    const sessionDateKey = AttendanceEngine.shiftEpochDateKey(
      clockInTime,
      startTime,
      endTime,
      tz,
    );
    // const recordDate = new Date(sessionDateKey + "T00:00:00.000Z");
    const recordDate = localDayStart(sessionDateKey, tz);

    const graceMinutes = policy?.graceMinutes ?? 10;
    const shiftStart = combineLocal(sessionDateKey, startTime, tz);
    const isLate = clockInTime > addMinutes(shiftStart, graceMinutes);
    const newStatus = isLate ? ("LATE" as const) : ("PRESENT" as const);

    // Idempotent guard: session already opened for this date (e.g. retry run).
    const alreadyOpen = await prisma.attendanceRecord.findFirst({
      where: { orgId, employeeId, date: recordDate, clockIn: { not: null } },
    });
    if (alreadyOpen) return alreadyOpen;

    // ABSENT placeholder created by a prior device scan — update instead of creating.
    const placeholder = await prisma.attendanceRecord.findFirst({
      where: { orgId, employeeId, date: recordDate, clockIn: null },
    });
    if (placeholder) {
      return prisma.attendanceRecord.update({
        where: { id: placeholder.id },
        data: { clockIn: clockInTime, status: newStatus },
      });
    }

    return prisma.attendanceRecord.create({
      data: {
        orgId,
        employeeId,
        shiftPolicyId,
        date: recordDate,
        clockIn: clockInTime,
        status: newStatus,
      },
    });
  }

  /**
   * CLOCK_OUT / AUTO_CLOSE event handler.
   * Recalculates all hour/overtime fields from the policy — no hardcoded values.
   */
  private static async clockOut(
    record: NonNullable<AttendanceRow>,
    clockOutTime: Date,
    policy: ResolvedPolicy,
    note?: string,
  ): Promise<void> {
    if (!record.clockIn) return;

    const cfg = AttendanceEngine.buildPolicyConfig(policy);
    const calc = calculateShiftHours(record.clockIn, clockOutTime, cfg);
    const newStatus = calc.isHalfDay ? ("HALF_DAY" as const) : record.status;

    await prisma.attendanceRecord.update({
      where: { id: record.id },
      data: {
        clockOut: clockOutTime,
        grossHours: calc.grossHours,
        breakHours: calc.breakHours,
        hours: calc.netHours,
        overtime: calc.overtimeHours,
        status: newStatus,
        ...(note !== undefined ? { notes: note } : {}),
        // Auto-flag new overtime for HR review; don't overwrite an existing decision.
        // (overtimeStatus is available after migration + prisma generate)
        ...(calc.overtimeHours > 0 &&
        !(record as Record<string, unknown>)["overtimeStatus"]
          ? { overtimeStatus: "PENDING" as const }
          : {}),
      },
    });
  }

  // ─── Public API ───────────────────────────────────────────────────────────────

  /**
   * Worker entry point. Processes device logs as a chronological event stream and
   * reconstructs attendance sessions from them.
   *
   * Rule 1 — Never block a clock-in: if an open session exists when a new
   *   shift-epoch starts, auto-close it at min(newClockIn, shiftEnd).
   * Rule 2 — Duplicate clock-in = implicit clock-out: two logs within
   *   DUPLICATE_WINDOW_MS are treated as clock-in + clock-out of the same scan.
   * Rule 4 — Cross-midnight: shiftEndForDateKey handles endTime < startTime.
   *
   * Returns false when no employee mapping exists (caller leaves logs unprocessed
   * for retry after HR pairs the deviceUserId).
   */
  public static async processUserLogs(
    orgId: string,
    deviceUserId: string,
    logs: { id: string; timestamp: Date }[],
  ): Promise<boolean> {
    if (logs.length === 0) return true;

    const employee = await prisma.employee.findUnique({
      where: { orgId_deviceUserId: { orgId, deviceUserId } },
      include: { shiftPolicy: true },
    });

    if (!employee) {
      console.warn(
        `No employee mapping for deviceUserId: ${deviceUserId} in org ${orgId}. Leaving logs unprocessed.`,
      );
      return false;
    }

    const policy: ResolvedPolicy =
      employee.shiftPolicy ??
      (await prisma.shiftPolicy.findFirst({
        where: { orgId, isDefault: true },
      }));

    const tz = policy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
    const shiftStartTime = policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
    const shiftEndTime = policy?.endTime ?? FALLBACK_SHIFT_CONFIG.endTime;

    // Seed with any open session from a prior (possibly interrupted) processing run.
    let openSession: NonNullable<AttendanceRow> | null =
      await prisma.attendanceRecord.findFirst({
        where: {
          orgId,
          employeeId: employee.id,
          clockIn: { not: null },
          clockOut: null,
        },
        orderBy: { clockIn: "desc" },
      });

    for (const log of logs) {
      if (!openSession) {
        // No active session → this log is a CLOCK_IN.
        openSession = await AttendanceEngine.clockIn(
          orgId,
          employee.id,
          policy?.id ?? null,
          policy,
          log.timestamp,
          tz,
        );
      } else {
        const msDiff = log.timestamp.getTime() - openSession.clockIn!.getTime();

        if (msDiff >= 0 && msDiff <= DUPLICATE_WINDOW_MS) {
          // Rule 2: back-to-back scan within 60 s — treat as implicit CLOCK_OUT.
          await AttendanceEngine.clockOut(openSession, log.timestamp, policy);
          openSession = null;
        } else {
          const openEpoch = AttendanceEngine.shiftEpochDateKey(
            openSession.clockIn!,
            shiftStartTime,
            shiftEndTime,
            tz,
          );
          const newEpoch = AttendanceEngine.shiftEpochDateKey(
            log.timestamp,
            shiftStartTime,
            shiftEndTime,
            tz,
          );

          if (newEpoch !== openEpoch) {
            // Rule 1: new log belongs to a different shift epoch — auto-close the
            // stale open session at min(newClockIn, shiftEnd), then start a new one.
            const shiftEnd = AttendanceEngine.shiftEndForDateKey(
              openEpoch,
              shiftStartTime,
              shiftEndTime,
              tz,
            );
            const autoCloseAt =
              log.timestamp < shiftEnd ? log.timestamp : shiftEnd;
            await AttendanceEngine.clockOut(
              openSession,
              autoCloseAt,
              policy,
              "AUTO_CLOSE: new session detected",
            );
            openSession = await AttendanceEngine.clockIn(
              orgId,
              employee.id,
              policy?.id ?? null,
              policy,
              log.timestamp,
              tz,
            );
          } else {
            // Same shift epoch → this log is the CLOCK_OUT for the open session.
            await AttendanceEngine.clockOut(openSession, log.timestamp, policy);
            openSession = null;
          }
        }
      }
    }

    return true;
  }

  /**
   * Rule 3 — Missing clock-out recovery.
   * Finds all open sessions (clockIn set, clockOut null, not HR-edited) and
   * closes them at min(now, shiftEnd). Called by the reconciliation cron.
   * Returns the count of sessions that were closed.
   */
  public static async reconcileOpenSessions(orgId?: string): Promise<number> {
    const now = new Date();

    const openSessions = await prisma.attendanceRecord.findMany({
      where: {
        ...(orgId ? { orgId } : {}),
        clockIn: { not: null },
        clockOut: null,
        editedByHr: false,
      },
      include: { shiftPolicy: true },
    });

    let closed = 0;

    for (const session of openSessions) {
      if (!session.clockIn) continue;

      const policy = session.shiftPolicy;
      const tz = policy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
      const startTime = policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
      const endTime = policy?.endTime ?? FALLBACK_SHIFT_CONFIG.endTime;

      const sessionDateKey = AttendanceEngine.shiftEpochDateKey(
        session.clockIn,
        startTime,
        endTime,
        tz,
      );
      const shiftEnd = AttendanceEngine.shiftEndForDateKey(
        sessionDateKey,
        startTime,
        endTime,
        tz,
      );

      // Only reconcile sessions where the shift window has already passed.
      if (now <= shiftEnd) continue;

      const autoCloseAt = shiftEnd;
      // Guard: don't close if clockIn is at or after the computed shiftEnd
      // (e.g. data error), which would produce zero or negative hours.
      if (session.clockIn >= autoCloseAt) continue;

      await AttendanceEngine.clockOut(
        session,
        autoCloseAt,
        policy,
        "AUTO_CLOSE: reconciliation",
      );
      closed++;
    }

    return closed;
  }

  /**
   * @deprecated Use processUserLogs (event-driven) instead.
   * Retained for callers that pass a pre-grouped daily batch directly.
   */
  public static async processDailyRecords(
    orgId: string,
    deviceUserId: string,
    _legacyDate: Date,
    logs: { timestamp: Date }[],
    sessionDateKeyOverride?: string,
  ): Promise<boolean> {
    if (logs.length === 0) return true;

    const employee = await prisma.employee.findUnique({
      where: { orgId_deviceUserId: { orgId, deviceUserId } },
      include: { shiftPolicy: true },
    });

    if (!employee) {
      console.warn(
        `No employee mapping for deviceUserId: ${deviceUserId} in org ${orgId}. Leaving logs unprocessed.`,
      );
      return false;
    }

    const policy: ResolvedPolicy =
      employee.shiftPolicy ??
      (await prisma.shiftPolicy.findFirst({
        where: { orgId, isDefault: true },
      }));

    const tz = policy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
    const startTime = policy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
    const graceMinutes = policy?.graceMinutes ?? 10;

    const dateKey =
      sessionDateKeyOverride ?? logicalDateKey(logs[0].timestamp, tz);
    const recordDate = new Date(dateKey + "T00:00:00.000Z");

    const clockIn = logs[0].timestamp;
    const clockOut = logs.length > 1 ? logs[logs.length - 1].timestamp : null;

    const shiftStart = combineLocal(dateKey, startTime, tz);
    const isLate = clockIn > addMinutes(shiftStart, graceMinutes);

    let status: "PRESENT" | "LATE" | "HALF_DAY" = isLate ? "LATE" : "PRESENT";
    let grossHours: number | null = null;
    let breakHours = 0;
    let hours: number | null = null;
    let overtime = 0;

    if (clockOut) {
      const cfg = AttendanceEngine.buildPolicyConfig(policy);
      const calc = calculateShiftHours(clockIn, clockOut, cfg);
      grossHours = calc.grossHours;
      breakHours = calc.breakHours;
      hours = calc.netHours;
      overtime = calc.overtimeHours;
      if (calc.isHalfDay) status = "HALF_DAY";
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
      if (existing.editedByHr) return true;
      await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          clockIn,
          clockOut,
          grossHours,
          breakHours,
          hours,
          overtime,
          status,
        },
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
