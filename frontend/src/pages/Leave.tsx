import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X, CalendarDays, Paperclip } from "lucide-react";
import {
  StatCard,
  Badge,
  Avatar,
  Modal,
  PageHeader,
  PageWrapper,
} from "../components/ui";
import { useToast } from "../components/Toast";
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
  reviewNote: string | null;
  attachmentUrl: string | null;
  status: "Approved" | "Pending" | "Rejected";
  isUnpaid: boolean;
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
  const [rejectingRequest, setRejectingRequest] = useState<LeaveRow | null>(
    null,
  );
  const [rejectNote, setRejectNote] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [approvingRequest, setApprovingRequest] = useState<LeaveRow | null>(
    null,
  );
  const [approveNote, setApproveNote] = useState("");
  const [approveSubmitting, setApproveSubmitting] = useState(false);
  const toast = useToast();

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
          reviewNote: request.reviewNote ?? null,
          attachmentUrl: request.attachmentUrl ?? null,
          status: leaveStatusLabel(request.status),
          isUnpaid: request.isUnpaid ?? false,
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
        request.reason.toLowerCase().includes(query) ||
        (request.reviewNote ?? "").toLowerCase().includes(query);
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

  function handleApproveClick(request: LeaveRow) {
    setApprovingRequest(request);
    setApproveNote(request.reviewNote ?? "");
  }

  async function handleApproveConfirm() {
    if (!approvingRequest) return;

    const note = approveNote.trim();
    setApproveSubmitting(true);
    setActionId(approvingRequest.id);
    try {
      await leave.approve(
        approvingRequest.id,
        note.length > 0 ? note : undefined,
      );
      await loadLeaveData();
      toast("Leave request approved.", "success");
      setApprovingRequest(null);
      setApproveNote("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve leave request.",
      );
    } finally {
      setApproveSubmitting(false);
      setActionId(null);
    }
  }

  function handleRejectClick(request: LeaveRow) {
    setRejectingRequest(request);
    setRejectNote(request.reviewNote ?? "");
  }

  async function handleRejectConfirm() {
    if (!rejectingRequest) return;

    const note = rejectNote.trim();
    setRejectSubmitting(true);
    setActionId(rejectingRequest.id);
    try {
      await leave.reject(
        rejectingRequest.id,
        note.length > 0 ? note : undefined,
      );
      await loadLeaveData();
      toast("Leave request rejected.", "success");
      setRejectingRequest(null);
      setRejectNote("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject leave request.",
      );
    } finally {
      setRejectSubmitting(false);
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

      {/* <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm">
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
      </div> */}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-190">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {[
                  "Employee",
                  "Type",
                  "Duration",
                  "Days",
                  "Reason",
                  "Attachment",
                  "Review Note",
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
                    colSpan={9}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    Loading leave requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No leave requests yet for this organization.
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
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
                      <span>{request.days}</span>
                      {request.isUnpaid && (
                        <span className="ml-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-700">
                          unpaid
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm max-w-55 truncate">
                      {request.reason}
                    </td>
                    <td className="px-5 py-3.5 text-sm">
                      {request.attachmentUrl ? (
                        <a
                          href={request.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-600 hover:underline whitespace-nowrap"
                        >
                          <Paperclip size={13} />
                          View
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm max-w-60 truncate">
                      {request.reviewNote?.trim() || "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={request.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      {request.status === "Pending" ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleApproveClick(request)}
                            disabled={actionId === request.id}
                            className="w-8 h-8 rounded-full bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100 disabled:opacity-60 flex items-center justify-center"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={() => handleRejectClick(request)}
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

      <Modal
        isOpen={Boolean(rejectingRequest)}
        onClose={() => {
          if (rejectSubmitting) return;
          setRejectingRequest(null);
          setRejectNote("");
        }}
        title="Reject Leave Request"
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            This action will mark the request as rejected.
          </div>
          <div>
            <p className="text-sm text-slate-700 font-medium">
              {rejectingRequest?.employeeName}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              {rejectingRequest?.type} • {rejectingRequest?.startDate} -{" "}
              {rejectingRequest?.endDate}
            </p>
          </div>
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Rejection Reason{" "}
              <span className="text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={4}
              value={rejectNote}
              onChange={(event) => setRejectNote(event.target.value)}
              placeholder="Add a reason for the employee (optional)..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-300 resize-none"
              maxLength={500}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {rejectNote.length}/500
            </p>
          </div>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setRejectingRequest(null);
                setRejectNote("");
              }}
              disabled={rejectSubmitting}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleRejectConfirm()}
              disabled={rejectSubmitting}
              className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-lg disabled:opacity-60"
            >
              {rejectSubmitting ? "Rejecting..." : "Reject Request"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(approvingRequest)}
        onClose={() => {
          if (approveSubmitting) return;
          setApprovingRequest(null);
          setApproveNote("");
        }}
        title="Approve Leave Request"
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-700">
            This action will mark the request as approved.
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            If this employee's remaining leave balance is insufficient, any excess days will be marked as unpaid and may affect their net pay.
          </div>
          <div>
            <p className="text-sm text-slate-700 font-medium">
              {approvingRequest?.employeeName}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              {approvingRequest?.type} • {approvingRequest?.startDate} - {approvingRequest?.endDate}
            </p>
          </div>
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Review Note <span className="text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={4}
              value={approveNote}
              onChange={(event) => setApproveNote(event.target.value)}
              placeholder="Add a note for the employee (optional)..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-300 resize-none"
              maxLength={500}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {approveNote.length}/500
            </p>
          </div>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setApprovingRequest(null);
                setApproveNote("");
              }}
              disabled={approveSubmitting}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApproveConfirm()}
              disabled={approveSubmitting}
              className="flex-1 py-2.5 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg disabled:opacity-60"
            >
              {approveSubmitting ? "Approving..." : "Approve Request"}
            </button>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
