import { useEffect, useMemo, useState } from "react";
import {
  Users,
  Clock,
  DollarSign,
  CalendarDays,
  Briefcase,
  Check,
  X,
  Paperclip,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { StatCard, PageWrapper, Badge } from "../components/ui";
import {
  dashboard,
  leave,
  payroll,
  type HrAdminDashboardStats,
  type LeaveRequestSummary,
} from "../lib/api";
import { formatShortDate, leaveTypeLabel } from "../lib/employeeAdapters";

type PayrollRecord = {
  id: string;
  netPay: number;
  status: "PROCESSED" | "PENDING" | "FAILED";
};

const activityDots = [
  "bg-teal-500",
  "bg-blue-500",
  "bg-purple-500",
  "bg-amber-500",
  "bg-rose-500",
];
const summaryColors = ["#aa0727", "#0ea5e9", "#a855f7", "#f59e0b", "#ef4444"];

function getCurrentMonthLabel() {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatActivityTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function truncateText(value: string, maxLength = 20) {
  return value.length > maxLength
    ? `${value.slice(0, maxLength - 2)}..`
    : value;
}

export default function HrDashboard() {
  const [stats, setStats] = useState<HrAdminDashboardStats | null>(null);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestSummary[]>([]);
  const [leaveActionId, setLeaveActionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError(null);

      try {
        const month = getCurrentMonthLabel();
        const [statsResponse, payrollResponse, leaveResponse] =
          await Promise.all([
            dashboard.stats(),
            payroll.list(month),
            leave.list(),
          ]);

        if (cancelled) return;

        if ("isSuperAdminOverview" in statsResponse) {
          throw new Error("HR dashboard data is unavailable.");
        }

        setStats(statsResponse);
        setPayrollRecords(
          payrollResponse.map((record) => ({
            id: record.id,
            netPay: Number(record.netPay ?? 0),
            status: record.status,
          })),
        );
        setLeaveRequests(leaveResponse);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load HR dashboard.",
          );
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
    [payrollRecords],
  );

  const processedPayrollCount = useMemo(
    () =>
      payrollRecords.filter((record) => record.status === "PROCESSED").length,
    [payrollRecords],
  );

  const pendingLeaves = useMemo(
    () => leaveRequests.filter((r) => r.status === "PENDING"),
    [leaveRequests],
  );

  async function handleLeaveApprove(id: string) {
    setLeaveActionId(id);
    try {
      await leave.approve(id);
      setLeaveRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "APPROVED" } : r)),
      );
    } catch {
      /* ignore */
    } finally {
      setLeaveActionId(null);
    }
  }

  async function handleLeaveReject(id: string) {
    setLeaveActionId(id);
    try {
      await leave.reject(id);
      setLeaveRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "REJECTED" } : r)),
      );
    } catch {
      /* ignore */
    } finally {
      setLeaveActionId(null);
    }
  }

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
          {error ?? "HR dashboard data is unavailable."}
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Organization-wide HR overview for today.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 mb-6 lg:grid-cols-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 lg:col-span-2">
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
            subtitle={stats.pendingLeaves > 0 ? "Needs review" : "All clear"}
            subtitleColor="text-amber-600"
            iconBg="bg-amber-50"
            icon={<CalendarDays size={18} className="text-amber-600" />}
          />
        </div>

        <div className="lg:row-span-2 lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-slate-800 font-semibold">
                Employee distribution
              </p>
              <p className="text-slate-400 text-xs">
                Department headcount summary
              </p>
            </div>
            <div className="text-xs text-slate-500">
              {stats.departmentCounts.length} departments :{" "}
              {stats.totalEmployees} employees
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[200px_1fr]">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.departmentCounts}
                    dataKey="count"
                    nameKey="dept"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {stats.departmentCounts.map((item, index) => (
                      <Cell
                        key={item.dept}
                        fill={summaryColors[index % summaryColors.length]}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-col justify-between">
              <div className="space-y-2">
                {stats.departmentCounts.slice(0, 5).map((department, index) => (
                  <div
                    key={department.dept}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="inline-flex h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            summaryColors[index % summaryColors.length],
                        }}
                      />
                      <p className="text-slate-700 text-sm truncate">
                        {truncateText(department.dept, 20)}
                      </p>
                    </div>
                    <p className="text-slate-500 text-sm font-semibold">
                      {department.count}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-400">
            {stats.departmentCounts.length > 5
              ? `${stats.departmentCounts.length - 5}+ more departments shown in breakdown.`
              : "All departments shown."}
          </p>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm section-enter">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-slate-800 font-semibold">
                Department Headcount
              </p>
              <p className="text-slate-400 text-xs">
                Live distribution across your organization
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Briefcase size={14} />
              <span>{stats.departmentCounts.length} departments</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={stats.departmentCounts}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#f1f5f9"
                vertical={false}
              />
              <XAxis
                dataKey="dept"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#fff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                }}
                labelStyle={{ color: "#0f172a" }}
              />
              <Bar dataKey="count" fill="#aa0727" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="lg:col-span-4 grid gap-4 lg:grid-cols-2">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-slate-800 font-semibold">Leave Requests</p>
                <p className="text-slate-400 text-xs">
                  {pendingLeaves.length} pending review
                </p>
              </div>
              <CalendarDays size={16} className="text-amber-500" />
            </div>
            {leaveRequests.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                No leave requests yet.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-2 max-h-52">
                {leaveRequests.slice(0, 10).map((r) => {
                  const name = r.employee?.name ?? "Employee";
                  const initials = name
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <div
                      key={r.id}
                      className="flex items-center gap-2 py-1.5 border-b border-slate-50 last:border-0"
                    >
                      <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-700 text-xs font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-700 truncate">
                          {name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {leaveTypeLabel(r.type)} ·{" "}
                          {formatShortDate(r.startDate)}
                          {r.attachmentUrl && (
                            <Paperclip
                              size={10}
                              className="inline ml-1 text-teal-500"
                            />
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {r.status === "PENDING" ? (
                          <>
                            <button
                              onClick={() => void handleLeaveApprove(r.id)}
                              disabled={leaveActionId === r.id}
                              className="w-6 h-6 rounded-full bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100 disabled:opacity-50 flex items-center justify-center"
                            >
                              <Check size={11} />
                            </button>
                            <button
                              onClick={() => void handleLeaveReject(r.id)}
                              disabled={leaveActionId === r.id}
                              className="w-6 h-6 rounded-full bg-red-50 text-red-500 border border-red-200 hover:bg-red-100 disabled:opacity-50 flex items-center justify-center"
                            >
                              <X size={11} />
                            </button>
                          </>
                        ) : (
                          <Badge
                            status={
                              r.status === "APPROVED" ? "Approved" : "Rejected"
                            }
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm section-enter">
            <p className="text-slate-800 font-semibold mb-1">Recent Activity</p>
            <p className="text-slate-400 text-xs mb-4">
              Latest actions inside this organization
            </p>
            {stats.recentActivity.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-500">
                No recent activity yet.
              </div>
            ) : (
              <div className="space-y-4">
                {stats.recentActivity.slice(0, 6).map((item, index) => (
                  <div
                    key={item.id ?? `${item.action}-${index}`}
                    className="flex items-start gap-3"
                  >
                    <div
                      className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${activityDots[index % activityDots.length]}`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-700 text-sm truncate">
                        {truncateText(item.action, 32)}
                      </p>
                      <p className="text-slate-400 text-xs truncate">
                        {truncateText(
                          [item.entity, item.details]
                            .filter(Boolean)
                            .join(" • "),
                          38,
                        )}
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
        </div>
      </div>
    </PageWrapper>
  );
}
