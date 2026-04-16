import { Router } from 'express';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';

const router = Router();
router.use(authenticate);

// ─── HR Admin dashboard stats ─────────────────────────────────────────────────
router.get('/stats', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  // SUPER_ADMIN without orgId should see all organizations overview
  if (req.user.role === 'SUPER_ADMIN' && !req.user.orgId) {
    const [
      totalOrgs,
      totalEmployees,
      totalHRAdmins,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.employee.count(),
      prisma.user.count({ where: { role: 'HR_ADMIN' } }),
    ]);

    res.json({
      totalOrgs,
      totalEmployees,
      totalHRAdmins,
      isSuperAdminOverview: true,
    });
    return;
  }

  if (!req.user.orgId) {
    res.status(403).json({ error: 'No organization assigned' });
    return;
  }

  const orgId = req.user.orgId;
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  const [
    totalEmployees,
    activeEmployees,
    todayAttendance,
    pendingLeaves,
    recentAuditLogs,
    departmentCounts,
  ] = await Promise.all([
    prisma.employee.count({ where: { orgId } }),
    prisma.employee.count({ where: { orgId, status: 'ACTIVE' } }),
    prisma.attendanceRecord.findMany({
      where: { orgId, date: today },
      include: { employee: { select: { name: true, avatar: true, department: true } } },
    }),
    prisma.leaveRequest.count({ where: { orgId, status: 'PENDING' } }),
    prisma.auditLog.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.employee.groupBy({
      by: ['department'],
      where: { orgId, status: 'ACTIVE' },
      _count: { id: true },
    }),
  ]);

  const presentToday = todayAttendance.filter((r: { status: string }) => r.status === 'PRESENT' || r.status === 'LATE').length;
  const absentToday = activeEmployees - presentToday;

  res.json({
    totalEmployees,
    activeEmployees,
    presentToday,
    absentToday,
    pendingLeaves,
    attendanceRate: activeEmployees > 0 ? Math.round((presentToday / activeEmployees) * 100) : 0,
    todayAttendance,
    recentActivity: recentAuditLogs,
    departmentCounts: departmentCounts.map((d: { department: string; _count: { id: number } }) => ({
      dept: d.department,
      count: d._count.id,
    })),
  });
});

// ─── Employee self-service dashboard stats ────────────────────────────────────
router.get('/my-stats', requireRole('EMPLOYEE'), async (req, res) => {
  const orgId = req.user.orgId!;
  const employeeId = req.user.employeeId!;
  const today = new Date(new Date().setHours(0, 0, 0, 0));

  const [todayRecord, leaveBalance, pendingLeaves, latestPayroll] = await Promise.all([
    prisma.attendanceRecord.findUnique({
      where: { orgId_employeeId_date: { orgId, employeeId, date: today } },
    }),
    prisma.leaveBalance.findUnique({ where: { employeeId } }),
    prisma.leaveRequest.count({ where: { orgId, employeeId, status: 'PENDING' } }),
    prisma.payrollRecord.findFirst({
      where: { orgId, employeeId, status: 'PROCESSED' },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.json({
    todayRecord,
    leaveBalance,
    pendingLeaves,
    latestPayroll,
  });
});

// ─── Audit logs (HR Admin & Super Admin) ──────────────────────────────────────
router.get('/audit-logs', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const orgId = req.user.orgId!;

  const logs = await prisma.auditLog.findMany({
    where: { orgId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  res.json(logs);
});

export default router;
