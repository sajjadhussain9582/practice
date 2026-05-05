import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';

const router = Router();
router.use(authenticate, requireOrgAccess);

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const baseSchema = {
  name: z.string().min(1),
  startTime: z.string().regex(TIME_REGEX, 'Time must be HH:MM'),
  endTime: z.string().regex(TIME_REGEX, 'Time must be HH:MM'),
  graceMinutes: z.number().int().min(0).max(180).optional(),
  halfDayThresholdMinutes: z.number().int().min(30).max(720).optional(),
  timezone: z.string().min(1).optional(),
  isDefault: z.boolean().optional(),
};

const createSchema = z.object(baseSchema);
const updateSchema = z.object({
  name: baseSchema.name.optional(),
  startTime: baseSchema.startTime.optional(),
  endTime: baseSchema.endTime.optional(),
  graceMinutes: baseSchema.graceMinutes,
  halfDayThresholdMinutes: baseSchema.halfDayThresholdMinutes,
  timezone: baseSchema.timezone,
  isDefault: baseSchema.isDefault,
});

router.get('/', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const policies = await prisma.shiftPolicy.findMany({
      where: { orgId: req.user.orgId! },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    res.json(policies);
  } catch (e) {
    console.error('Error listing shifts:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', requireRole('HR_ADMIN'), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    if (parsed.data.isDefault) {
      await prisma.shiftPolicy.updateMany({
        where: { orgId: req.user.orgId!, isDefault: true },
        data: { isDefault: false },
      });
    }
    const policy = await prisma.shiftPolicy.create({
      data: { ...parsed.data, orgId: req.user.orgId! },
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Shift policy created',
      entity: policy.name,
      entityId: policy.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.status(201).json(policy);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A shift with that name already exists.' });
      return;
    }
    console.error('Error creating shift:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const id = req.params.id;
  const existing = await prisma.shiftPolicy.findFirst({
    where: { id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Shift policy not found' });
    return;
  }

  try {
    if (parsed.data.isDefault === true) {
      await prisma.shiftPolicy.updateMany({
        where: { orgId: req.user.orgId!, isDefault: true, NOT: { id } },
        data: { isDefault: false },
      });
    }
    const updated = await prisma.shiftPolicy.update({
      where: { id },
      data: parsed.data,
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Shift policy updated',
      entity: updated.name,
      entityId: updated.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.json(updated);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A shift with that name already exists.' });
      return;
    }
    console.error('Error updating shift:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const id = req.params.id;
  const existing = await prisma.shiftPolicy.findFirst({
    where: { id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Shift policy not found' });
    return;
  }
  if (existing.isDefault) {
    res.status(409).json({
      error: 'Cannot delete the default shift. Make another shift the default first.',
    });
    return;
  }
  await prisma.shiftPolicy.delete({ where: { id } });
  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Shift policy deleted',
    entity: existing.name,
    entityId: existing.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });
  res.json({ message: 'Shift policy deleted' });
});

export default router;
