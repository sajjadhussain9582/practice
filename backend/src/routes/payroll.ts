import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';

const router = Router();
router.use(authenticate, requireOrgAccess);

// ─── List payroll records (HR Admin) ─────────────────────────────────────────
router.get('/', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { month } = req.query as Record<string, string>;

  const records = await prisma.payrollRecord.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(month ? { month } : {}),
    },
    include: {
      employee: { select: { id: true, name: true, avatar: true, department: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json(records);
});

// ─── My payslips (Employee) ───────────────────────────────────────────────────
router.get('/my', requireRole('EMPLOYEE'), async (req, res) => {
  const records = await prisma.payrollRecord.findMany({
    where: { orgId: req.user.orgId!, employeeId: req.user.employeeId! },
    orderBy: { createdAt: 'desc' },
  });
  res.json(records);
});

// ─── Run payroll for the organization ────────────────────────────────────────
router.post('/run', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const schema = z.object({
    month: z.string().regex(/^\w+ \d{4}$/, 'Format: "April 2026"'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Month format should be e.g. "April 2026"' });
    return;
  }

  const { month } = parsed.data;
  const orgId = req.user.orgId!;

  const employees = await prisma.employee.findMany({
    where: { orgId, status: 'ACTIVE' },
  });

  if (employees.length === 0) {
    res.status(400).json({ error: 'No active employees found' });
    return;
  }

  const results = await Promise.all(
    employees.map(async (emp: { id: string; salary: number }) => {
      const existing = await prisma.payrollRecord.findUnique({
        where: { orgId_employeeId_month: { orgId, employeeId: emp.id, month } },
      });

      if (existing) return existing;

      // Calculate overtime from attendance this month
      const attendanceRecords = await prisma.attendanceRecord.findMany({
        where: { orgId, employeeId: emp.id },
      });
      const totalOvertime = attendanceRecords.reduce(
        (sum: number, r: { overtime: number }) => sum + r.overtime,
        0
      );
      const overtimePay = parseFloat((totalOvertime * (emp.salary / 160) * 1.5).toFixed(2));

      const deductions = parseFloat((emp.salary * 0.02).toFixed(2));
      const taxRate = emp.salary > 8000 ? 0.22 : emp.salary > 5000 ? 0.18 : 0.15;
      const tax = parseFloat(((emp.salary + overtimePay - deductions) * taxRate).toFixed(2));
      const netPay = parseFloat((emp.salary + overtimePay - deductions - tax).toFixed(2));

      return prisma.payrollRecord.create({
        data: {
          orgId,
          employeeId: emp.id,
          baseSalary: emp.salary,
          overtime: overtimePay,
          deductions,
          tax,
          netPay,
          status: 'PROCESSED',
          month,
        },
      });
    })
  );

  await createAuditLog({
    orgId,
    action: 'Payroll processed',
    entity: 'Organization',
    entityId: orgId,
    details: `Payroll run for ${month} — ${results.length} employees`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.status(201).json({ message: `Payroll processed for ${results.length} employees`, records: results });
});

// ─── Update a single payroll record ──────────────────────────────────────────
router.patch('/:id', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const schema = z.object({
    baseSalary: z.number().positive().optional(),
    overtime: z.number().min(0).optional(),
    deductions: z.number().min(0).optional(),
    tax: z.number().min(0).optional(),
    netPay: z.number().min(0).optional(),
    status: z.enum(['PENDING', 'PROCESSED', 'FAILED']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const recordId = typeof req.params.id === 'string' ? req.params.id : req.params.id[0];
  const record = await prisma.payrollRecord.findFirst({
    where: { id: recordId, orgId: req.user.orgId! },
    include: { employee: true },
  }) as any;

  if (!record) {
    res.status(404).json({ error: 'Payroll record not found' });
    return;
  }

  const updated = await prisma.payrollRecord.update({
    where: { id: recordId },
    data: parsed.data,
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: 'Payroll record updated',
    entity: record.employee.name,
    entityId: record.id,
    details: `${record.month} payroll manually adjusted`,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json(updated);
});

export default router;
