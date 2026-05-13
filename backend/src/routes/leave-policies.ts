import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { authenticate } from "../middleware/authenticate";
import { requireRole, requireOrgAccess } from "../middleware/roleGuard";
import { createAuditLog } from "../lib/audit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

const router = Router();
router.use(authenticate, requireOrgAccess, requireRole("HR_ADMIN"));

// GET / — list all leave policies for the org
router.get("/", async (req, res) => {
  try {
    const policies = await db.orgLeavePolicy.findMany({
      where: { orgId: req.user.orgId! },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const totalAnnualDays = (policies as Array<{ totalDays: number }>).reduce((sum, p) => sum + p.totalDays, 0);
    res.json({ policies, totalAnnualDays });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load leave policies" });
  }
});

// POST / — create a leave policy
router.post("/", async (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(80),
    totalDays: z.number().int().min(0).max(365),
    isCasualFallback: z.boolean().optional().default(false),
    sortOrder: z.number().int().optional().default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    if (parsed.data.isCasualFallback) {
      await db.orgLeavePolicy.updateMany({
        where: { orgId: req.user.orgId!, isCasualFallback: true },
        data: { isCasualFallback: false },
      });
    }

    const policy = await db.orgLeavePolicy.create({
      data: { orgId: req.user.orgId!, ...parsed.data },
    });

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Leave policy created",
      entity: policy.name,
      entityId: policy.id,
      details: `${policy.totalDays} day(s)${policy.isCasualFallback ? " — casual fallback" : ""}`,
      performedBy: req.user.email,
    });

    res.status(201).json(policy);
  } catch (err: any) {
    if (err?.code === "P2002") {
      res.status(409).json({ error: "A leave policy with this name already exists." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Failed to create leave policy" });
  }
});

// PUT /:id — update a leave policy
router.put("/:id", async (req, res) => {
  const id = typeof req.params.id === "string" ? req.params.id : req.params.id[0];

  const schema = z.object({
    name: z.string().min(1).max(80).optional(),
    totalDays: z.number().int().min(0).max(365).optional(),
    isCasualFallback: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    const existing = await db.orgLeavePolicy.findFirst({
      where: { id, orgId: req.user.orgId! },
    });
    if (!existing) {
      res.status(404).json({ error: "Leave policy not found" });
      return;
    }

    if (parsed.data.isCasualFallback) {
      await db.orgLeavePolicy.updateMany({
        where: { orgId: req.user.orgId!, isCasualFallback: true, id: { not: id } },
        data: { isCasualFallback: false },
      });
    }

    const policy = await db.orgLeavePolicy.update({
      where: { id },
      data: parsed.data,
    });

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Leave policy updated",
      entity: policy.name,
      entityId: policy.id,
      details: `${policy.totalDays} day(s)`,
      performedBy: req.user.email,
    });

    res.json(policy);
  } catch (err: any) {
    if (err?.code === "P2002") {
      res.status(409).json({ error: "A leave policy with this name already exists." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Failed to update leave policy" });
  }
});

// DELETE /:id — delete a leave policy
router.delete("/:id", async (req, res) => {
  const id = typeof req.params.id === "string" ? req.params.id : req.params.id[0];

  try {
    const existing = await db.orgLeavePolicy.findFirst({
      where: { id, orgId: req.user.orgId! },
    });
    if (!existing) {
      res.status(404).json({ error: "Leave policy not found" });
      return;
    }

    const inUse = await db.leaveRequest.count({ where: { policyId: id } });
    if (inUse > 0) {
      res.status(409).json({
        error: `Cannot delete: ${inUse} leave request(s) reference this policy.`,
      });
      return;
    }

    await db.orgLeavePolicy.delete({ where: { id } });

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Leave policy deleted",
      entity: existing.name,
      entityId: id,
      details: `${existing.totalDays} day(s)`,
      performedBy: req.user.email,
    });

    res.json({ message: "Leave policy deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete leave policy" });
  }
});

export default router;
