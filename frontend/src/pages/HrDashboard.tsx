import { useEffect, useMemo, useState } from 'react';
import { Users, Clock, DollarSign, CalendarDays, Briefcase } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { StatCard, PageWrapper } from '../components/ui';
import { dashboard, payroll, type HrAdminDashboardStats } from '../lib/api';

type PayrollRecord = {
  id: string;
  netPay: number;
  status: 'PROCESSED' | 'PENDING' | 'FAILED';
};

const activityDots = ['bg-teal-500', 'bg-blue-500', 'bg-purple-500', 'bg-amber-500', 'bg-rose-500'];

function getCurrentMonthLabel() {
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date());
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatActivityTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function HrDashboard() {
  const [stats, setStats] = useState<HrAdminDashboardStats | null>(null);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError(null);

      try {
        const month = getCurrentMonthLabel();
        const [statsResponse, payrollResponse] = await Promise.all([
          dashboard.stats(),
          payroll.list(month),
        ]);

        if (cancelled) return;

        if ('isSuperAdminOverview' in statsResponse) {
          throw new Error('HR dashboard data is unavailable.');
        }

        setStats(statsResponse);
        setPayrollRecords(
          payrollResponse.map((record) => ({
            id: record.id,
            netPay: Number(record.netPay ?? 0),
            status: record.status,
          }))
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load HR dashboard.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  const currentMonthPayroll = useMemo(
    () => payrollRecords.reduce((sum, record) => sum + record.netPay, 0),
    [payrollRecords]
  );

  const processedPayrollCount = useMemo(
    () => payrollRecords.filter((record) => record.status === 'PROCESSED').length,
    [payrollRecords]
  );

  const todayOverview = useMemo(() => {
    if (!stats) return [];

    const lateArrivals = stats.todayAttendance.filter((entry) => entry.status === 'LATE').length;
    const totalEmployees = Math.max(stats.totalEmployees, 1);

    return [
      {
        label: 'Present',
        value: stats.presentToday,
        color: 'text-teal-600',
        bar: 'bg-teal-500',
        pct: (stats.presentToday / totalEmployees) * 100,
      },
      {
        label: 'Active Employees',
        value: stats.activeEmployees,
        color: 'text-blue-600',
        bar: 'bg-blue-500',
        pct: (stats.activeEmployees / totalEmployees) * 100,
      },
      {
        label: 'Late Arrivals',
        value: lateArrivals,
        color: 'text-orange-600',
        bar: 'bg-orange-500',
        pct: (lateArrivals / totalEmployees) * 100,
      },
      {
        label: 'Absent',
        value: stats.absentToday,
        color: 'text-red-600',
        bar: 'bg-red-500',
        pct: (stats.absentToday / totalEmployees) * 100,
      },
    ];
  }, [stats]);

  if (loading) {
    return (
      <PageWrapper>
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-sm text-slate-500">
          Loading dashboard data...
        </div>
      </PageWrapper>
    );
  }

  if (error || !stats) {
    return (
      <PageWrapper>
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 shadow-sm text-sm text-red-700">
          {error ?? 'HR dashboard data is unavailable.'}
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500 text-sm mt-0.5">Organization-wide HR overview for today.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6 stagger-children">
        <StatCard
          gradient
          title="Total Employees"
          value={stats.totalEmployees}
          subtitle={`${stats.activeEmployees} active right now`}
          icon={<Users size={18} />}
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          subtitle={`${stats.attendanceRate}% attendance rate`}
          subtitleColor="text-teal-600"
          iconBg="bg-blue-50"
          icon={<Clock size={18} className="text-blue-600" />}
        />
        <StatCard
          title="Pending Leaves"
          value={stats.pendingLeaves}
          subtitle={stats.pendingLeaves > 0 ? 'Needs review' : 'All clear'}
          subtitleColor="text-amber-600"
          iconBg="bg-amber-50"
          icon={<CalendarDays size={18} className="text-amber-600" />}
        />
        <StatCard
          title="Payroll This Month"
          value={formatCurrency(currentMonthPayroll)}
          subtitle={`${processedPayrollCount}/${payrollRecords.length} records processed`}
          subtitleColor="text-teal-600"
          iconBg="bg-green-50"
          icon={<DollarSign size={18} className="text-green-600" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6 section-enter">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-slate-800 font-semibold">Department Headcount</p>
              <p className="text-slate-400 text-xs">Live distribution across your organization</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Briefcase size={14} />
              <span>{stats.departmentCounts.length} departments</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={stats.departmentCounts}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="dept" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}
                labelStyle={{ color: '#0f172a' }}
              />
              <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Today's Overview</p>
          <p className="text-slate-400 text-xs mb-4">Quick operational snapshot</p>
          <div className="space-y-3">
            {todayOverview.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-500 text-sm">{item.label}</span>
                  <span className={`text-sm font-semibold ${item.color}`}>{item.value}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${item.bar}`}
                    style={{ width: `${Math.min(item.pct, 100)}%`, transition: 'width 0.6s ease' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm section-enter">
        <p className="text-slate-800 font-semibold mb-1">Recent Activity</p>
        <p className="text-slate-400 text-xs mb-4">Latest actions inside this organization</p>
        {stats.recentActivity.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-500">
            No recent activity yet.
          </div>
        ) : (
          <div className="space-y-4">
            {stats.recentActivity.slice(0, 6).map((item, index) => (
              <div key={item.id ?? `${item.action}-${index}`} className="flex items-start gap-3">
                <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${activityDots[index % activityDots.length]}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-slate-700 text-sm">{item.action}</p>
                  <p className="text-slate-400 text-xs">
                    {[item.entity, item.details].filter(Boolean).join(' • ')}
                  </p>
                </div>
                <span className="text-slate-400 text-xs flex-shrink-0">
                  {formatActivityTime(item.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageWrapper>
  );
}
