import { Router } from "express";
import { addMinutes } from "date-fns";
import { z } from "zod";
import prisma from "../lib/prisma";
import { authenticate } from "../middleware/authenticate";
import { requireRole, requireOrgAccess } from "../middleware/roleGuard";
import { createAuditLog } from "../lib/audit";
import {
  calculateShiftHours,
  FALLBACK_SHIFT_CONFIG,
  type ShiftBreakConfig,
} from "../lib/shiftCalculator";
import {
  combineLocal,
  localDayStart,
  logicalDateKey,
  nextDateKey,
} from "../lib/datetime";

const router = Router();
router.use(authenticate, requireOrgAccess);

async function orgDayRange(orgId: string, dateInput: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return null;
  }

  const policy = await prisma.shiftPolicy.findFirst({
    where: { orgId, isDefault: true },
    select: { timezone: true },
  });
  const tz = policy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;

  const start = localDayStart(dateInput, tz);
  const end = localDayStart(nextDateKey(dateInput, tz), tz);
  return { gte: start, lt: end };
}

// ─── List attendance (HR Admin view) ─────────────────────────────────────────
router.get("/", requireRole("HR_ADMIN"), async (req, res) => {
  const { date, employeeId } = req.query as Record<string, string>;
  const range = date ? await orgDayRange(req.user.orgId!, date) : null;

  if (date && !range) {
    res.status(400).json({ error: "Invalid date filter — use YYYY-MM-DD" });
    return;
  }

  const records = await prisma.attendanceRecord.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(range ? { date: { gte: range.gte, lt: range.lt } } : {}),
      ...(employeeId ? { employeeId } : {}),
    },
    include: {
      employee: {
        select: { id: true, name: true, avatar: true, department: true },
      },
    },
    orderBy: { date: "desc" },
  });

  res.json(records);
});

// ─── My attendance (Employee view) ────────────────────────────────────────────
router.get("/my", requireRole("EMPLOYEE"), async (req, res) => {
  const records = await prisma.attendanceRecord.findMany({
    where: { orgId: req.user.orgId!, employeeId: req.user.employeeId! },
    orderBy: { date: "desc" },
    take: 30,
  });
  res.json(records);
});

// ─── Today's status for an employee ──────────────────────────────────────────
router.get("/today", requireRole("EMPLOYEE", "HR_ADMIN"), async (req, res) => {
  const employeeId =
    req.user.role === "EMPLOYEE"
      ? req.user.employeeId!
      : (req.query.employeeId as string);

  if (!employeeId) {
    res.status(400).json({ error: "employeeId required" });
    return;
  }

  // Return any active session first — covers night shifts that span midnight.
  const openRecord = await prisma.attendanceRecord.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId,
      clockIn: { not: null },
      clockOut: null,
    },
    orderBy: { clockIn: "desc" },
  });

  if (openRecord) {
    res.json(openRecord);
    return;
  }

  // No open session — look up today's completed record using the policy timezone
  // so the date matches what AttendanceEngine and clock-in stored.
  const emp = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: req.user.orgId! },
    include: { shiftPolicy: true },
  });
  const rawPolicy =
    emp?.shiftPolicy ??
    (await prisma.shiftPolicy.findFirst({
      where: { orgId: req.user.orgId!, isDefault: true },
    }));
  // const tz = rawPolicy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
  // const todayStart = localDayStart(logicalDateKey(new Date(), tz), tz);
  const tz = rawPolicy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
  const todayStart = localDayStart(logicalDateKey(new Date(), tz), tz);
 

  const record = await prisma.attendanceRecord.findFirst({
    where: { orgId: req.user.orgId!, employeeId, date: todayStart },
  });

  res.json(record ?? null);
});

