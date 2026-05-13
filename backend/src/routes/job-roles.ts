import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';

const router = Router();
router.use(authenticate, requireOrgAccess);

const nameSchema = z.object({ name: z.string().min(1).max(100).trim() });

router.get('/', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const jobRoles = await prisma.jobRole.findMany({
      where: { orgId: req.user.orgId! },
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    res.json(jobRoles);
  } catch (e) {
    console.error('Error listing job roles:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', requireRole('HR_ADMIN'), async (req, res) => {
  const parsed = nameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const jobRole = await prisma.jobRole.create({
      data: { name: parsed.data.name, orgId: req.user.orgId! },
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Job role created',
      entity: jobRole.name,
      entityId: jobRole.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.status(201).json(jobRole);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A job role with that name already exists.' });
      return;
    }
    console.error('Error creating job role:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const parsed = nameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const existing = await prisma.jobRole.findFirst({
    where: { id: req.params.id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Job role not found' });
    return;
  }
  try {
    const updated = await prisma.jobRole.update({
      where: { id: req.params.id },
      data: { name: parsed.data.name },
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Job role updated',
      entity: updated.name,
      entityId: updated.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.json(updated);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A job role with that name already exists.' });
      return;
    }
    console.error('Error updating job role:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const existing = await prisma.jobRole.findFirst({
    where: { id: req.params.id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Job role not found' });
    return;
  }
  await prisma.jobRole.delete({ where: { id: req.params.id } });
  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Job role deleted',
    entity: existing.name,
    entityId: existing.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });
  res.json({ message: 'Job role deleted' });
});

export default router;
