import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  MinusCircle,
  Pause,
  Play,
  LogOut,
} from "lucide-react";
import { PageWrapper, PageHeader, Badge, Modal } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { attendance, type AttendanceRecordSummary } from "../../lib/api";
import {
  attendanceRecordDayKey,
  attendanceDisplayDate,
  attendanceStatusLabel,
  formatTimeFull,
  formatDurationHMS,
} from "../../lib/employeeAdapters";

const TARGET_MS = 8 * 60 * 60 * 1000;

type AttendanceRow = {
  id: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  hours: number | null;
  status: string;
};

type ViewTab = "monthly" | "detailed";

/** Client-side active work timer while clocked in (pause/resume). Synced to localStorage per day. */
type LocalTimer = {
  serverClockInIso: string;
  accumulatedMs: number;
  runningSinceIso: string | null;
};

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function storageKey(employeeId: string) {
  return `teamops.empActiveTimer.${employeeId}.${dayKey()}`;
}

function loadLocalTimer(employeeId: string): LocalTimer | null {
  try {
    const raw = localStorage.getItem(storageKey(employeeId));
    if (!raw) return null;
    return JSON.parse(raw) as LocalTimer;
  } catch {
    return null;
  }
}

function saveLocalTimer(employeeId: string, t: LocalTimer | null) {
  try {
    if (!t) localStorage.removeItem(storageKey(employeeId));
    else localStorage.setItem(storageKey(employeeId), JSON.stringify(t));
  } catch {
    // ignore
  }
}

function activeWorkMs(timer: LocalTimer, now = Date.now()): number {
  const base = timer.accumulatedMs;
  if (!timer.runningSinceIso) return base;
  return base + (now - new Date(timer.runningSinceIso).getTime());
}

function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function toDateKey(iso: string): string {
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})(T00:00:00|$)/);
  const d = m ? new Date(`${m[1]}T00:00:00`) : new Date(iso);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fmtRangeDate(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function buildDateRange(fromDate: string, toDate: string): string[] {
  const keys: string[] = [];
  const current = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  while (current <= end) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, "0");
    const day = String(current.getDate()).padStart(2, "0");
    keys.push(`${year}-${month}-${day}`);
    current.setDate(current.getDate() + 1);
  }
  return keys;
}

const DONUT_PX = 216;

/** Teal arc length along the circle (same units as circumference). Tiny real progress vs 8h is nearly invisible without a floor. */
function donutArcLength(
  progress: number,
  circumference: number,
  radius: number,
) {
  const p = Math.min(1, Math.max(0, progress));
  if (p <= 0) return 0;
  if (p >= 1) return circumference;
  const raw = circumference * p;
  // Show at least a short arc so early seconds/minutes still read as “filling” (then tracks true progress once raw exceeds this).
  const minArc = Math.max(radius * 0.14, circumference * 0.0045);
  return Math.max(raw, minArc);
}

