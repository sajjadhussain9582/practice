import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { authenticate } from "../middleware/authenticate";
import { requireRole, requireOrgAccess } from "../middleware/roleGuard";
import { createAuditLog } from "../lib/audit";

const router = Router();
router.use(authenticate, requireOrgAccess);

type LeaveTypeValue =
  | "ANNUAL_LEAVE"
  | "SICK_LEAVE"
  | "PERSONAL_LEAVE"
  | "MATERNITY_PATERNITY";

type LeaveBalanceField =
  | "annualLeaveUsed"
  | "sickLeaveUsed"
  | "personalLeaveUsed"
  | "maternityLeaveUsed";

const leaveBalanceFieldByType: Record<LeaveTypeValue, LeaveBalanceField> = {
  ANNUAL_LEAVE: "annualLeaveUsed",
  SICK_LEAVE: "sickLeaveUsed",
  PERSONAL_LEAVE: "personalLeaveUsed",
  MATERNITY_PATERNITY: "maternityLeaveUsed",
};

// ─── List all leave requests (HR Admin) ───────────────────────────────────────
router.get("/", requireRole("HR_ADMIN"), async (req, res) => {
  const { status, employeeId } = req.query as Record<string, string>;

  const requests = await prisma.leaveRequest.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(status ? { status: status as any } : {}),
      ...(employeeId ? { employeeId } : {}),
    },
    include: {
      employee: {
        select: { id: true, name: true, avatar: true, department: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json(requests);
});

// ─── My leave requests (Employee) ─────────────────────────────────────────────
router.get("/my", requireRole("EMPLOYEE"), async (req, res) => {
  const requests = await prisma.leaveRequest.findMany({
    where: { orgId: req.user.orgId!, employeeId: req.user.employeeId! },
    orderBy: { createdAt: "desc" },
  });
  res.json(requests);
});

// ─── My leave balance (Employee) ──────────────────────────────────────────────
router.get("/balance/my", requireRole("EMPLOYEE"), async (req, res) => {
  const balance = await prisma.leaveBalance.findUnique({
    where: { employeeId: req.user.employeeId! },
  });
  res.json(balance ?? null);
});

// ─── All leave balances (HR Admin) ────────────────────────────────────────────
router.get("/balances", requireRole("HR_ADMIN"), async (req, res) => {
  const balances = await prisma.leaveBalance.findMany({
    where: { orgId: req.user.orgId! },
    include: {
      employee: {
        select: { id: true, name: true, avatar: true, department: true },
      },
    },
  });
  res.json(balances);
});

// ─── Submit leave request ─────────────────────────────────────────────────────
router.post("/", requireRole("EMPLOYEE", "HR_ADMIN"), async (req, res) => {
  const schema = z.object({
    type: z.enum([
      "ANNUAL_LEAVE",
      "SICK_LEAVE",
      "PERSONAL_LEAVE",
      "MATERNITY_PATERNITY",
    ]),
    startDate: z.string(),
    endDate: z.string(),
    reason: z.string().optional(),
    employeeId: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const employeeId =
    req.user.role === "EMPLOYEE"
      ? req.user.employeeId!
      : parsed.data.employeeId!;

  if (!employeeId) {
    res.status(400).json({ error: "employeeId is required" });
    return;
  }

  const start = new Date(parsed.data.startDate);
  const end = new Date(parsed.data.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    res.status(400).json({ error: "Invalid startDate or endDate" });
    return;
  }

  if (end < start) {
    res.status(400).json({ error: "endDate cannot be before startDate" });
    return;
  }

  const overlapping = await prisma.leaveRequest.findFirst({
    where: {
      orgId: req.user.orgId!,
      employeeId,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { id: true },
  });

  if (overlapping) {
    res.status(409).json({
      error:
        "You already have a pending or approved leave request for the selected date range.",
    });
    return;
  }

  const days = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
  );

  const request = await prisma.leaveRequest.create({
    data: {
      orgId: req.user.orgId!,
      employeeId,
      type: parsed.data.type,
      startDate: start,
      endDate: end,
      days,
      reason: parsed.data.reason,
      status: "PENDING",
    },
    include: {
      employee: { select: { name: true } },
    },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Leave requested",
    entity: request.employee.name,
    entityId: request.id,
    details: `${parsed.data.type.replace(/_/g, " ")} — ${days} day(s)`,
    performedBy: req.user.email,
  });

  res.status(201).json(request);
});

// ─── Approve leave request ────────────────────────────────────────────────────
router.patch("/:id/approve", requireRole("HR_ADMIN"), async (req, res) => {
  const requestId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const request = (await prisma.leaveRequest.findFirst({
    where: { id: requestId, orgId: req.user.orgId! },
    include: { employee: true },
  })) as any;

  if (!request) {
    res.status(404).json({ error: "Leave request not found" });
    return;
  }

  if (request.status !== "PENDING") {
    res.status(400).json({ error: "Request is not in pending state" });
    return;
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: requestId },
    data: { status: "APPROVED", reviewedBy: req.user.email },
  });

  // Update leave balance
  const balanceField = leaveBalanceFieldByType[request.type as LeaveTypeValue];

  await prisma.leaveBalance.update({
    where: { employeeId: request.employeeId },
    data: { [balanceField]: { increment: request.days } },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Leave approved",
    entity: request.employee.name,
    entityId: request.id,
    details: `${request.type.replace(/_/g, " ")} — ${request.days} day(s)`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

// ─── Reject leave request ─────────────────────────────────────────────────────
router.patch("/:id/reject", requireRole("HR_ADMIN"), async (req, res) => {
  const rejectSchema = z.object({
    note: z
      .preprocess(
        (value) => (typeof value === "string" ? value.trim() : value),
        z.string().max(500).optional(),
      )
      .optional(),
  });

  const parsed = rejectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const note =
    parsed.data.note && parsed.data.note.length > 0 ? parsed.data.note : null;

  const requestId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const request = (await prisma.leaveRequest.findFirst({
    where: { id: requestId, orgId: req.user.orgId! },
    include: { employee: true },
  })) as any;

  if (!request) {
    res.status(404).json({ error: "Leave request not found" });
    return;
  }

  if (request.status !== "PENDING") {
    res.status(400).json({ error: "Request is not in pending state" });
    return;
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: requestId },
    data: { status: "REJECTED", reviewedBy: req.user.email, reviewNote: note },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Leave rejected",
    entity: request.employee.name,
    entityId: request.id,
    details: `${request.type.replace(/_/g, " ")} — ${note ?? "No reason given"}`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

export default router;
