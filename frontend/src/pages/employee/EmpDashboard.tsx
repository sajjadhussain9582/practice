import { useCallback, useEffect, useState } from 'react';
import { Clock, CalendarDays, DollarSign, TrendingUp, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageWrapper, StatCard } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { attendance, dashboard, employees, leave } from '../../lib/api';
import { formatTime12h, leaveStatusLabel, leaveTypeLabel } from '../../lib/employeeAdapters';

type EmpProfile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  department: string;
  role: string;
  location: string | null;
  avatar: string | null;
};

type MyStats = {
  todayRecord: { clockIn: string | null; clockOut: string | null } | null;
  leaveBalance: {
    annualLeaveUsed: number;
    annualLeaveTotal: number;
    sickLeaveUsed: number;
    sickLeaveTotal: number;
    personalLeaveUsed: number;
    personalLeaveTotal: number;
    maternityLeaveUsed: number;
    maternityLeaveTotal: number;
  } | null;
  pendingLeaves: number;
  latestPayroll: { month: string; netPay: number; status: string } | null;
};

export default function EmpDashboard() {
  const { user, isAuthenticated } = useAuth();
  const [emp, setEmp] = useState<EmpProfile | null>(null);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [recentLeaves, setRecentLeaves] = useState<{ text: string; time: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const employeeId = user?.employeeId ?? null;

  const refresh = useCallback(async () => {
    if (!isAuthenticated || user?.role !== 'EMPLOYEE' || !employeeId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [profile, myStats, leaves] = await Promise.all([
        employees.get(employeeId) as Promise<EmpProfile & { joinDate?: string }>,
        dashboard.myStats() as Promise<MyStats>,
        leave.my(),
      ]);
      setEmp({
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone ?? null,
        department: profile.department,
        role: profile.role,
        location: profile.location ?? null,
        avatar: profile.avatar ?? profile.name.slice(0, 2).toUpperCase(),
      });
      setStats(myStats);

      const rows = (leaves as { id: string; type: string; status: string; createdAt: string }[])
        .slice(0, 4)
        .map(l => ({
          text: `${leaveTypeLabel(l.type)} — ${leaveStatusLabel(l.status)}`,
          time: new Date(l.createdAt).toLocaleDateString(),
        }));
      setRecentLeaves(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role, employeeId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clockedIn = Boolean(stats?.todayRecord?.clockIn && !stats?.todayRecord?.clockOut);
  const clockTime = formatTime12h(stats?.todayRecord?.clockIn ?? null);

  async function handleClock() {
    if (!isAuthenticated || user?.role !== 'EMPLOYEE') return;
    setActionLoading(true);
    setError(null);
    try {
      if (!clockedIn) await attendance.clockIn();
      else await attendance.clockOut();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clock action failed');
    } finally {
      setActionLoading(false);
    }
  }

  const lb = stats?.leaveBalance;
  const annualLeft = lb ? lb.annualLeaveTotal - lb.annualLeaveUsed : null;
  const latest = stats?.latestPayroll;

  const recentActivity: { icon: typeof CheckCircle2; color: string; text: string; time: string }[] = [];
  if (latest) {
    recentActivity.push({
      icon: DollarSign,
      color: 'text-teal-500',
      text: `Latest payslip: ${latest.month} (net $${latest.netPay.toLocaleString()})`,
      time: 'Payroll',
    });
  }
  recentLeaves.forEach(r => {
    recentActivity.push({ icon: CheckCircle2, color: 'text-emerald-500', text: r.text, time: r.time });
  });
  if (recentActivity.length === 0) {
    recentActivity.push({
      icon: AlertCircle,
      color: 'text-amber-500',
      text: 'No recent leave activity yet',
      time: '—',
    });
  }

  if (!isAuthenticated || user?.role !== 'EMPLOYEE') {
    return (
      <PageWrapper>
        <div className="mb-6">
          <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">Sign in as an employee to view this page.</p>
        </div>
      </PageWrapper>
    );
  }

  if (loading && !emp) {
    return (
      <PageWrapper>
        <p className="text-slate-500 text-sm">Loading…</p>
      </PageWrapper>
    );
  }

  const displayName = emp?.name ?? user?.name ?? 'Employee';
  const firstName = displayName.split(' ')[0] ?? displayName;

  return (
    <PageWrapper>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Good morning, {firstName}!</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {emp?.role ?? '—'} &middot; {emp?.department ?? '—'} &middot; {emp?.location ?? '—'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Today's Status"
          value={clockedIn ? 'Clocked In' : 'Not Clocked In'}
          subtitle={clockTime ? `Since ${clockTime}` : "Haven't clocked in yet"}
          subtitleColor={clockedIn ? 'text-emerald-500' : 'text-amber-500'}
          icon={<Clock size={20} className="text-teal-600" />}
          iconBg="bg-teal-50"
        />
        <StatCard
          title="Annual Leave Left"
          value={annualLeft != null ? `${annualLeft} days` : '—'}
          subtitle={
            lb
              ? `${lb.annualLeaveUsed} used of ${lb.annualLeaveTotal}`
              : 'Balance loading…'
          }
          icon={<CalendarDays size={20} className="text-purple-600" />}
          iconBg="bg-purple-50"
        />
        <StatCard
          title={latest ? `Net Pay (${latest.month})` : 'Net Pay'}
          value={latest ? `$${latest.netPay.toLocaleString()}` : '—'}
          subtitle={latest ? String(latest.status).toLowerCase() : 'No payroll yet'}
          subtitleColor="text-emerald-500"
          icon={<DollarSign size={20} className="text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
        <StatCard
          title="Pending Leaves"
          value={stats?.pendingLeaves ?? 0}
          subtitle={(stats?.pendingLeaves ?? 0) > 0 ? 'Awaiting approval' : 'None pending'}
          subtitleColor={(stats?.pendingLeaves ?? 0) > 0 ? 'text-amber-500' : 'text-slate-400'}
          icon={<TrendingUp size={20} className="text-blue-600" />}
          iconBg="bg-blue-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col items-center justify-center gap-4">
          <div className="w-20 h-20 rounded-full bg-teal-500/10 border-2 border-teal-400/30 flex items-center justify-center">
            <span className="text-teal-500 text-2xl font-bold">{emp?.avatar ?? '—'}</span>
          </div>
          <div className="text-center">
            <p className="text-slate-900 font-semibold text-lg">{displayName}</p>
            <p className="text-slate-500 text-sm">{emp?.role}</p>
            <p className="text-slate-400 text-xs mt-1">{emp?.email}</p>
          </div>
          <div className="w-full border-t border-slate-100 pt-4 grid grid-cols-2 gap-3 text-center">
            <div>
              <p className="text-slate-900 font-semibold text-base">{emp?.department ?? '—'}</p>
              <p className="text-slate-400 text-xs">Department</p>
            </div>
            <div>
              <p className="text-slate-900 font-semibold text-base">{emp?.location ?? '—'}</p>
              <p className="text-slate-400 text-xs">Location</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleClock()}
            disabled={actionLoading}
            className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
              clockedIn
                ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 cursor-pointer'
                : 'bg-teal-500 text-white hover:bg-teal-600 cursor-pointer'
            }`}
          >
            {actionLoading ? 'Please wait…' : clockedIn ? 'Clock Out' : 'Clock In'}
          </button>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-slate-900 font-semibold text-base mb-4">Recent Activity</h2>
          <div className="space-y-4">
            {recentActivity.map((item, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center flex-shrink-0">
                  <item.icon size={16} className={item.color} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-slate-700 text-sm">{item.text}</p>
                  <p className="text-slate-400 text-xs mt-0.5">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
