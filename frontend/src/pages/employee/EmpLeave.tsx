import { useCallback, useEffect, useState } from "react";
import { Plus, CalendarDays } from "lucide-react";
import { PageWrapper, PageHeader, Badge, Modal } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { useToast } from "../../components/Toast";
import {
  leave,
  type LeaveBalanceRecord,
  type LeaveRequestPayload,
  type LeaveRequestSummary,
} from "../../lib/api";
import {
  formatYmd,
  leaveStatusLabel,
  leaveTypeLabel,
} from "../../lib/employeeAdapters";

const LEAVE_TYPE_OPTIONS = [
  { value: "ANNUAL_LEAVE", label: "Annual Leave" },
  { value: "SICK_LEAVE", label: "Sick Leave" },
  { value: "PERSONAL_LEAVE", label: "Personal Leave" },
  { value: "MATERNITY_PATERNITY", label: "Maternity/Paternity" },
] as const;

// Get today's date in YYYY-MM-DD format to disable past dates
function getTodayString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Check if date is in the past
function isDateInPast(dateString: string): boolean {
  if (!dateString) return false;
  const selected = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  selected.setHours(0, 0, 0, 0);
  return selected < today;
}

export default function EmpLeave() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const todayString = getTodayString();
  const [requests, setRequests] = useState<LeaveRequestSummary[]>([]);
  const [balance, setBalance] = useState<LeaveBalanceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<{
    type: LeaveRequestPayload["type"];
    startDate: string;
    endDate: string;
    reason: string;
  }>({
    type: "ANNUAL_LEAVE",
    startDate: "",
    endDate: "",
    reason: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function normalizeYmd(value: string) {
    const raw = value.trim();
    const directYmd = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (directYmd) {
      return directYmd[1];
    }

    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function isDateWithinRange(date: string, start: string, end: string) {
    return date >= start && date <= end;
  }

  const blockedRanges = requests
    .filter(
      (request) =>
        request.status === "PENDING" || request.status === "APPROVED",
    )
    .map((request) => ({
      start: normalizeYmd(request.startDate),
      end: normalizeYmd(request.endDate),
    }))
    .filter((range) => range.start && range.end);

  function isBlockedDate(date: string) {
    const day = normalizeYmd(date);
    if (!day) return false;
    return blockedRanges.some((range) =>
      isDateWithinRange(day, range.start, range.end),
    );
  }

  function hasBlockedOverlap(startDate: string, endDate: string) {
    const start = normalizeYmd(startDate);
    const end = normalizeYmd(endDate);
    if (!start || !end) return false;
    const from = start <= end ? start : end;
    const to = start <= end ? end : start;

    return blockedRanges.some(
      (range) => range.start <= to && range.end >= from,
    );
  }

  const isSubmitBlocked =
    submitting ||
    !form.startDate ||
    !form.endDate ||
    hasBlockedOverlap(form.startDate, form.endDate);

  function setStartDate(nextStartDate: string) {
    if (!nextStartDate) {
      setForm((prev) => ({ ...prev, startDate: "" }));
      setError(null);
      return;
    }

    // Prevent selection of past dates
    if (isDateInPast(nextStartDate)) {
      toast(
        "You cannot apply for leave on or before today. Please select a future date.",
        "error",
      );
      return;
    }

    if (isBlockedDate(nextStartDate)) {
      toast(
        "You already have a pending or approved leave on this date.",
        "error",
      );
      return;
    }

    if (form.endDate && hasBlockedOverlap(nextStartDate, form.endDate)) {
      toast(
        "Selected range overlaps with an existing pending or approved leave request.",
        "error",
      );
      return;
    }

    setError(null);
    setForm((prev) => ({ ...prev, startDate: nextStartDate }));
  }

  function setEndDate(nextEndDate: string) {
    if (!nextEndDate) {
      setForm((prev) => ({ ...prev, endDate: "" }));
      setError(null);
      return;
    }

    // Prevent selection of past dates
    if (isDateInPast(nextEndDate)) {
      toast(
        "You cannot apply for leave on or before today. Please select a future date.",
        "error",
      );
      return;
    }

    if (isBlockedDate(nextEndDate)) {
      toast(
        "You already have a pending or approved leave on this date.",
        "error",
      );
      return;
    }

    if (form.startDate && hasBlockedOverlap(form.startDate, nextEndDate)) {
      toast(
        "Selected range overlaps with an existing pending or approved leave request.",
        "error",
      );
      return;
    }

    setError(null);
    setForm((prev) => ({ ...prev, endDate: nextEndDate }));
  }

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [list, bal] = await Promise.all([leave.my(), leave.myBalance()]);
      setRequests(list);
      setBalance(bal);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load leave");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  function calcDays(start: string, end: string) {
    if (!start || !end) return 0;
    const diff =
      (new Date(end).getTime() - new Date(start).getTime()) / 86400000;
    return Math.max(1, Math.round(diff) + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated || user?.role !== "EMPLOYEE") return;

    if (!form.startDate || !form.endDate) {
      toast("Start date and end date are required.", "error");
      return;
    }

    // Extra security: validate no past dates even at submission
    if (isDateInPast(form.startDate) || isDateInPast(form.endDate)) {
      toast(
        "Cannot apply for leave on or before today. Please select future dates only.",
        "error",
      );
      return;
    }

    // Validate that start date is before or equal to end date
    if (form.startDate > form.endDate) {
      toast("Start date must be before or equal to end date.", "error");
      return;
    }

    if (hasBlockedOverlap(form.startDate, form.endDate)) {
      toast(
        "Selected range overlaps with an existing pending or approved leave request.",
        "error",
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await leave.request({
        type: form.type,
        startDate: form.startDate,
        endDate: form.endDate,
        reason: form.reason.trim() || undefined,
      });
      await load();
      setShowModal(false);
      setSubmitted(true);
      setForm({ type: "ANNUAL_LEAVE", startDate: "", endDate: "", reason: "" });
      setTimeout(() => setSubmitted(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  }

  const balances = balance
    ? [
        {
          label: "Annual Leave",
          used: balance.annualLeaveUsed,
          total: balance.annualLeaveTotal,
          color: "bg-teal-500",
        },
        {
          label: "Sick Leave",
          used: balance.sickLeaveUsed,
          total: balance.sickLeaveTotal,
          color: "bg-blue-500",
        },
        {
          label: "Personal Leave",
          used: balance.personalLeaveUsed,
          total: balance.personalLeaveTotal,
          color: "bg-purple-500",
        },
        {
          label: "Maternity / Paternity",
          used: balance.maternityLeaveUsed,
          total: balance.maternityLeaveTotal,
          color: "bg-pink-500",
        },
      ]
    : [];

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <PageHeader
          title="My Leave"
          subtitle="Sign in as an employee to manage leave."
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <PageHeader
        title="My Leave"
        subtitle="Apply for leave and track your balances"
      >
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          <Plus size={15} />
          New Request
        </button>
      </PageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {submitted && (
        <div className="mb-4 flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm px-4 py-3 rounded-lg">
          <CalendarDays size={15} />
          Leave request submitted successfully! Awaiting approval.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {loading ? (
          <p className="text-slate-400 text-sm col-span-full">
            Loading balances…
          </p>
        ) : balances.length === 0 ? (
          <p className="text-slate-400 text-sm col-span-full">
            No leave balance on file yet.
          </p>
        ) : (
          balances.map((b) => (
            <div
              key={b.label}
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
            >
              <p className="text-slate-500 text-xs mb-1">{b.label}</p>
              <p className="text-slate-900 text-2xl font-bold mb-2">
                {b.total - b.used}{" "}
                <span className="text-slate-400 text-sm font-normal">
                  days left
                </span>
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${b.color}`}
                  style={{
                    width: `${b.total > 0 ? Math.min(100, Math.round((b.used / b.total) * 100)) : 0}%`,
                  }}
                />
              </div>
              <p className="text-slate-400 text-xs mt-1.5">
                {b.used} used of {b.total}
              </p>
            </div>
          ))
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-slate-900 font-semibold text-base">
            My Leave Requests
          </h2>
        </div>
        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">
            Loading…
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <CalendarDays size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No leave requests yet</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {requests.map((r) => (
              <div
                key={r.id}
                className="px-5 py-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div>
                  <p className="text-slate-800 font-medium text-sm">
                    {leaveTypeLabel(r.type)}
                  </p>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {formatYmd(r.startDate)} — {formatYmd(r.endDate)} &middot;{" "}
                    {r.days} day{r.days !== 1 ? "s" : ""}
                  </p>
                  {r.reason && (
                    <p className="text-slate-500 text-xs mt-0.5 italic">
                      &quot;{r.reason}&quot;
                    </p>
                  )}
                </div>
                <Badge status={leaveStatusLabel(r.status)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="New Leave Request"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Leave Type
            </label>
            <select
              value={form.type}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  type: e.target.value as LeaveRequestPayload["type"],
                }))
              }
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              {LEAVE_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                required
                min={todayString}
                value={form.startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-xs text-slate-400 mt-1">
                Can only select today or future dates
              </p>
            </div>
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">
                End Date
              </label>
              <input
                type="date"
                required
                min={todayString}
                value={form.endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-xs text-slate-400 mt-1">
                Can only select today or future dates
              </p>
            </div>
          </div>
          {form.startDate && form.endDate && (
            <p className="text-teal-600 text-xs font-medium">
              Duration: {calcDays(form.startDate, form.endDate)} day(s)
            </p>
          )}
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Reason <span className="text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={3}
              value={form.reason}
              onChange={(e) =>
                setForm((p) => ({ ...p, reason: e.target.value }))
              }
              placeholder="Briefly describe the reason..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitBlocked}
              className="flex-1 py-2.5 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Submitting…" : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
