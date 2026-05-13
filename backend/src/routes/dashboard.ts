import { Router } from 'express';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/roleGuard';

const router = Router();
router.use(authenticate);
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ─── Super Admin / HR Admin dashboard stats ───────────────────────────────────
router.get('/stats', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  if (req.user.role === 'SUPER_ADMIN') {
    const [
      totalOrganizations,
      totalEmployees,
      totalHRAdmins,
      organizationsByPlan,
      recentOrganizationsRaw,
      recentActivityRaw,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.employee.count(),
      prisma.user.count({ where: { role: 'HR_ADMIN' } }),
      prisma.organization.groupBy({
        by: ['plan'],
        _count: { id: true },
      }),
      prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          users: {
            where: { role: 'HR_ADMIN', isActive: true },
            select: { id: true },
          },
          _count: { select: { employees: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          org: { select: { id: true, name: true, slug: true } },
        },
      }),
    ]);

    res.json({
      totalOrganizations,
      totalEmployees,
      totalHRAdmins,
      averageEmployeesPerOrg:
        totalOrganizations > 0 ? Math.round(totalEmployees / totalOrganizations) : 0,
      organizationsByPlan: organizationsByPlan.map((entry) => ({
        plan: entry.plan,
        count: entry._count.id,
      })),
      recentOrganizations: recentOrganizationsRaw.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        plan: org.plan,
        createdAt: org.createdAt,
        employeeCount: org._count.employees,
        hrAdminCount: org.users.length,
      })),
      recentActivity: recentActivityRaw.map((log) => ({
        id: log.id,
        action: log.action,
        entity: log.entity,
        details: log.details,
        performedBy: log.performedBy,
        createdAt: log.createdAt,
        org: log.org,
      })),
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
    departments,
  ] = await Promise.all([
    prisma.employee.count({ where: { orgId } }),
    prisma.employee.count({ where: { orgId, status: 'ACTIVE' } }),
    prisma.attendanceRecord.findMany({
      where: { orgId, date: today },
      include: {
        employee: {
          select: { name: true, avatar: true, department: { select: { name: true } } },
        },
      },
    }),
    prisma.leaveRequest.count({ where: { orgId, status: 'PENDING' } }),
    prisma.auditLog.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.employee.groupBy({
      by: ['departmentId'],
      where: { orgId, status: 'ACTIVE' },
      _count: { id: true },
    }),
    prisma.department.findMany({ where: { orgId }, select: { id: true, name: true } }),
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
    departmentCounts: departmentCounts.map((d) => ({
      dept: departments.find((dep) => dep.id === d.departmentId)?.name ?? d.departmentId ?? 'Unknown',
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
    prisma.attendanceRecord.findFirst({
      where: { orgId, employeeId, date: today },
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
  const logs = await prisma.auditLog.findMany({
    where: req.user.role === 'SUPER_ADMIN' ? undefined : { orgId: req.user.orgId! },
    include: req.user.role === 'SUPER_ADMIN'
      ? { org: { select: { id: true, name: true, slug: true } } }
      : undefined,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  res.json(logs);
});

export default router;
