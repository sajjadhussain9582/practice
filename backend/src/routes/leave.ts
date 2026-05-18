import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { authenticate } from "../middleware/authenticate";
import { requireRole, requireOrgAccess } from "../middleware/roleGuard";
import { createAuditLog } from "../lib/audit";
import { consumeLeave, reverseLeave } from "../services/LeaveEngine";
import { uploadSingleFile } from "../middleware/upload";
import {
  uploadStorageObject,
  getDocumentsBucket,
  sanitizeObjectName,
  buildStoragePath,
} from "../lib/supabaseStorage";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const router = Router();
router.use(authenticate, requireOrgAccess);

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

// ─── My leave balance — dynamic policy-based shape (Employee) ─────────────────
router.get("/balance/my", requireRole("EMPLOYEE"), async (req, res) => {
  try {
    const orgId = req.user.orgId!;
    const employeeId = req.user.employeeId!;

    const allPolicies: Array<{
      id: string;
      name: string;
      totalDays: number;
      isCasualFallback: boolean;
      sortOrder: number;
    }> = await db.orgLeavePolicy.findMany({
      where: { orgId },
      orderBy: { sortOrder: "asc" },
    });

    const employeeBalances: Array<{
      policyId: string;
      used: number;
      total: number;
    }> = await db.employeeLeaveBalance.findMany({
      where: { orgId, employeeId },
    });

    const balanceByPolicyId = new Map(
      employeeBalances.map((b) => [b.policyId, b]),
    );

    function isSeparate(name: string) {
      const l = name.toLowerCase();
      return l.includes("maternity") || l.includes("paternity");
    }

    const pooledPolicies = allPolicies.filter((p) => !isSeparate(p.name));
    const separatePolicies = allPolicies.filter((p) => isSeparate(p.name));

    const toEntry = (p: (typeof allPolicies)[0]) => {
      const b = balanceByPolicyId.get(p.id);
      const total = b ? b.total : p.totalDays;
      const used = b ? b.used : 0;
      const remaining = total - used;
      return { policyId: p.id, name: p.name, total, used, remaining };
    };

    const pooled = pooledPolicies.map(toEntry);
    const separate = separatePolicies.map((p) => {
      const b = balanceByPolicyId.get(p.id);
      const total = b ? b.total : p.totalDays;
      const used = b ? b.used : 0;
      return {
        policyId: p.id,
        name: p.name,
        total,
        used,
        remaining: total - used,
      };
    });

    const totalPool = pooled.reduce(
      (sum, p) => sum + Math.max(0, p.remaining),
      0,
    );

    const unpaidRequests: Array<{ days: number }> =
      await db.leaveRequest.findMany({
        where: { orgId, employeeId, isUnpaid: true, status: "APPROVED" },
        select: { days: true },
      });
    const unpaidDays = unpaidRequests.reduce((sum, r) => sum + r.days, 0);

    res.json({ pooled, totalPool, separate, unpaidDays });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load leave balance" });
  }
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
router.post(
  "/",
  requireRole("EMPLOYEE", "HR_ADMIN"),
  uploadSingleFile({ fieldName: "file" }),
  async (req, res) => {
    const schema = z.object({
      type: z
        .enum([
          "ANNUAL_LEAVE",
          "SICK_LEAVE",
          "PERSONAL_LEAVE",
          "MATERNITY_PATERNITY",
        ])
        .optional(),
      policyId: z.string().optional(),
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

    if (!parsed.data.type && !parsed.data.policyId) {
      res.status(400).json({ error: "Either type or policyId is required" });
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

    // Use policyId-based consumption if provided; fall back to legacy type-based flow
    let isUnpaid = false;
    let warnings: string[] = [];

    if (parsed.data.policyId) {
      try {
        const result = await consumeLeave({
          orgId: req.user.orgId!,
          employeeId,
          policyId: parsed.data.policyId,
          days,
          performedBy: req.user.email,
        });
        isUnpaid = result.isUnpaid;
        warnings = result.warnings;
      } catch (err: any) {
        res
          .status(422)
          .json({ error: err?.message ?? "Failed to process leave balance" });
        return;
      }
    }

    const request = await db.leaveRequest.create({
      data: {
        orgId: req.user.orgId!,
        employeeId,
        type: parsed.data.type ?? "ANNUAL_LEAVE",
        policyId: parsed.data.policyId ?? null,
        startDate: start,
        endDate: end,
        days,
        reason: parsed.data.reason,
        status: "PENDING",
        isUnpaid,
      },
      include: {
        employee: { select: { name: true } },
      },
    });

    let attachmentUrl: string | null = null;
    let attachmentPath: string | null = null;

    if (req.file) {
      try {
        const ts = Date.now();
        const safeName = sanitizeObjectName(req.file.originalname);
        const storagePath = buildStoragePath([
          req.user.orgId!,
          employeeId,
          "leave",
          request.id,
          `${ts}-${safeName}`,
        ]);
        const uploaded = await uploadStorageObject({
          bucket: getDocumentsBucket(),
          path: storagePath,
          body: req.file.buffer,
          contentType: req.file.mimetype,
        });
        attachmentUrl = uploaded.publicUrl;
        attachmentPath = uploaded.path;
        await db.leaveRequest.update({
          where: { id: request.id },
          data: { attachmentUrl, attachmentPath },
        });
      } catch (uploadErr) {
        console.error("Leave attachment upload failed:", uploadErr);
      }
    }

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Leave requested",
      entity: request.employee.name,
      entityId: request.id,
      details: `${(parsed.data.type ?? "policy-based").replace(/_/g, " ")} — ${days} day(s)${isUnpaid ? " (UNPAID)" : ""}`,
      performedBy: req.user.email,
    });

    res
      .status(201)
      .json({ ...request, attachmentUrl, attachmentPath, warnings });
  },
);

// ─── Approve leave request ────────────────────────────────────────────────────
router.patch("/:id/approve", requireRole("HR_ADMIN"), async (req, res) => {
  const approveSchema = z.object({
    note: z
      .preprocess(
        (value) => (typeof value === "string" ? value.trim() : value),
        z.string().max(500).optional(),
      )
      .optional(),
  });

  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const note =
    parsed.data.note && parsed.data.note.length > 0 ? parsed.data.note : null;

  const requestId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];

  const request = await db.leaveRequest.findFirst({
    where: { id: requestId, orgId: req.user.orgId! },
    include: { employee: true },
  });

  if (!request) {
    res.status(404).json({ error: "Leave request not found" });
    return;
  }

  if (request.status !== "PENDING") {
    res.status(400).json({ error: "Request is not in pending state" });
    return;
  }

  const updated = await db.leaveRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      reviewedBy: req.user.email,
      reviewNote: note,
    },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Leave approved",
    entity: request.employee.name,
    entityId: request.id,
    details: `${(request.type as string).replace(/_/g, " ")} — ${request.days} day(s)${request.isUnpaid ? " (UNPAID)" : ""}${note ? ` | ${note}` : ""}`,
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

  const request = await db.leaveRequest.findFirst({
    where: { id: requestId, orgId: req.user.orgId! },
    include: { employee: true },
  });

  if (!request) {
    res.status(404).json({ error: "Leave request not found" });
    return;
  }

  if (request.status !== "PENDING") {
    res.status(400).json({ error: "Request is not in pending state" });
    return;
  }

  // Reverse balance if policy-based
  if (request.policyId) {
    try {
      await reverseLeave({
        orgId: req.user.orgId!,
        employeeId: request.employeeId as string,
        policyId: request.policyId as string,
        days: request.days as number,
        isUnpaid: request.isUnpaid as boolean,
        performedBy: req.user.email,
      });
    } catch (err) {
      console.error("reverseLeave failed:", err);
    }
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
    details: `${(request.type as string).replace(/_/g, " ")} — ${note ?? "No reason given"}`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

export default router;
