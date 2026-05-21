import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, CalendarDays, AlertTriangle, Paperclip } from "lucide-react";
import { PageWrapper, PageHeader, Badge, Modal } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { useToast } from "../../components/Toast";
import {
  leave,
  attendance,
  type EmployeeBalanceResponse,
  type LeaveRequestSummary,
} from "../../lib/api";
import {
  formatYmd,
  leaveStatusLabel,
  leaveTypeLabel,
} from "../../lib/employeeAdapters";

function getTodayString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isDateInPast(dateString: string): boolean {
  if (!dateString) return false;
  const selected = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  selected.setHours(0, 0, 0, 0);
  return selected < today;
}

const BAR_COLORS = [
  "bg-teal-500",
  "bg-blue-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-emerald-500",
];

export default function EmpLeave() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const todayString = getTodayString();
  const [requests, setRequests] = useState<LeaveRequestSummary[]>([]);
  const [balance, setBalance] = useState<EmployeeBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ policyId: "", startDate: "", endDate: "", reason: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isClockedInToday, setIsClockedInToday] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function normalizeYmd(value: string) {
    const raw = value.trim();
    const directYmd = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (directYmd) return directYmd[1];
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
    .filter((r) => r.status === "PENDING" || r.status === "APPROVED")
    .map((r) => ({ start: normalizeYmd(r.startDate), end: normalizeYmd(r.endDate) }))
    .filter((range) => range.start && range.end);

  function isBlockedDate(date: string) {
    const day = normalizeYmd(date);
    if (!day) return false;
    return blockedRanges.some((range) => isDateWithinRange(day, range.start, range.end));
  }

  function hasBlockedOverlap(startDate: string, endDate: string) {
    const start = normalizeYmd(startDate);
    const end = normalizeYmd(endDate);
    if (!start || !end) return false;
    const from = start <= end ? start : end;
    const to = start <= end ? end : start;
    if (isClockedInToday && todayString >= from && todayString <= to) return true;
    return blockedRanges.some((range) => range.start <= to && range.end >= from);
  }

  const isSubmitBlocked =
    submitting ||
    !form.policyId ||
    !form.startDate ||
    !form.endDate ||
    hasBlockedOverlap(form.startDate, form.endDate);

  function setStartDate(nextStartDate: string) {
    if (!nextStartDate) { setForm((prev) => ({ ...prev, startDate: "" })); setError(null); return; }
    if (isDateInPast(nextStartDate)) { toast("Cannot apply for leave on or before today.", "error"); return; }
    if (isClockedInToday && normalizeYmd(nextStartDate) === todayString) { toast("You are currently clocked in. Clock out before applying for leave today.", "error"); return; }
    if (isBlockedDate(nextStartDate)) { toast("You already have a pending or approved leave on this date.", "error"); return; }
    if (form.endDate && hasBlockedOverlap(nextStartDate, form.endDate)) { toast("Selected range overlaps with an existing leave request.", "error"); return; }
    setError(null);
    setForm((prev) => ({ ...prev, startDate: nextStartDate }));
  }

  function setEndDate(nextEndDate: string) {
    if (!nextEndDate) { setForm((prev) => ({ ...prev, endDate: "" })); setError(null); return; }
    if (isDateInPast(nextEndDate)) { toast("Cannot apply for leave on or before today.", "error"); return; }
    if (isClockedInToday && normalizeYmd(nextEndDate) === todayString) { toast("You are currently clocked in. Clock out before applying for leave today.", "error"); return; }
    if (isBlockedDate(nextEndDate)) { toast("You already have a pending or approved leave on this date.", "error"); return; }
    if (form.startDate && hasBlockedOverlap(form.startDate, nextEndDate)) { toast("Selected range overlaps with an existing leave request.", "error"); return; }
    setError(null);
    setForm((prev) => ({ ...prev, endDate: nextEndDate }));
  }

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") { setLoading(false); return; }
    setError(null);
    try {
      const [list, bal, todayAtt] = await Promise.all([
        leave.my(),
        leave.myBalance(),
        attendance.today(),
      ]);
      setRequests(list);
      setBalance(bal);
      setIsClockedInToday(Boolean(todayAtt?.clockIn && !todayAtt?.clockOut));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load leave");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => { void load(); }, [load]);

  // Auto-select first available policy when balance loads
  useEffect(() => {
    if (!balance || form.policyId) return;
    const options = [
      ...balance.pooled,
      ...balance.separate.filter((s) => s.remaining !== null),
    ];
    if (options.length > 0) setForm((prev) => ({ ...prev, policyId: options[0].policyId }));
  }, [balance, form.policyId]);

  function calcDays(start: string, end: string) {
    if (!start || !end) return 0;
    return Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated || user?.role !== "EMPLOYEE") return;
    if (!form.startDate || !form.endDate) { toast("Start date and end date are required.", "error"); return; }
    if (isDateInPast(form.startDate) || isDateInPast(form.endDate)) { toast("Cannot apply for leave on or before today.", "error"); return; }
    if (form.startDate > form.endDate) { toast("Start date must be before or equal to end date.", "error"); return; }
    if (hasBlockedOverlap(form.startDate, form.endDate)) {
      const msg = isClockedInToday && todayString >= normalizeYmd(form.startDate) && todayString <= normalizeYmd(form.endDate)
        ? "You are currently clocked in. Clock out before applying for leave today."
        : "Selected range overlaps with an existing leave request.";
      toast(msg, "error");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await leave.request({
        policyId: form.policyId,
        startDate: form.startDate,
        endDate: form.endDate,
        reason: form.reason.trim() || undefined,
        file: attachmentFile ?? undefined,
      });
      if (result.warnings && result.warnings.length > 0) {
        result.warnings.forEach((w) => toast(w, "info"));
      }
      await load();
      setShowModal(false);
      toast("Leave request submitted! Awaiting approval.", "success");
      setForm((prev) => ({ ...prev, policyId: prev.policyId, startDate: "", endDate: "", reason: "" }));
      setAttachmentFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <PageHeader title="My Leave" subtitle="Sign in as an employee to manage leave." />
      </PageWrapper>
    );
  }

  const policyOptions = balance
    ? [
        ...balance.pooled,
        ...balance.separate.filter((s) => s.remaining !== null),
      ]
    : [];

  const selectedPolicy = policyOptions.find((p) => p.policyId === form.policyId);
  const requestedDays =
    form.startDate && form.endDate ? calcDays(form.startDate, form.endDate) : 0;
  const policyRemaining = selectedPolicy ? Math.max(0, selectedPolicy.remaining ?? 0) : 0;
  const willBeUnpaidDays =
    requestedDays > 0 && selectedPolicy ? Math.max(0, requestedDays - policyRemaining) : 0;

  return (
    <PageWrapper>
      <PageHeader title="My Leave" subtitle="Apply for leave and track your balances">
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

      {/* Leave Bank */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm animate-pulse">
              <div className="h-3 bg-slate-100 rounded w-24 mb-3" />
              <div className="h-8 bg-slate-100 rounded w-16 mb-3" />
              <div className="h-1.5 bg-slate-100 rounded-full" />
            </div>
          ))}
        </div>
      ) : !balance || (balance.pooled.length === 0 && balance.separate.length === 0) ? (
        <div className="mb-6 bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-slate-400 text-sm text-center">
          No leave policies configured yet.
        </div>
      ) : (
        <>
          {/* All leave type cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            {[...balance.pooled, ...balance.separate].map((entry, idx) => {
              const remaining = Math.max(0, entry.remaining ?? 0);
              const pct = entry.total > 0 ? Math.min(100, Math.round((entry.used / entry.total) * 100)) : 0;
              const color = BAR_COLORS[idx % BAR_COLORS.length];
              return (
                <div key={entry.policyId} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <p className="text-slate-500 text-xs mb-1">{entry.name}</p>
                  <p className="text-slate-900 text-2xl font-bold mb-2">
                    {remaining}{" "}
                    <span className="text-slate-400 text-sm font-normal">days left</span>
                  </p>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-slate-400 text-xs mt-1.5">{entry.used} used of {entry.total}</p>
                </div>
              );
            })}

            {/* Total Pool card */}
            {balance.pooled.length > 1 && (
              <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 shadow-sm">
                <p className="text-teal-600 text-xs mb-1">Total Pool</p>
                <p className="text-teal-900 text-2xl font-bold mb-2">
                  {balance.totalPool}{" "}
                  <span className="text-teal-500 text-sm font-normal">days left</span>
                </p>
                <div className="w-full h-1.5 bg-teal-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-400"
                    style={{
                      width: `${(() => {
                        const totalAll = balance.pooled.reduce((s, p) => s + p.total, 0);
                        return totalAll > 0 ? Math.min(100, Math.round(((totalAll - balance.totalPool) / totalAll) * 100)) : 0;
                      })()}%`,
                    }}
                  />
                </div>
                <p className="text-teal-500 text-xs mt-1.5">
                  {balance.pooled.reduce((s, p) => s + p.used, 0)} used of{" "}
                  {balance.pooled.reduce((s, p) => s + p.total, 0)}
                </p>
              </div>
            )}
          </div>

          {/* Unpaid warning */}
          {balance.unpaidDays > 0 && (
            <div className="mb-6 flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm shadow-sm">
              <AlertTriangle size={16} className="shrink-0 text-amber-500" />
              <span>Unpaid Leave: <strong>{balance.unpaidDays} day(s)</strong> taken without balance</span>
            </div>
          )}
        </>
      )}

      {/* Leave requests table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-slate-900 font-semibold text-base">My Leave Requests</h2>
        </div>
        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">Loading…</div>
        ) : requests.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <CalendarDays size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No leave requests yet</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {requests.map((r) => (
              <div key={r.id} className="px-5 py-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-slate-800 font-medium text-sm">{leaveTypeLabel(r.type)}</p>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {formatYmd(r.startDate)} — {formatYmd(r.endDate)} &middot; {r.days} day{r.days !== 1 ? "s" : ""}
                  </p>
                  {r.reason && (
                    <p className="text-slate-500 text-xs mt-0.5 italic">&quot;{r.reason}&quot;</p>
                  )}
                  {r.attachmentUrl && (
                    <a
                      href={r.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-teal-600 hover:underline mt-0.5"
                    >
                      <Paperclip size={11} />
                      Attachment
                    </a>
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
        onClose={() => {
          if (submitting) return;
          setShowModal(false);
          setAttachmentFile(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
        }}
        title="New Leave Request"
        locked={submitting}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">Leave Type</label>
            {policyOptions.length === 0 ? (
              <p className="text-slate-400 text-sm">No leave policies available. Contact HR.</p>
            ) : (
              <select
                value={form.policyId}
                onChange={(e) => setForm((p) => ({ ...p, policyId: e.target.value }))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              >
                {policyOptions.map((p) => (
                  <option key={p.policyId} value={p.policyId}>
                    {p.name} ({p.remaining ?? 0} remaining)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">Start Date</label>
              <input
                type="date"
                required
                min={todayString}
                value={form.startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-xs text-slate-400 mt-1">Future dates only</p>
            </div>
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">End Date</label>
              <input
                type="date"
                required
                min={todayString}
                value={form.endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-xs text-slate-400 mt-1">Future dates only</p>
            </div>
          </div>

          {form.startDate && form.endDate && (
            <div className="space-y-2">
              <p className={`text-xs font-medium ${willBeUnpaidDays > 0 ? "text-amber-600" : "text-teal-600"}`}>
                Duration: {calcDays(form.startDate, form.endDate)} day(s)
              </p>
              {willBeUnpaidDays > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500" />
                  <p className="text-xs text-amber-800">
                    {policyRemaining === 0
                      ? `All ${requestedDays} day${requestedDays !== 1 ? "s" : ""} requested will be unpaid.`
                      : `You have ${policyRemaining} day${policyRemaining !== 1 ? "s" : ""} remaining — ${willBeUnpaidDays} of ${requestedDays} days requested will be unpaid.`}
                  </p>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Reason <span className="text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={3}
              value={form.reason}
              onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Briefly describe the reason..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 resize-none"
            />
          </div>

          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Attachment <span className="text-slate-400">(optional — PDF, DOC, image)</span>
            </label>
            <label className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-100 transition-colors">
              <Paperclip size={15} className="text-slate-400 shrink-0" />
              <span className="text-sm text-slate-500 truncate flex-1">
                {attachmentFile ? attachmentFile.name : "Choose file…"}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                className="sr-only"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {attachmentFile && (
              <button
                type="button"
                onClick={() => { setAttachmentFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                className="mt-1 text-xs text-slate-400 hover:text-red-500 transition-colors"
              >
                Remove
              </button>
            )}
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowModal(false);
                setAttachmentFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              disabled={submitting}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitBlocked || policyOptions.length === 0}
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
