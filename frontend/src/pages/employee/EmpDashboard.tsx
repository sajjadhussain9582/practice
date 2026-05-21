import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  CalendarDays,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { PageWrapper, StatCard } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import {
  attendance,
  dashboard,
  employees,
  leave,
  type LeaveRequestSummary,
  type EmployeeBalanceResponse,
} from "../../lib/api";
import {
  formatTimeFull,
  leaveStatusLabel,
  leaveTypeLabel,
} from "../../lib/employeeAdapters";

type EmpProfile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  department: string | null;
  role: string | null;
  location: string | null;
  avatar: string | null;
};

// Shape the employees.get() endpoint actually returns (department/jobRole are objects)
type ApiEmployee = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  avatar: string | null;
  department: { name: string } | null;
  jobRole: { name: string } | null;
  joinDate?: string;
};

type MyStats = {
  todayRecord: { clockIn: string | null; clockOut: string | null } | null;
  leaveBalance: EmployeeBalanceResponse | null;
  pendingLeaves: number;
  latestPayroll: { month: string; netPay: number; status: string } | null;
};

function formatSessionSeconds(
  clockIn: string,
  clockOut: string | null,
): string | null {
  const start = new Date(clockIn).getTime();
  const end = clockOut ? new Date(clockOut).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const seconds = Math.round((end - start) / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 60)}m`;
}

export default function EmpDashboard() {
  const { user, isAuthenticated } = useAuth();
  const [emp, setEmp] = useState<EmpProfile | null>(null);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [recentLeaves, setRecentLeaves] = useState<
    { text: string; time: string }[]
  >([]);
  const [myLeaves, setMyLeaves] = useState<LeaveRequestSummary[]>([]);
  const [activitySearch, setActivitySearch] = useState("");
  const [activityFilter, setActivityFilter] = useState<
    "All" | "Payroll" | "Leave"
  >("All");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const employeeId = user?.employeeId ?? null;

  const refresh = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE" || !employeeId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [profile, myStats, leaves] = await Promise.all([
        employees.get(employeeId) as Promise<ApiEmployee>,
        dashboard.myStats() as Promise<MyStats>,
        leave.my(),
      ]);
      setEmp({
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone ?? null,
        department: profile.department?.name ?? null,
        role: profile.jobRole?.name ?? null,
        location: profile.location ?? null,
        avatar: profile.name
          .split(" ")
          .map((p) => p[0])
          .filter(Boolean)
          .join("")
          .toUpperCase()
          .slice(0, 2) || "EM",
      });
      setStats(myStats);

      const rows = (
        leaves as {
          id: string;
          type: string;
          status: string;
          createdAt: string;
        }[]
      )
        .slice(0, 4)
        .map((l) => ({
          text: `${leaveTypeLabel(l.type)} — ${leaveStatusLabel(l.status)}`,
          time: new Date(l.createdAt).toLocaleDateString(),
        }));
      setRecentLeaves(rows);
      setMyLeaves(leaves as LeaveRequestSummary[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role, employeeId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const todayRecord = stats?.todayRecord;
  const clockedIn = Boolean(todayRecord?.clockIn && !todayRecord?.clockOut);
  const clockTime = todayRecord?.clockIn
    ? formatTimeFull(todayRecord.clockIn)
    : null;
  const approvedLeaveToday = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return myLeaves.find((request) => {
      if (request.status !== "APPROVED") return false;
      const start = new Date(request.startDate);
      const end = new Date(request.endDate);
      start.setHours(0, 0, 0, 0);
      end.setHours(0, 0, 0, 0);
      return start <= today && today <= end;
    });
  }, [myLeaves]);
  const sessionDuration =
    todayRecord?.clockIn && todayRecord.clockOut
      ? formatSessionSeconds(todayRecord.clockIn, todayRecord.clockOut)
      : null;
  const statusSubtitle = clockedIn
    ? `Since ${clockTime}`
    : sessionDuration
      ? `Worked ${sessionDuration}`
      : "Haven't clocked in yet";

  async function handleClock() {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") return;
    setActionLoading(true);
    setError(null);
    try {
      if (!clockedIn) await attendance.clockIn();
      else await attendance.clockOut();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Clock action failed");
    } finally {
      setActionLoading(false);
    }
  }

  const lb = stats?.leaveBalance;
  const annualLeft = lb ? lb.totalPool : null;
  const latest = stats?.latestPayroll;

  const recentActivity: {
    icon: typeof CheckCircle2;
    color: string;
    text: string;
    time: string;
    source: "Payroll" | "Leave" | "System";
  }[] = [];
  if (latest) {
    recentActivity.push({
      icon: DollarSign,
      color: "text-teal-500",
      text: `Latest payslip: ${latest.month} (net $${latest.netPay.toLocaleString()})`,
      time: "Payroll",
      source: "Payroll",
    });
  }
  recentLeaves.forEach((r) => {
    recentActivity.push({
      icon: CheckCircle2,
      color: "text-emerald-500",
      text: r.text,
      time: r.time,
      source: "Leave",
    });
  });
  if (recentActivity.length === 0) {
    recentActivity.push({
      icon: AlertCircle,
      color: "text-amber-500",
      text: "No recent leave activity yet",
      time: "—",
      source: "System",
    });
  }

  const filteredRecentActivity = useMemo(() => {
    const query = activitySearch.trim().toLowerCase();
    return recentActivity.filter((item) => {
      const matchSearch =
        query.length === 0 ||
        item.text.toLowerCase().includes(query) ||
        item.time.toLowerCase().includes(query);
      const matchFilter =
        activityFilter === "All" || item.source === activityFilter;
      return matchSearch && matchFilter;
    });
  }, [recentActivity, activitySearch, activityFilter]);

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <div className="mb-6">
          <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Sign in as an employee to view this page.
          </p>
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

  const displayName = emp?.name ?? user?.name ?? "Employee";
  const firstName = displayName.split(" ")[0] ?? displayName;

  return (
    <PageWrapper>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">
          Good morning, {firstName}!
        </h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {emp?.role ?? "—"} &middot; {emp?.department ?? "—"} &middot;{" "}
          {emp?.location ?? "—"}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Today's Status"
          value={
            clockedIn
              ? "Clocked In"
              : sessionDuration
                ? "Checked In"
                : "Not Clocked In"
          }
          subtitle={statusSubtitle}
          subtitleColor={
            clockedIn
              ? "text-emerald-500"
              : sessionDuration
                ? "text-blue-500"
                : "text-amber-500"
          }
          icon={<Clock size={20} className="text-teal-600" />}
          iconBg="bg-teal-50"
        />
        <StatCard
          title="Leave Pool"
          value={annualLeft != null ? `${annualLeft} days` : "—"}
          subtitle={
            lb
              ? lb.pooled.map((p) => `${p.name}: ${p.remaining}`).join(" · ") || "No pooled policies"
              : "Balance loading…"
          }
          icon={<CalendarDays size={20} className="text-purple-600" />}
          iconBg="bg-purple-50"
        />
        <StatCard
          title={latest ? `Net Pay (${latest.month})` : "Net Pay"}
          value={latest ? `$${latest.netPay.toLocaleString()}` : "—"}
          subtitle={
            latest ? String(latest.status).toLowerCase() : "No payroll yet"
          }
          subtitleColor="text-emerald-500"
          icon={<DollarSign size={20} className="text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
        <StatCard
          title="Pending Leaves"
          value={stats?.pendingLeaves ?? 0}
          subtitle={
            (stats?.pendingLeaves ?? 0) > 0
              ? "Awaiting approval"
              : "None pending"
          }
          subtitleColor={
            (stats?.pendingLeaves ?? 0) > 0
              ? "text-amber-500"
              : "text-slate-400"
          }
          icon={<TrendingUp size={20} className="text-blue-600" />}
          iconBg="bg-blue-50"
        />
      </div>

      {lb && lb.unpaidDays > 0 && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-500" />
          <p className="text-sm text-amber-800">
            You have <strong>{lb.unpaidDays}</strong> approved unpaid leave{lb.unpaidDays !== 1 ? " days" : " day"} this period. These may affect your net pay.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col items-center justify-center gap-4">
          <div className="w-20 h-20 rounded-full bg-teal-500/10 border-2 border-teal-400/30 flex items-center justify-center">
            <span className="text-teal-500 text-2xl font-bold">
              {emp?.avatar ?? "—"}
            </span>
          </div>
          <div className="text-center">
            <p className="text-slate-900 font-semibold text-lg">
              {displayName}
            </p>
            <p className="text-slate-500 text-sm">{emp?.role}</p>
            <p className="text-slate-400 text-xs mt-1">{emp?.email}</p>
          </div>
          <div className="w-full border-t border-slate-100 pt-4 grid grid-cols-2 gap-3 text-center">
            <div>
              <p className="text-slate-900 font-semibold text-base">
                {emp?.department ?? "—"}
              </p>
              <p className="text-slate-400 text-xs">Department</p>
            </div>
            <div>
              <p className="text-slate-900 font-semibold text-base">
                {emp?.location ?? "—"}
              </p>
              <p className="text-slate-400 text-xs">Location</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleClock()}
            disabled={actionLoading}
            className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
              clockedIn
                ? "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 cursor-pointer"
                : "bg-teal-500 text-white hover:bg-teal-600 cursor-pointer"
            }`}
          >
            {actionLoading
              ? "Please wait…"
              : clockedIn
                ? "Clock Out"
                : "Clock In"}
          </button>
          {approvedLeaveToday && clockedIn && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-800">
              You are currently on approved leave ({leaveTypeLabel(
                approvedLeaveToday.type,
              )}). Since you clocked in for an emergency, this session will be recorded as overtime and your leave quota will remain unchanged.
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-slate-900 font-semibold text-base">
              Recent Activity
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search activity..."
                  value={activitySearch}
                  onChange={(event) => setActivitySearch(event.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 placeholder-slate-400 text-sm rounded-lg px-3 py-2 w-56 pr-8 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                />
                {activitySearch && (
                  <button
                    type="button"
                    onClick={() => setActivitySearch("")}
                    aria-label="Clear activity search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-base leading-none"
                  >
                    ×
                  </button>
                )}
              </div>
              <select
                value={activityFilter}
                onChange={(event) =>
                  setActivityFilter(
                    event.target.value as "All" | "Payroll" | "Leave",
                  )
                }
                className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
              >
                {["All", "Payroll", "Leave"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-4">
            {filteredRecentActivity.map((item, i) => (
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
            {filteredRecentActivity.length === 0 && (
              <p className="text-sm text-slate-400">
                No activity matches your current search/filter.
              </p>
            )}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
