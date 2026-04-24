import { useEffect, useState } from 'react';
import { Building2, Users, UserPlus, Layers3 } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { StatCard, PageWrapper } from '../components/ui';
import {
  dashboard,
  organizations,
  type OrganizationSummary,
  type SuperAdminDashboardStats,
} from '../lib/api';
import { useAuth } from '../context/useAuth';

function normalizeSuperAdminStats(data: unknown): SuperAdminDashboardStats | null {
  if (!data || typeof data !== 'object') return null;

  const raw = data as Record<string, unknown>;
  const totalOrganizations =
    typeof raw.totalOrganizations === 'number'
      ? raw.totalOrganizations
      : typeof raw.totalOrgs === 'number'
        ? raw.totalOrgs
        : null;
  const totalEmployees = typeof raw.totalEmployees === 'number' ? raw.totalEmployees : null;
  const totalHRAdmins = typeof raw.totalHRAdmins === 'number' ? raw.totalHRAdmins : null;

  if (totalOrganizations === null || totalEmployees === null || totalHRAdmins === null) {
    return null;
  }

  return {
    isSuperAdminOverview: true,
    totalOrganizations,
    totalEmployees,
    totalHRAdmins,
    averageEmployeesPerOrg:
      typeof raw.averageEmployeesPerOrg === 'number'
        ? raw.averageEmployeesPerOrg
        : totalOrganizations > 0
          ? Math.round(totalEmployees / totalOrganizations)
          : 0,
    organizationsByPlan: Array.isArray(raw.organizationsByPlan)
      ? (raw.organizationsByPlan as SuperAdminDashboardStats['organizationsByPlan'])
      : [],
    recentOrganizations: Array.isArray(raw.recentOrganizations)
      ? (raw.recentOrganizations as SuperAdminDashboardStats['recentOrganizations'])
      : [],
    recentActivity: Array.isArray(raw.recentActivity)
      ? (raw.recentActivity as SuperAdminDashboardStats['recentActivity'])
      : [],
  };
}

function buildStatsFromOrganizations(
  orgs: OrganizationSummary[],
  recentActivity: SuperAdminDashboardStats['recentActivity'] = []
): SuperAdminDashboardStats {
  const totalOrganizations = orgs.length;
  const totalEmployees = orgs.reduce((sum, org) => sum + org._count.employees, 0);
  const totalHRAdmins = orgs.reduce((sum, org) => sum + org._count.users, 0);

  const planCounts = orgs.reduce<Record<'FREE' | 'PRO' | 'ENTERPRISE', number>>(
    (acc, org) => {
      acc[org.plan] += 1;
      return acc;
    },
    { FREE: 0, PRO: 0, ENTERPRISE: 0 }
  );

  return {
    isSuperAdminOverview: true,
    totalOrganizations,
    totalEmployees,
    totalHRAdmins,
    averageEmployeesPerOrg:
      totalOrganizations > 0 ? Math.round(totalEmployees / totalOrganizations) : 0,
    organizationsByPlan: (Object.entries(planCounts) as Array<
      ['FREE' | 'PRO' | 'ENTERPRISE', number]
    >)
      .filter(([, count]) => count > 0)
      .map(([plan, count]) => ({ plan, count })),
    recentOrganizations: [...orgs]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 6)
      .map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        plan: org.plan,
        createdAt: org.createdAt,
        employeeCount: org._count.employees,
        hrAdminCount: org._count.users,
      })),
    recentActivity,
  };
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<SuperAdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchStats() {
      try {
        const [statsResult, orgsResult] = await Promise.allSettled([
          dashboard.stats(),
          organizations.list(),
        ]);

        const normalized =
          statsResult.status === 'fulfilled'
            ? normalizeSuperAdminStats(statsResult.value)
            : null;

        if (orgsResult.status === 'fulfilled') {
          setStats(
            buildStatsFromOrganizations(
              orgsResult.value,
              normalized?.recentActivity ?? []
            )
          );
          setError('');
          return;
        }

        if (normalized) {
          setStats(normalized);
          setError('');
          return;
        }

        setError('Failed to load dashboard');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    }

    void fetchStats();
  }, []);

  const planData =
    stats?.organizationsByPlan.map((entry) => ({
      ...entry,
      label: entry.plan.replace('_', ' '),
    })) ?? [];

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex items-center justify-center h-64">
          <p className="text-slate-500">Loading dashboard...</p>
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Welcome back, {user?.name}. Here is your platform-wide TeamOps overview.
        </p>
      </div>

      {error && !stats && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          gradient
          title="Total Organizations"
          value={stats?.totalOrganizations ?? 0}
          subtitle="All tenants on the platform"
          icon={<Building2 size={18} />}
        />
        <StatCard
          title="Total Employees"
          value={stats?.totalEmployees ?? 0}
          subtitle="Across all organizations"
          iconBg="bg-blue-50"
          icon={<Users size={18} className="text-blue-600" />}
        />
        <StatCard
          title="HR Admins"
          value={stats?.totalHRAdmins ?? 0}
          subtitle="Tenant operators with access"
          iconBg="bg-purple-50"
          icon={<UserPlus size={18} className="text-purple-600" />}
        />
        <StatCard
          title="Avg Employees / Org"
          value={stats?.averageEmployeesPerOrg ?? 0}
          subtitle="Average tenant size"
          iconBg="bg-emerald-50"
          icon={<Layers3 size={18} className="text-emerald-600" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="mb-4">
            <p className="text-slate-800 font-semibold">Organizations by Plan</p>
            <p className="text-slate-400 text-xs">Distribution of tenant subscriptions</p>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={planData} barCategoryGap="35%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} />
              <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="mb-4">
            <p className="text-slate-800 font-semibold">Recent Organizations</p>
            <p className="text-slate-400 text-xs">Newest tenants added to TeamOps</p>
          </div>
          <div className="space-y-3">
            {stats?.recentOrganizations.length ? (
              stats.recentOrganizations.map((org) => (
                <div key={org.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-slate-800 text-sm font-semibold truncate">{org.name}</p>
                      <p className="text-slate-400 text-xs">/{org.slug}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      {org.plan}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
                    <span>{org.employeeCount} employees</span>
                    <span>{org.hrAdminCount} HR admins</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No organizations yet.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Recent Activity</p>
          <p className="text-slate-400 text-xs mb-4">Latest cross-organization activity</p>
          <div className="space-y-4">
            {stats?.recentActivity.length ? (
              stats.recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start gap-3">
                  <div className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-teal-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-700 text-sm">{activity.action}</p>
                    <p className="text-slate-400 text-xs">
                      {activity.org?.name ?? 'Platform'} • {activity.entity} • {activity.performedBy}
                    </p>
                    {activity.details && (
                      <p className="mt-1 text-xs text-slate-500">{activity.details}</p>
                    )}
                  </div>
                  <span className="text-slate-400 text-xs flex-shrink-0">
                    {new Date(activity.createdAt).toLocaleDateString('en-US')}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">No recent activity available.</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Super Admin Scope</p>
          <p className="text-slate-400 text-xs mb-4">Platform responsibilities available in this account</p>
          <div className="space-y-3">
            {[
              'Create and manage organizations',
              'Assign HR admins to each organization',
              'Monitor total tenant, employee, and admin counts',
              'Review platform-wide activity across organizations',
            ].map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                <div className="mt-1 h-2 w-2 rounded-full bg-teal-500" />
                <div className="flex-1 min-w-0">
                  <p className="text-slate-700 text-sm">{item}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