// ─── Clock In ─────────────────────────────────────────────────────────────────
router.post("/clock-in", requireRole("EMPLOYEE"), async (req, res) => {
  const employeeId = req.user.employeeId!;
  const now = new Date();

  // Reject if an open session already exists (handles cross-midnight shifts too).
  const openSession = await prisma.attendanceRecord.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId,
      clockIn: { not: null },
      clockOut: null,
    },
    orderBy: { clockIn: "desc" },
  });

  if (openSession) {
    res
      .status(409)
      .json({ error: "You have an active session. Please clock out first." });
    return;
  }

  // Load shift policy to get timezone and grace window.
  const emp = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: req.user.orgId! },
    include: { shiftPolicy: true },
  });
  const rawPolicy =
    emp?.shiftPolicy ??
    (await prisma.shiftPolicy.findFirst({
      where: { orgId: req.user.orgId!, isDefault: true },
    }));

  const tz = rawPolicy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
  const startTime = rawPolicy?.startTime ?? FALLBACK_SHIFT_CONFIG.startTime;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graceMinutes: number = (rawPolicy as any)?.graceMinutes ?? 10;

  const dateKey = logicalDateKey(now, tz);
  const recordDate = localDayStart(dateKey, tz);

  const shiftStart = combineLocal(dateKey, startTime, tz);
  const graceCutoff = addMinutes(shiftStart, graceMinutes);
  const isLate = now > graceCutoff;

  // If there's already a record for today with no clock-in (e.g. ABSENT placeholder
  // created by the device worker), update it rather than creating a duplicate.
  const todayNoClockIn = await prisma.attendanceRecord.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId,
      date: recordDate,
      clockIn: null,
    },
  });

  const record = todayNoClockIn
    ? await prisma.attendanceRecord.update({
        where: { id: todayNoClockIn.id },
        data: { clockIn: now, status: isLate ? "LATE" : "PRESENT" },
      })
    : await prisma.attendanceRecord.create({
        data: {
          orgId: req.user.orgId!,
          employeeId,
          shiftPolicyId: rawPolicy?.id ?? null,
          date: recordDate,
          clockIn: now,
          status: isLate ? "LATE" : "PRESENT",
        },
      });

  if (isLate) {
    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Clock-in anomaly",
      entity: req.user.email,
      entityId: employeeId,
      details: `Late clock in at ${now.toTimeString().slice(0, 5)}`,
      performedBy: "System",
    });
  }

  res.json(record);
});

// ─── Clock Out ────────────────────────────────────────────────────────────────
router.post("/clock-out", requireRole("EMPLOYEE"), async (req, res) => {
  const employeeId = req.user.employeeId!;
  const now = new Date();

  // Find the latest open session — works for same-day and cross-midnight shifts.
  const existing = await prisma.attendanceRecord.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId,
      clockIn: { not: null },
      clockOut: null,
    },
    orderBy: { clockIn: "desc" },
  });

  if (!existing) {
    res.status(400).json({
      error: "No active clock-in session found. Please clock in first.",
    });
    return;
  }

  // Load employee's assigned shift policy (fall back to org default, then built-in fallback).
  const emp = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: req.user.orgId! },
    include: { shiftPolicy: true },
  });
  const rawPolicy =
    emp?.shiftPolicy ??
    (await prisma.shiftPolicy.findFirst({
      where: { orgId: req.user.orgId!, isDefault: true },
    }));

  const policyConfig: ShiftBreakConfig = rawPolicy
    ? {
        startTime: rawPolicy.startTime,
        endTime: rawPolicy.endTime,
        halfDayThresholdMinutes: rawPolicy.halfDayThresholdMinutes,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakMinutes: (rawPolicy as any).breakMinutes ?? 0,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakPolicy: (rawPolicy as any).breakPolicy ?? "NONE",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakStartTime: (rawPolicy as any).breakStartTime ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        breakEndTime: (rawPolicy as any).breakEndTime ?? null,
        timezone: rawPolicy.timezone,
      }
    : FALLBACK_SHIFT_CONFIG;

  const calc = calculateShiftHours(existing.clockIn!, now, policyConfig);

  // Carry forward LATE status if set at clock-in; only override to HALF_DAY.
  const newStatus = calc.isHalfDay ? "HALF_DAY" : existing.status;

  const existingOtStatus = (
    existing as typeof existing & { overtimeStatus?: string | null }
  ).overtimeStatus;

  const record = await prisma.attendanceRecord.update({
    where: { id: existing.id },
    data: {
      clockOut: now,
      grossHours: calc.grossHours,
      breakHours: calc.breakHours,
      hours: calc.netHours,
      overtime: calc.overtimeHours,
      status: newStatus,
      ...(calc.overtimeHours > 0 && !existingOtStatus
        ? { overtimeStatus: "PENDING" as const }
        : {}),
    },
  });

  if (calc.overtimeHours > 0) {
    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Overtime flagged",
      entity: req.user.email,
      entityId: employeeId,
      details: `${calc.overtimeHours.toFixed(2)}h overtime logged`,
      performedBy: "System",
    });
  }

  res.json(record);
});