function WorkDonut({ progress }: { progress: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const dash = donutArcLength(progress, c, r);
  return (
    <div className="relative flex items-center justify-center">
      <svg
        width={DONUT_PX}
        height={DONUT_PX}
        viewBox="0 0 120 120"
        className="-rotate-90 drop-shadow-sm"
      >
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="11"
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="url(#donutGrad)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          className="transition-[stroke-dasharray] duration-500 ease-out"
        />
        <defs>
          <linearGradient id="donutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8a0620" />
            <stop offset="100%" stopColor="#f05b6a" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
        active
          ? "bg-teal-500 text-white shadow-sm"
          : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

const CARDS_PER_PAGE = 12;

export default function EmpAttendance() {
  const { user, isAuthenticated } = useAuth();
  const [history, setHistory] = useState<AttendanceRow[]>([]);
  const [todayRecord, setTodayRecord] = useState<AttendanceRow | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All Statuses" | AttendanceRow["status"]
  >("All Statuses");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localTimer, setLocalTimer] = useState<LocalTimer | null>(null);
  const [tick, setTick] = useState(0);
  const [showClockOutModal, setShowClockOutModal] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [historyView, setHistoryView] = useState<ViewTab>("monthly");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [cardPage, setCardPage] = useState(1);

  const employeeId = user?.employeeId ?? "";

  const refresh = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [myRows, today] = await Promise.all([
        attendance.my(),
        attendance.today(),
      ]);
      const normalizeRow = (r: AttendanceRecordSummary): AttendanceRow => {
        return {
          id: r.id,
          date: r.date,
          clockIn: r.clockIn ?? null,
          clockOut: r.clockOut ?? null,
          hours: typeof r.hours === "number" ? r.hours : null,
          status: r.status,
        };
      };
      setHistory(myRows.map(normalizeRow));
      setTodayRecord(today ? normalizeRow(today) : null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load attendance";
      setError(msg);
      setToast({ type: "error", message: msg });
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // If attendance.today() returns null but history already has today's record, use it as fallback.
  const todayYmd = dayKey();
  const todayFromHistory = !loading
    ? (history.find((r) => attendanceRecordDayKey(r) === todayYmd) ?? null)
    : null;
  const effectiveTodayRecord = todayRecord ?? todayFromHistory;
  const clockInIso = effectiveTodayRecord?.clockIn ?? null;
  const clockOutIso = effectiveTodayRecord?.clockOut ?? null;
  const clockedIn = Boolean(clockInIso && !clockOutIso);

  useEffect(() => {
    if (!employeeId || !clockedIn || !clockInIso) {
      setLocalTimer(null);
      return;
    }
    const stored = loadLocalTimer(employeeId);
    const serverIn = new Date(clockInIso).toISOString();
    if (stored && stored.serverClockInIso === serverIn) {
      setLocalTimer(stored);
      return;
    }
    const initial: LocalTimer = {
      serverClockInIso: serverIn,
      accumulatedMs: 0,
      runningSinceIso: serverIn,
    };
    saveLocalTimer(employeeId, initial);
    setLocalTimer(initial);
  }, [employeeId, clockedIn, clockInIso]);

  const isRunning = Boolean(localTimer?.runningSinceIso);
  const isPaused =
    clockedIn && localTimer != null && !localTimer.runningSinceIso;

  useEffect(() => {
    if (!clockedIn || !isRunning) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [clockedIn, isRunning]);

  const activeMs = localTimer ? activeWorkMs(localTimer) : 0;
  void tick;

  const donutProgress = activeMs / TARGET_MS;

  function pushToast(type: "success" | "error", message: string) {
    setToast({ type, message });
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  function persistTimer(next: LocalTimer | null) {
    if (employeeId) saveLocalTimer(employeeId, next);
    setLocalTimer(next);
  }

  function handlePause() {
    if (!localTimer || !employeeId) return;
    const now = Date.now();
    const next: LocalTimer = {
      ...localTimer,
      accumulatedMs: activeWorkMs(localTimer, now),
      runningSinceIso: null,
    };
    persistTimer(next);
    pushToast(
      "success",
      "Timer paused. Resume when you are ready to continue.",
    );
  }

  function handleResume() {
    if (!localTimer || !employeeId) return;
    const next: LocalTimer = {
      ...localTimer,
      runningSinceIso: new Date().toISOString(),
    };
    persistTimer(next);
    pushToast("success", "Timer resumed.");
  }

  async function handleClockIn() {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") return;
    setActionLoading(true);
    setError(null);
    try {
      await attendance.clockIn();
      await refresh();
      pushToast("success", "Clocked in. Your active timer has started.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Clock in failed";
      setError(msg);
      pushToast("error", msg);
    } finally {
      setActionLoading(false);
    }
  }

  async function confirmClockOut() {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") return;
    const workedSnapshot = localTimer ? activeWorkMs(localTimer) : 0;
    setActionLoading(true);
    setError(null);
    try {
      await attendance.clockOut();
      if (employeeId) saveLocalTimer(employeeId, null);
      setLocalTimer(null);
      setShowClockOutModal(false);
      await refresh();
      pushToast(
        "success",
        `Clocked out. Active time this session: ${formatDuration(workedSnapshot)}`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Clock out failed";
      setError(msg);
      pushToast("error", msg);
    } finally {
      setActionLoading(false);
    }
  }

  const clockInTime = clockInIso ? formatTimeFull(clockInIso) : null;
  const clockOutTime = clockOutIso ? formatTimeFull(clockOutIso) : null;

  const filteredHistory = useMemo(() => {
    const query = search.trim().toLowerCase();
    return history.filter((row) => {
      const matchSearch =
        query.length === 0 ||
        attendanceDisplayDate(row).toLowerCase().includes(query) ||
        attendanceStatusLabel(row.status).toLowerCase().includes(query);
      const matchStatus =
        statusFilter === "All Statuses" || row.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [history, search, statusFilter]);

  const historyByDate = useMemo(() => {
    return history.reduce<Record<string, AttendanceRow>>((acc, row) => {
      const dayKey = attendanceRecordDayKey(row) || toDateKey(row.date);
      acc[dayKey] = row;
      return acc;
    }, {});
  }, [history]);

  const allDateKeys = useMemo(
    () => Object.keys(historyByDate).sort(),
    [historyByDate],
  );
  const minDateKey = allDateKeys[0] ?? "";
  const maxDateKey = allDateKeys[allDateKeys.length - 1] ?? "";
  const effectiveFrom = fromDate || minDateKey;
  const effectiveTo = toDate || maxDateKey;
  const isInvalidRange = Boolean(
    effectiveFrom && effectiveTo && effectiveFrom > effectiveTo,
  );

  const dayRows = useMemo(() => {
    if (isInvalidRange || !effectiveFrom || !effectiveTo) return [];
    return buildDateRange(effectiveFrom, effectiveTo).map((dateKey) => {
      const record = historyByDate[dateKey];
      const netHours = record?.hours ?? 0;
      const progress = Math.max(
        0,
        Math.min(100, Math.round((netHours / 8) * 100)),
      );
      return { dateKey, record, netHours, progress };
    });
  }, [historyByDate, effectiveFrom, effectiveTo, isInvalidRange]);

  const pageCount = Math.ceil(dayRows.length / CARDS_PER_PAGE);
  const visibleDayRows = useMemo(
    () => dayRows.slice((cardPage - 1) * CARDS_PER_PAGE, cardPage * CARDS_PER_PAGE),
    [dayRows, cardPage],
  );

  useEffect(() => { setCardPage(1); }, [fromDate, toDate, historyView]);

  const present = history.filter((r) => r.status === "PRESENT").length;
  const late = history.filter((r) => r.status === "LATE").length;
  const absent = history.filter((r) => r.status === "ABSENT").length;

  const todayHeading = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <PageHeader
          title="My Attendance"
          subtitle="Sign in as an employee to use attendance."
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <PageHeader
        title="My Attendance"
        subtitle="Track your daily clock-ins and work history"
      />

      {toast && (
        <div
          className={`fixed top-4 right-4 z-[60] max-w-sm rounded-xl border px-4 py-3 text-sm shadow-lg animate-[fadeInUp_0.25s_ease] ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
          role="status"
        >
          <p className="font-medium">
            {toast.type === "success" ? "Done" : "Error"}
          </p>
          <p className="mt-0.5 opacity-90">{toast.message}</p>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 size={20} className="text-emerald-600" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Present Days</p>
            <p className="text-slate-900 text-xl font-bold">
              {loading ? "—" : present}
            </p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
            <AlertCircle size={20} className="text-amber-600" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Late Arrivals</p>
            <p className="text-slate-900 text-xl font-bold">
              {loading ? "—" : late}
            </p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
            <MinusCircle size={20} className="text-red-500" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Absent Days</p>
            <p className="text-slate-900 text-xl font-bold">
              {loading ? "—" : absent}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
        <h2 className="text-slate-900 font-semibold text-base mb-4">
          Today — {todayHeading}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="flex flex-col items-center justify-center gap-3">
            <div
              className="relative shrink-0"
              style={{ width: DONUT_PX, height: DONUT_PX }}
            >
              <WorkDonut progress={donutProgress} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                <p className="text-sm font-medium tabular-nums tracking-tight text-slate-800 sm:text-base">
                  {formatDuration(activeMs)}
                </p>
                <p className="mt-1 text-[11px] leading-tight text-slate-500 sm:text-xs">
                  Active work time
                </p>
                <p className="mt-1 text-[10px] font-medium leading-tight text-teal-600 sm:text-[11px]">
                  Goal {formatDuration(TARGET_MS)}
                  {donutProgress >= 1 ? " · Goal reached" : ""}
                </p>
              </div>
            </div>
            <p className="max-w-xs text-center text-xs text-slate-400">
              Pause stops the active timer; resume continues from the same
              total. Official clock-out time is recorded when you confirm
              checkout.
            </p>
          </div>

          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 text-center sm:text-left">
              <div>
                <p className="text-slate-400 text-xs mb-1">Clock in</p>
                <p
                  className={`text-lg font-bold ${clockInTime ? "text-slate-900" : "text-slate-300"}`}
                >
                  {clockInTime ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-xs mb-1">Clock out</p>
                <p
                  className={`text-lg font-bold ${clockOutTime ? "text-slate-900" : "text-slate-300"}`}
                >
                  {clockOutTime ?? "—"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              {loading && !effectiveTodayRecord ? (
                <div className="h-12 w-36 animate-pulse rounded-xl bg-slate-100" />
              ) : !clockedIn ? (
                <button
                  type="button"
                  onClick={() => void handleClockIn()}
                  disabled={actionLoading || loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Clock size={16} />
                  {actionLoading ? "Please wait…" : "Clock In"}
                </button>
              ) : (
                <>
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={handlePause}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <Pause size={16} />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResume}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                    >
                      <Play size={16} />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowClockOutModal(true)}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <LogOut size={16} />
                    Clock Out
                  </button>
                </>
              )}
            </div>

            {clockedIn && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                    isRunning
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isRunning ? "animate-pulse bg-emerald-500" : "bg-amber-500"}`}
                  />
                  {isRunning ? "Timer running" : isPaused ? "Paused" : "—"}
                </span>
                {clockInTime && (
                  <span className="text-slate-500">
                    Shift started {clockInTime}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        isOpen={showClockOutModal}
        onClose={() => !actionLoading && setShowClockOutModal(false)}
        title="Clock out?"
        locked={actionLoading}
      >
        <p className="text-slate-600 text-sm leading-relaxed">
          You have{" "}
          <strong className="text-slate-900">{formatDuration(activeMs)}</strong>{" "}
          of active work time recorded for today (goal{" "}
          {formatDuration(TARGET_MS)}). The server will store your official
          clock-out time when you confirm.
        </p>
        <p className="mt-3 text-slate-500 text-xs">
          Are you sure you want to end your shift now?
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setShowClockOutModal(false)}
            disabled={actionLoading}
            className="flex-1 min-w-[120px] rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirmClockOut()}
            disabled={actionLoading}
            className="flex-1 min-w-[120px] rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {actionLoading ? "Working…" : "Yes, clock out"}
          </button>
        </div>
      </Modal>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-slate-900 font-semibold text-base">
            Attendance History
          </h2>
          <div className="flex gap-2">
            <TabButton
              active={historyView === "monthly"}
              onClick={() => setHistoryView("monthly")}
            >
              Monthly Summary
            </TabButton>
            <TabButton
              active={historyView === "detailed"}
              onClick={() => setHistoryView("detailed")}
            >
              Details ({history.length})
            </TabButton>
          </div>
        </div>

        {historyView === "monthly" && (
          <div className="p-5 space-y-4">
            <div className="bg-slate-50 rounded-lg p-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                  className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="text-xs text-slate-500 hover:text-slate-700 font-medium px-3 py-2"
              >
                Clear
              </button>
              <span className="text-xs text-slate-500 ml-auto">
                {dayRows.length} days in view
              </span>
            </div>

            {isInvalidRange ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                Invalid range: From date must be before To date.
              </div>
            ) : dayRows.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">
                No attendance records found for the selected range.
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleDayRows.map(({ dateKey, record, progress }) => (
                  <div
                    key={dateKey}
                    className="border border-slate-200 rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <h3 className="font-semibold text-slate-900 text-sm">
                        {fmtRangeDate(dateKey)}
                      </h3>
                      <div
                        className="relative h-12 w-12 rounded-full"
                        style={{
                          background: `conic-gradient(#aa0727 ${progress}%, #e2e8f0 ${progress}% 100%)`,
                        }}
                      >
                        <div className="absolute inset-[5px] rounded-full bg-white flex items-center justify-center text-[10px] font-semibold text-slate-700">
                          {progress}%
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Status</span>
                        <Badge
                          status={
                            record
                              ? attendanceStatusLabel(record.status)
                              : "No Record"
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Clock In</span>
                        <span className="font-medium text-slate-700">
                          {record?.clockIn ? formatTimeFull(record.clockIn) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Clock Out</span>
                        <span className="font-medium text-slate-700">
                          {record?.clockOut ? formatTimeFull(record.clockOut) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-semibold">
                        <span className="text-slate-700">Net Hours</span>
                        <span className="text-slate-800">
                          {record?.clockIn && record?.clockOut
                            ? formatDurationHMS((new Date(record.clockOut).getTime() - new Date(record.clockIn).getTime()) / 3600000)
                            : record?.hours != null
                              ? formatDurationHMS(record.hours)
                              : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">
                          Target Completion
                        </span>
                        <span className="font-medium text-teal-700">
                          {progress}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {pageCount > 1 && (
                <div className="flex items-center justify-center gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setCardPage((p) => p - 1)}
                    disabled={cardPage === 1}
                    className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-500">
                    Page {cardPage} of {pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCardPage((p) => p + 1)}
                    disabled={cardPage === pageCount}
                    className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              )}
              </>
            )}
          </div>
        )}

        {historyView === "detailed" && (
          <>
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search date or status..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 placeholder-slate-400 text-sm rounded-lg px-4 py-2 w-56 pr-8 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-base leading-none"
                    >
                      ×
                    </button>
                  )}
                </div>
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(
                      event.target.value as
                        | "All Statuses"
                        | AttendanceRow["status"],
                    )
                  }
                  className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
                >
                  {[
                    "All Statuses",
                    "PRESENT",
                    "LATE",
                    "HALF_DAY",
                    "ABSENT",
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="text-left text-slate-500 font-medium px-5 py-3">
                      Date
                    </th>
                    <th className="text-left text-slate-500 font-medium px-5 py-3">
                      Clock In
                    </th>
                    <th className="text-left text-slate-500 font-medium px-5 py-3">
                      Clock Out
                    </th>
                    <th className="text-left text-slate-500 font-medium px-5 py-3">
                      Duration
                    </th>
                    <th className="text-left text-slate-500 font-medium px-5 py-3">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-slate-400"
                      >
                        Loading…
                      </td>
                    </tr>
                  ) : history.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-slate-400"
                      >
                        No attendance records yet
                      </td>
                    </tr>
                  ) : filteredHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-slate-400"
                      >
                        No attendance records match your current search/filter
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((r) => (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50 transition-colors"
                      >
                        <td className="px-5 py-3 text-slate-700 font-medium">
                          {attendanceDisplayDate(r)}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {r.clockIn ? formatTimeFull(r.clockIn) : "—"}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {r.clockOut ? formatTimeFull(r.clockOut) : "—"}
                        </td>
                        <td className="px-5 py-3 text-slate-600 text-xs sm:text-sm">
                          {(() => {
                            if (r.clockIn && r.clockOut) {
                              const ms =
                                new Date(r.clockOut).getTime() -
                                new Date(r.clockIn).getTime();
                              if (!Number.isNaN(ms) && ms >= 0)
                                return formatDurationHMS(ms / 3600000);
                            }
                            if (r.hours != null && Number.isFinite(r.hours))
                              return formatDurationHMS(r.hours);
                            return "—";
                          })()}
                        </td>
                        <td className="px-5 py-3">
                          <Badge status={attendanceStatusLabel(r.status)} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </PageWrapper>
  );
}
