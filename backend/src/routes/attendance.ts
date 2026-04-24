import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';

const router = Router();
router.use(authenticate, requireOrgAccess);

const todayDate = () => new Date(new Date().setHours(0, 0, 0, 0));

function dayRange(dateInput: string) {
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const start = new Date(parsed);
  start.setHours(0, 0, 0, 0);

  const end = new Date(parsed);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

// ─── List attendance (HR Admin view) ─────────────────────────────────────────
router.get('/', requireRole('HR_ADMIN'), async (req, res) => {
  const { date, employeeId } = req.query as Record<string, string>;
  const range = date ? dayRange(date) : null;

  if (date && !range) {
    res.status(400).json({ error: 'Invalid date filter' });
    return;
  }

  const records = await prisma.attendanceRecord.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(range ? { date: { gte: range.start, lte: range.end } } : {}),
      ...(employeeId ? { employeeId } : {}),
    },
    include: {
      employee: { select: { id: true, name: true, avatar: true, department: true } },
    },
    orderBy: { date: 'desc' },
  });

  res.json(records);
});

// ─── My attendance (Employee view) ────────────────────────────────────────────
router.get('/my', requireRole('EMPLOYEE'), async (req, res) => {
  const records = await prisma.attendanceRecord.findMany({
    where: { orgId: req.user.orgId!, employeeId: req.user.employeeId! },
    orderBy: { date: 'desc' },
    take: 30,
  });
  res.json(records);
});

// ─── Today's status for an employee ──────────────────────────────────────────
router.get('/today', requireRole('EMPLOYEE', 'HR_ADMIN'), async (req, res) => {
  const employeeId = req.user.role === 'EMPLOYEE'
    ? req.user.employeeId!
    : (req.query.employeeId as string);

  if (!employeeId) {
    res.status(400).json({ error: 'employeeId required' });
    return;
  }

  const record = await prisma.attendanceRecord.findUnique({
    where: {
      orgId_employeeId_date: {
        orgId: req.user.orgId!,
        employeeId,
        date: todayDate(),
      },
    },
  });

  res.json(record ?? null);
});

// ─── Clock In ─────────────────────────────────────────────────────────────────
router.post('/clock-in', requireRole('EMPLOYEE'), async (req, res) => {
  const employeeId = req.user.employeeId!;
  const now = new Date();
  const today = todayDate();

  const existing = await prisma.attendanceRecord.findUnique({
    where: {
      orgId_employeeId_date: { orgId: req.user.orgId!, employeeId, date: today },
    },
  });

  if (existing?.clockIn) {
    res.status(409).json({ error: 'Already clocked in today' });
    return;
  }

  const hour = now.getHours();
  const minute = now.getMinutes();
  const isLate = hour > 9 || (hour === 9 && minute > 15);

  const record = await prisma.attendanceRecord.upsert({
    where: {
      orgId_employeeId_date: { orgId: req.user.orgId!, employeeId, date: today },
    },
    update: { clockIn: now, status: isLate ? 'LATE' : 'PRESENT' },
    create: {
      orgId: req.user.orgId!,
      employeeId,
      date: today,
      clockIn: now,
      status: isLate ? 'LATE' : 'PRESENT',
    },
  });

  if (isLate) {
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Clock-in anomaly',
      entity: req.user.email,
      entityId: employeeId,
      details: `Late clock in at ${now.toTimeString().slice(0, 5)}`,
      performedBy: 'System',
    });
  }

  res.json(record);
});

// ─── Clock Out ────────────────────────────────────────────────────────────────
router.post('/clock-out', requireRole('EMPLOYEE'), async (req, res) => {
  const employeeId = req.user.employeeId!;
  const now = new Date();
  const today = todayDate();

  const existing = await prisma.attendanceRecord.findUnique({
    where: {
      orgId_employeeId_date: { orgId: req.user.orgId!, employeeId, date: today },
    },
  });

  if (!existing?.clockIn) {
    res.status(400).json({ error: 'No clock-in found for today' });
    return;
  }

  if (existing.clockOut) {
    res.status(409).json({ error: 'Already clocked out today' });
    return;
  }

  const ms = Math.max(0, now.getTime() - existing.clockIn!.getTime());
  const hours = ms / 3600000;
  const overtime = Math.max(0, hours - 8);
  const hoursRounded = Math.round(hours * 100) / 100;
  const overtimeRounded = Math.round(overtime * 100) / 100;

  const record = await prisma.attendanceRecord.update({
    where: {
      orgId_employeeId_date: { orgId: req.user.orgId!, employeeId, date: today },
    },
    data: {
      clockOut: now,
      hours: hoursRounded,
      overtime: overtimeRounded,
    },
  });

  // Flag overtime to HR
  if (overtime > 0) {
    await createAuditLog({
      orgId: req.user.orgId!,
      action: 'Overtime flagged',
      entity: req.user.email,
      entityId: employeeId,
      details: `${overtimeRounded.toFixed(2)}h overtime logged`,
      performedBy: 'System',
    });
  }

  res.json(record);
});

// ─── HR Admin manual update ───────────────────────────────────────────────────
router.patch('/:id', requireRole('HR_ADMIN'), async (req, res) => {
  const schema = z.object({
    clockIn: z.string().optional(),
    clockOut: z.string().optional(),
    status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY']).optional(),
    notes: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const recordId = typeof req.params.id === 'string' ? req.params.id : req.params.id[0];
  const record = await prisma.attendanceRecord.findFirst({
    where: { id: recordId, orgId: req.user.orgId! },
  });

  if (!record) {
    res.status(404).json({ error: 'Attendance record not found' });
    return;
  }

  const updated = await prisma.attendanceRecord.update({
    where: { id: recordId },
    data: {
      ...(parsed.data.clockIn ? { clockIn: new Date(parsed.data.clockIn) } : {}),
      ...(parsed.data.clockOut ? { clockOut: new Date(parsed.data.clockOut) } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.notes ? { notes: parsed.data.notes } : {}),
    },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Attendance record updated',
    entity: record.employeeId,
    entityId: record.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

export default router;
