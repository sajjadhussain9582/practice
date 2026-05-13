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
    const departments = await prisma.department.findMany({
      where: { orgId: req.user.orgId! },
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    res.json(departments);
  } catch (e) {
    console.error('Error listing departments:', e);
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
    const dept = await prisma.department.create({
      data: { name: parsed.data.name, orgId: req.user.orgId! },
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Department created',
      entity: dept.name,
      entityId: dept.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.status(201).json(dept);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A department with that name already exists.' });
      return;
    }
    console.error('Error creating department:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const parsed = nameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const existing = await prisma.department.findFirst({
    where: { id: req.params.id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Department not found' });
    return;
  }
  try {
    const updated = await prisma.department.update({
      where: { id: req.params.id },
      data: { name: parsed.data.name },
    });
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Department updated',
      entity: updated.name,
      entityId: updated.id,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
    res.json(updated);
  } catch (e: any) {
    if (e.code === 'P2002') {
      res.status(409).json({ error: 'A department with that name already exists.' });
      return;
    }
    console.error('Error updating department:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const existing = await prisma.department.findFirst({
    where: { id: req.params.id, orgId: req.user.orgId! },
  });
  if (!existing) {
    res.status(404).json({ error: 'Department not found' });
    return;
  }
  await prisma.department.delete({ where: { id: req.params.id } });
  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Department deleted',
    entity: existing.name,
    entityId: existing.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });
  res.json({ message: 'Department deleted' });
});

export default router;
