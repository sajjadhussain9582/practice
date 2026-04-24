import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';

const router = Router();
router.use(authenticate, requireOrgAccess);

// ─── List documents (HR Admin sees all, Employee sees own + policies) ─────────
router.get('/', requireRole('HR_ADMIN', 'EMPLOYEE'), async (req, res) => {
  const { category, employeeId } = req.query as Record<string, string>;

  const isEmployee = req.user.role === 'EMPLOYEE';

  const documents = await prisma.document.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(isEmployee
        ? {
            OR: [
              { employeeId: req.user.employeeId! },
              { category: 'POLICIES' },
              { category: 'REVIEWS', employeeId: req.user.employeeId! },
            ],
          }
        : {}),
      ...(category ? { category: category as any } : {}),
      ...(employeeId && !isEmployee ? { employeeId } : {}),
    },
    include: {
      employee: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json(documents);
});

// ─── Upload document (HR Admin) ───────────────────────────────────────────────
router.post('/', requireRole('HR_ADMIN'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    category: z.enum(['CONTRACTS', 'TAX_FORMS', 'IDENTITY', 'LEGAL', 'REVIEWS', 'POLICIES']),
    employeeId: z.string().optional(),
    fileUrl: z.string().url().optional(),
    size: z.string().optional(),
    type: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const document = await prisma.document.create({
    data: {
      ...parsed.data,
      orgId: req.user.orgId!,
      uploadedBy: req.user.email,
    },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Document uploaded',
    entity: parsed.data.name,
    entityId: document.id,
    details: `Category: ${parsed.data.category}`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.status(201).json(document);
});

// ─── Delete document ──────────────────────────────────────────────────────────
router.delete('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const documentId = typeof req.params.id === 'string' ? req.params.id : req.params.id[0];
  const document = await prisma.document.findFirst({
    where: { id: documentId, orgId: req.user.orgId! },
  });

  if (!document) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  await prisma.document.delete({ where: { id: documentId } });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Document deleted',
    entity: document.name,
    entityId: document.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json({ message: 'Document deleted' });
});

export default router;
