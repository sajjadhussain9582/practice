import { useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { StatCard, Avatar, PageWrapper } from '../components/ui';
import { BarChart3, TrendingDown, AlertTriangle, Users } from 'lucide-react';
import { clsx } from 'clsx';
import { dashboard, employees, leave, type EmployeeRecord, type HrAdminDashboardStats, type LeaveRequestSummary } from '../lib/api';
import { employeeStatusLabel, leaveTypeLabel } from '../lib/employeeAdapters';

const pieColors = ['#aa0727', '#3b82f6', '#f59e0b', '#ef4444'];

type AttentionRow = {
  employeeId: string;
  employeeName: string;
  avatar: string;
  department: string;
  signalLevel: 'High' | 'Medium' | 'Low';
  signalScore: number;
  reason: string;
};

function avatarInitials(name: string, avatar?: string | null) {
  if (avatar) return avatar;
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatTenure(joinDate: string) {
  const start = new Date(joinDate);
  if (Number.isNaN(start.getTime())) return 0;
  const months = (Date.now() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.4375);
  return months / 12;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short' });
}

export default function Analytics() {
  const [stats, setStats] = useState<HrAdminDashboardStats | null>(null);
  const [employeeRows, setEmployeeRows] = useState<EmployeeRecord[]>([]);
  const [leaveRows, setLeaveRows] = useState<LeaveRequestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      setLoading(true);
      setError(null);

      try {
        const [statsResponse, employeeResponse, leaveResponse] = await Promise.all([
          dashboard.stats(),
          employees.list(),
          leave.list(),
        ]);

        if (cancelled) return;

        if ('isSuperAdminOverview' in statsResponse) {
          throw new Error('Analytics data is unavailable.');
        }

        setStats(statsResponse);
        setEmployeeRows(employeeResponse);
        setLeaveRows(leaveResponse);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load analytics.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, []);

  const averageTenure = useMemo(() => {
    if (employeeRows.length === 0) return 0;
    const total = employeeRows.reduce((sum, employee) => sum + formatTenure(employee.joinDate), 0);
    return total / employeeRows.length;
  }, [employeeRows]);

  const turnoverRate = useMemo(() => {
    if (employeeRows.length === 0) return 0;
    const inactiveEmployees = employeeRows.filter((employee) => employee.status === 'INACTIVE').length;
    return (inactiveEmployees / employeeRows.length) * 100;
  }, [employeeRows]);

  const workforceStatusData = useMemo(() => {
    const counts = employeeRows.reduce(
      (acc, employee) => {
        const key = employeeStatusLabel(employee.status);
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      },
      {} as Record<'Active' | 'Inactive' | 'On Leave', number>
    );

    return [
      { name: 'Active', value: counts.Active ?? 0 },
      { name: 'On Leave', value: counts['On Leave'] ?? 0 },
      { name: 'Inactive', value: counts.Inactive ?? 0 },
    ];
  }, [employeeRows]);

  const visibleWorkforceStatusData = useMemo(
    () => workforceStatusData.filter((item) => item.value > 0),
    [workforceStatusData]
  );

  const hiringTrend = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setMonth(date.getMonth() - (5 - index));
      return {
        key: monthKey(date),
        month: monthLabel(date),
        hires: 0,
      };
    });

    const byMonth = new Map(months.map((entry) => [entry.key, { ...entry }]));
    employeeRows.forEach((employee) => {
      const joinDate = new Date(employee.joinDate);
      if (Number.isNaN(joinDate.getTime())) return;
      const key = monthKey(joinDate);
      const item = byMonth.get(key);
      if (item) item.hires += 1;
    });

    return months.map((entry) => byMonth.get(entry.key) ?? entry);
  }, [employeeRows]);

  const leaveTypeData = useMemo(() => {
    const counts = leaveRows.reduce<Record<string, number>>((acc, request) => {
      const key = leaveTypeLabel(request.type);
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});

    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [leaveRows]);

  const attentionRows = useMemo<AttentionRow[]>(() => {
    const pendingLeaveByEmployee = leaveRows.reduce<Record<string, number>>((acc, request) => {
      if (request.status === 'PENDING') {
        acc[request.employeeId] = (acc[request.employeeId] ?? 0) + 1;
      }
      return acc;
    }, {});

    return employeeRows
      .map((employee) => {
        const pendingLeaves = pendingLeaveByEmployee[employee.id] ?? 0;
        let signalScore = 0;
        const reasons: string[] = [];

        if (employee.status === 'INACTIVE') {
          signalScore += 85;
          reasons.push('Employee is inactive');
        } else if (employee.status === 'ON_LEAVE') {
          signalScore += 55;
          reasons.push('Currently on leave');
        }

        if (pendingLeaves > 0) {
          signalScore += Math.min(pendingLeaves * 10, 25);
          reasons.push(`${pendingLeaves} pending leave request${pendingLeaves > 1 ? 's' : ''}`);
        }

        if (signalScore === 0) {
          signalScore = 20;
          reasons.push('No current operational risk');
        }

        const signalLevel: AttentionRow['signalLevel'] =
          signalScore >= 80 ? 'High' : signalScore >= 50 ? 'Medium' : 'Low';

        return {
          employeeId: employee.id,
          employeeName: employee.name,
          avatar: avatarInitials(employee.name, employee.avatar),
          department: employee.department?.name ?? "—",
          signalLevel,
          signalScore,
          reason: reasons.join(' • '),
        };
      })
      .sort((a, b) => b.signalScore - a.signalScore)
      .slice(0, 5);
  }, [employeeRows, leaveRows]);

  if (loading) {
    return (
      <PageWrapper>
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-sm text-slate-500">
          Loading analytics...
        </div>
      </PageWrapper>
    );
  }

  if (error || !stats) {
    return (
      <PageWrapper>
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 shadow-sm text-sm text-red-700">
          {error ?? 'Analytics data is unavailable.'}
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Workforce Analytics</h1>
        <p className="text-slate-500 text-sm mt-0.5">Live organization trends across people, attendance, and leave activity</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard
          gradient
          title="Active Workforce"
          value={`${stats.activeEmployees}/${stats.totalEmployees}`}
          subtitle="Currently active employees"
          icon={<BarChart3 size={18} />}
        />
        <StatCard
          title="Attendance Rate"
          value={`${stats.attendanceRate}%`}
          subtitle="Based on today's attendance"
          subtitleColor="text-teal-600"
          iconBg="bg-blue-50"
          icon={<TrendingDown size={18} className="text-blue-600" />}
        />
        <StatCard
          title="Pending Leave Signals"
          value={stats.pendingLeaves}
          subtitle="Awaiting HR action"
          subtitleColor="text-red-600"
          iconBg="bg-red-50"
          icon={<AlertTriangle size={18} className="text-red-600" />}
        />
        <StatCard
          title="Avg Tenure"
          value={`${averageTenure.toFixed(1)} yrs`}
          subtitle={`${employeeRows.length} employees tracked`}
          subtitleColor="text-slate-400"
          iconBg="bg-purple-50"
          icon={<Users size={18} className="text-purple-600" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5 section-enter">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Department Headcount</p>
          <p className="text-slate-400 text-xs mb-4">Live employees by department</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={stats.departmentCounts}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="dept" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} labelStyle={{ color: '#0f172a' }} />
              <Bar dataKey="count" fill="#aa0727" radius={[4, 4, 0, 0]} name="Employees" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Workforce Status Mix</p>
          <p className="text-slate-400 text-xs mb-3">Current employee status distribution</p>
          {visibleWorkforceStatusData.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              No workforce status data yet.
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                  <Pie
                    data={visibleWorkforceStatusData}
                    cx="50%"
                    cy="50%"
                    outerRadius={78}
                    innerRadius={48}
                    dataKey="value"
                    label={false}
                    labelLine={false}
                  >
                    {visibleWorkforceStatusData.map((entry, index) => (
                      <Cell key={entry.name} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
                    formatter={(value) => [value, 'Employees']}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {workforceStatusData.map((entry, index) => (
                  <div key={entry.name} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: pieColors[index % pieColors.length] }}
                      />
                      <span className="text-slate-600">{entry.name}</span>
                    </div>
                    <span className="font-medium text-slate-900">{entry.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5 section-enter">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Hiring Trend</p>
          <p className="text-slate-400 text-xs mb-4">New joiners over the last 6 months</p>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={hiringTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} />
              <Line type="monotone" dataKey="hires" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6', r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Leave Request Mix</p>
          <p className="text-slate-400 text-xs mb-4">Distribution of submitted leave types</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={leaveTypeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} />
              <Bar dataKey="value" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Requests" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm section-enter">
        <div className="flex items-center gap-2 mb-4">
          <AlertTriangle size={16} className="text-amber-500" />
          <p className="text-slate-800 font-semibold">Employees Needing Attention</p>
        </div>
        {attentionRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-500">
            No risk signals available yet.
          </div>
        ) : (
          <div className="space-y-4">
            {attentionRows.map((row) => (
              <div key={row.employeeId} className="flex items-center gap-4">
                <Avatar initials={row.avatar} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-slate-800 text-sm font-medium">{row.employeeName}</p>
                    <span
                      className={clsx('text-xs font-semibold px-2 py-0.5 rounded-md border', {
                        'bg-red-50 text-red-600 border-red-200': row.signalLevel === 'High',
                        'bg-amber-50 text-amber-600 border-amber-200': row.signalLevel === 'Medium',
                        'bg-teal-50 text-teal-600 border-teal-200': row.signalLevel === 'Low',
                      })}
                    >
                      {row.signalLevel} Signal
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs">{row.department} • {row.reason}</p>
                </div>
                <div className="text-right">
                  <p
                    className={clsx('text-2xl font-bold', {
                      'text-red-600': row.signalLevel === 'High',
                      'text-amber-600': row.signalLevel === 'Medium',
                      'text-teal-600': row.signalLevel === 'Low',
                    })}
                  >
                    {row.signalScore}%
                  </p>
                  <p className="text-slate-400 text-xs">attention score</p>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
          Derived from live employee status, attendance coverage, and pending leave workload. Current inactive rate: {turnoverRate.toFixed(1)}%.
        </div>
      </div>
    </PageWrapper>
  );
}