router.post("/manual", requireRole("HR_ADMIN"), async (req, res) => {
  const schema = z.object({
    employeeId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    clockIn: z.string().min(1),
    clockOut: z.string().min(1),
    status: z.enum(["PRESENT", "ABSENT", "LATE", "HALF_DAY"]).optional(),
    notes: z.string().nullable().optional(),
    overtimeStatus: z.enum(["APPROVED", "REJECTED"]).optional(),
    overtimeNote: z.string().trim().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const employee = await prisma.employee.findFirst({
    where: { id: parsed.data.employeeId, orgId: req.user.orgId! },
    include: { shiftPolicy: true },
  });

  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  const rawPolicy =
    employee.shiftPolicy ??
    (await prisma.shiftPolicy.findFirst({
      where: { orgId: req.user.orgId!, isDefault: true },
    }));

  const timezone = rawPolicy?.timezone ?? FALLBACK_SHIFT_CONFIG.timezone;
  const recordDate = localDayStart(parsed.data.date, timezone);
  const nextRecordDate = localDayStart(
    nextDateKey(parsed.data.date, timezone),
    timezone,
  );

  const existingRecord = await prisma.attendanceRecord.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId: employee.id,
      date: { gte: recordDate, lt: nextRecordDate },
    },
  });

  if (existingRecord) {
    res.status(409).json({
      error:
        "An attendance record already exists for this employee on that date",
    });
    return;
  }

  const clockIn = new Date(parsed.data.clockIn);
  const clockOut = new Date(parsed.data.clockOut);

  if (Number.isNaN(clockIn.getTime()) || Number.isNaN(clockOut.getTime())) {
    res.status(400).json({ error: "Invalid clock-in or clock-out value" });
    return;
  }

  if (clockOut <= clockIn) {
    res.status(400).json({ error: "Clock-out must be after clock-in" });
    return;
  }

  const policyConfig: ShiftBreakConfig = rawPolicy
    ? {
        startTime: rawPolicy.startTime,
        endTime: rawPolicy.endTime,
        halfDayThresholdMinutes: rawPolicy.halfDayThresholdMinutes,
        breakMinutes: rawPolicy.breakMinutes,
        breakPolicy: rawPolicy.breakPolicy,
        breakStartTime: rawPolicy.breakStartTime ?? null,
        breakEndTime: rawPolicy.breakEndTime ?? null,
        timezone: rawPolicy.timezone,
      }
    : FALLBACK_SHIFT_CONFIG;

  const calc = calculateShiftHours(clockIn, clockOut, policyConfig);
  const overtimeStatus =
    parsed.data.overtimeStatus ??
    (calc.overtimeHours > 0 ? ("PENDING" as const) : undefined);
  const status =
    parsed.data.status ??
    (calc.isHalfDay ? ("HALF_DAY" as const) : ("PRESENT" as const));

  const created = await prisma.attendanceRecord.create({
    data: {
      orgId: req.user.orgId!,
      employeeId: employee.id,
      shiftPolicyId: rawPolicy?.id ?? null,
      date: recordDate,
      clockIn,
      clockOut,
      grossHours: calc.grossHours,
      breakHours: calc.breakHours,
      hours: calc.netHours,
      overtime: calc.overtimeHours,
      status,
      notes: parsed.data.notes ?? "Manual attendance entry by HR",
      editedByHr: true,
      ...(overtimeStatus
        ? {
            overtimeStatus,
            overtimeApprovedBy:
              overtimeStatus === "PENDING" ? null : req.user.email,
            overtimeApprovedAt:
              overtimeStatus === "PENDING" ? null : new Date(),
            overtimeNote: parsed.data.overtimeNote ?? null,
          }
        : {}),
    },
    include: {
      employee: {
        select: { id: true, name: true, avatar: true, department: true },
      },
    },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Manual attendance created by HR",
    entity: employee.name,
    entityId: created.id,
    details: `date=${parsed.data.date} clockIn=${clockIn.toISOString()} clockOut=${clockOut.toISOString()} overtime=${calc.overtimeHours.toFixed(2)}h`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.status(201).json(created);
});

// ─── HR Admin manual update ───────────────────────────────────────────────────
router.patch("/:id", requireRole("HR_ADMIN"), async (req, res) => {
  const schema = z.object({
    clockIn: z.string().nullable().optional(),
    clockOut: z.string().nullable().optional(),
    status: z.enum(["PRESENT", "ABSENT", "LATE", "HALF_DAY"]).optional(),
    notes: z.string().nullable().optional(),
    overtimeStatus: z.enum(["APPROVED", "REJECTED"]).optional(),
    overtimeNote: z.string().trim().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const recordId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const record = await prisma.attendanceRecord.findFirst({
    where: { id: recordId, orgId: req.user.orgId! },
    include: { shiftPolicy: true },
  });

  if (!record) {
    res.status(404).json({ error: "Attendance record not found" });
    return;
  }

  // Resolve effective clockIn/clockOut after the patch
  const newClockIn =
    parsed.data.clockIn !== undefined
      ? parsed.data.clockIn
        ? new Date(parsed.data.clockIn)
        : null
      : record.clockIn;
  const newClockOut =
    parsed.data.clockOut !== undefined
      ? parsed.data.clockOut
        ? new Date(parsed.data.clockOut)
        : null
      : record.clockOut;

  // Recompute gross/break/net hours and overtime if both timestamps are present.
  let grossHours: number | null = null;
  let breakHours = 0;
  let hours: number | null = null;
  let overtime = 0;

  if (newClockIn && newClockOut) {
    const sp = record.shiftPolicy;
    const hrPolicyConfig: ShiftBreakConfig = sp
      ? {
          startTime: sp.startTime,
          endTime: sp.endTime,
          halfDayThresholdMinutes: sp.halfDayThresholdMinutes,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          breakMinutes: (sp as any).breakMinutes ?? 0,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          breakPolicy: (sp as any).breakPolicy ?? "NONE",
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          breakStartTime: (sp as any).breakStartTime ?? null,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          breakEndTime: (sp as any).breakEndTime ?? null,
          timezone: sp.timezone,
        }
      : FALLBACK_SHIFT_CONFIG;

    const calc = calculateShiftHours(newClockIn, newClockOut, hrPolicyConfig);
    grossHours = calc.grossHours;
    breakHours = calc.breakHours;
    hours = calc.netHours;
    overtime = calc.overtimeHours;
  }

  const isOvertimeDecision = Boolean(parsed.data.overtimeStatus);

  const updated = await prisma.attendanceRecord.update({
    where: { id: recordId },
    data: {
      ...(parsed.data.clockIn !== undefined ? { clockIn: newClockIn } : {}),
      ...(parsed.data.clockOut !== undefined ? { clockOut: newClockOut } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      grossHours,
      breakHours,
      hours,
      overtime,
      editedByHr: true,
      ...(isOvertimeDecision
        ? {
            overtimeStatus: parsed.data.overtimeStatus,
            overtimeApprovedBy: req.user.email,
            overtimeApprovedAt: new Date(),
            overtimeNote: parsed.data.overtimeNote ?? null,
          }
        : {}),
    },
    include: {
      employee: {
        select: { id: true, name: true, avatar: true, department: true },
      },
    },
  });

  const prevOtStatus = (
    record as typeof record & { overtimeStatus?: string | null }
  ).overtimeStatus;
  const otAuditPart = isOvertimeDecision
    ? ` | Overtime: ${prevOtStatus ?? "PENDING"} → ${parsed.data.overtimeStatus}`
    : "";

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Attendance record edited by HR",
    entity: record.employeeId,
    entityId: record.id,
    details: `clockIn=${newClockIn?.toISOString() ?? "null"} clockOut=${newClockOut?.toISOString() ?? "null"} status=${parsed.data.status ?? record.status}${otAuditPart}`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

export default router;
