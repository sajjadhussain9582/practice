import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X, CalendarDays } from "lucide-react";
import {
  StatCard,
  Badge,
  Avatar,
  PageHeader,
  PageWrapper,
} from "../components/ui";
import {
  leave,
  type LeaveBalanceRecord,
  type LeaveRequestSummary,
} from "../lib/api";
import {
  formatShortDate,
  leaveStatusLabel,
  leaveTypeLabel,
} from "../lib/employeeAdapters";

type LeaveRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  avatar: string;
  type:
    | "Annual Leave"
    | "Sick Leave"
    | "Personal Leave"
    | "Maternity/Paternity";
  startDate: string;
  endDate: string;
  rawStartDate: string;
  rawEndDate: string;
  days: number;
  reason: string;
  status: "Approved" | "Pending" | "Rejected";
};

function avatarInitials(name: string, avatar?: string | null) {
  if (avatar) return avatar;
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function isTodayWithinRange(startDate: string, endDate: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return start <= today && end >= today;
}

export default function Leave() {
  const [requests, setRequests] = useState<LeaveRow[]>([]);
  const [balances, setBalances] = useState<LeaveBalanceRecord[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All Statuses" | LeaveRow["status"]
  >("All Statuses");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const loadLeaveData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [requestResponse, balanceResponse] = await Promise.all([
        leave.list(),
        leave.balances(),
      ]);

      setRequests(
        requestResponse.map((request: LeaveRequestSummary) => ({
          id: request.id,
          employeeId: request.employeeId,
          employeeName: request.employee?.name ?? "Unknown Employee",
          avatar: avatarInitials(
            request.employee?.name ?? "Unknown Employee",
            request.employee?.avatar,
          ),
          type: leaveTypeLabel(request.type) as LeaveRow["type"],
          startDate: formatShortDate(request.startDate),
          endDate: formatShortDate(request.endDate),
          rawStartDate: request.startDate,
          rawEndDate: request.endDate,
          days: Number(request.days ?? 0),
          reason: request.reason ?? "—",
          status: leaveStatusLabel(request.status),
        })),
      );

      setBalances(balanceResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load leave requests.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaveData();
  }, [loadLeaveData]);

  const pending = useMemo(
    () => requests.filter((request) => request.status === "Pending").length,
    [requests],
  );
  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();
    return requests.filter((request) => {
      const matchSearch =
        query.length === 0 ||
        request.employeeName.toLowerCase().includes(query) ||
        request.type.toLowerCase().includes(query) ||
        request.reason.toLowerCase().includes(query);
      const matchStatus =
        statusFilter === "All Statuses" || request.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [requests, search, statusFilter]);
  const approvedThisMonth = useMemo(() => {
    const now = new Date();
    return requests.filter((request) => {
      if (request.status !== "Approved") return false;
      const endDate = new Date(request.rawEndDate);
      return (
        endDate.getMonth() === now.getMonth() &&
        endDate.getFullYear() === now.getFullYear()
      );
    }).length;
  }, [requests]);
  const onLeaveToday = useMemo(
    () =>
      requests.filter(
        (request) =>
          request.status === "Approved" &&
          isTodayWithinRange(request.rawStartDate, request.rawEndDate),
      ).length,
    [requests],
  );
  const teamRemaining = useMemo(() => {
    return balances.reduce(
      (summary, balance) => ({
        annual:
          summary.annual +
          Math.max(0, balance.annualLeaveTotal - balance.annualLeaveUsed),
        sick:
          summary.sick +
          Math.max(0, balance.sickLeaveTotal - balance.sickLeaveUsed),
        personal:
          summary.personal +
          Math.max(0, balance.personalLeaveTotal - balance.personalLeaveUsed),
        maternity:
          summary.maternity +
          Math.max(0, balance.maternityLeaveTotal - balance.maternityLeaveUsed),
      }),
      { annual: 0, sick: 0, personal: 0, maternity: 0 },
    );
  }, [balances]);

  async function handleApprove(id: string) {
    setActionId(id);
    try {
      await leave.approve(id);
      await loadLeaveData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve leave request.",
      );
    } finally {
      setActionId(null);
    }
  }

  async function handleReject(id: string) {
    setActionId(id);
    try {
      await leave.reject(id);
      await loadLeaveData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject leave request.",
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Leave Management"
        subtitle={`${filteredRequests.length} requests in view`}
        searchPlaceholder="Search employee, leave type, or reason..."
        searchValue={search}
        onSearch={setSearch}
      >
        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(
              event.target.value as "All Statuses" | LeaveRow["status"],
            )
          }
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        >
          {["All Statuses", "Pending", "Approved", "Rejected"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </PageHeader>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard
          title="Pending Requests"
          value={pending}
          subtitle="Needs attention"
          subtitleColor="text-amber-600"
          iconBg="bg-amber-50"
          icon={<CalendarDays size={18} className="text-amber-600" />}
        />
        <StatCard
          title="Approved This Month"
          value={approvedThisMonth}
          subtitle="Processed by HR"
          subtitleColor="text-teal-600"
          iconBg="bg-teal-50"
          icon={<CalendarDays size={18} className="text-teal-600" />}
        />
        <StatCard
          title="On Leave Today"
          value={onLeaveToday}
          subtitle="Current approved absences"
          subtitleColor="text-slate-400"
          iconBg="bg-blue-50"
          icon={<CalendarDays size={18} className="text-blue-600" />}
        />
        <StatCard
          title="Tracked Balances"
          value={balances.length}
          subtitle="Employees with leave balances"
          subtitleColor="text-slate-400"
          iconBg="bg-purple-50"
          icon={<CalendarDays size={18} className="text-purple-600" />}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm">
        <p className="text-slate-800 font-semibold mb-1">
          Team Leave Balance Snapshot
        </p>
        <p className="text-slate-400 text-xs mb-4">
          Remaining leave days across the organization
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Annual Leave",
              value: teamRemaining.annual,
              color: "bg-teal-500",
            },
            {
              label: "Sick Leave",
              value: teamRemaining.sick,
              color: "bg-blue-500",
            },
            {
              label: "Personal Leave",
              value: teamRemaining.personal,
              color: "bg-purple-500",
            },
            {
              label: "Maternity/Paternity",
              value: teamRemaining.maternity,
              color: "bg-pink-500",
            },
          ].map(({ label, value, color }) => (
            <div
              key={label}
              className="rounded-xl border border-slate-100 bg-slate-50/60 p-4"
            >
              <p className="text-slate-500 text-sm mb-1">{label}</p>
              <p className="text-slate-900 text-2xl font-bold">{value}</p>
              <div className="w-full bg-slate-100 rounded-full h-1.5 mt-3">
                <div
                  className={`h-1.5 rounded-full ${color}`}
                  style={{ width: `${Math.min(value, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {[
                  "Employee",
                  "Type",
                  "Duration",
                  "Days",
                  "Reason",
                  "Status",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    Loading leave requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No leave requests yet for this organization.
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No leave requests match your current search/filter.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((request) => (
                  <tr
                    key={request.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5">
                      <Avatar
                        initials={request.avatar}
                        name={request.employeeName}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {request.type}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm whitespace-nowrap">
                      {request.startDate} - {request.endDate}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {request.days}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm max-w-[220px] truncate">
                      {request.reason}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={request.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      {request.status === "Pending" ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => void handleApprove(request.id)}
                            disabled={actionId === request.id}
                            className="w-8 h-8 rounded-full bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100 disabled:opacity-60 flex items-center justify-center"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={() => void handleReject(request.id)}
                            disabled={actionId === request.id}
                            className="w-8 h-8 rounded-full bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 disabled:opacity-60 flex items-center justify-center"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
