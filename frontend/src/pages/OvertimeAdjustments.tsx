import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Pencil, Plus } from "lucide-react";
import {
  Avatar,
  Badge,
  Modal,
  PageHeader,
  PageWrapper,
  StatCard,
} from "../components/ui";
import {
  attendance,
  employees,
  type AttendanceManualCreatePayload,
  type AttendanceRecordSummary,
  type EmployeeRecord,
} from "../lib/api";
import {
  attendanceDisplayDate,
  attendanceStatusLabel,
  formatTimeFull,
  formatDurationHMS,
  formatYmd,
} from "../lib/employeeAdapters";

type Row = AttendanceRecordSummary & {
  employeeName: string;
  avatarText: string;
  displayDate: string;
  isWeekend: boolean;
};

type EditForm = {
  clockIn: string;
  clockOut: string;
  status: AttendanceRecordSummary["status"];
  notes: string;
  overtimeNote: string;
};

type ManualForm = {
  employeeId: string;
  date: string;
  clockIn: string;
  clockOut: string;
  status: AttendanceRecordSummary["status"];
  notes: string;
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

function isoToLocalInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function localInputToIso(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isWeekend(iso: string) {
  const date = new Date(iso);
  const day = date.getDay();
  return day === 0 || day === 6;
}

function createInitialManualForm(): ManualForm {
  return {
    employeeId: "",
    date: formatYmd(new Date()),
    clockIn: "",
    clockOut: "",
    status: "PRESENT",
    notes: "",
  };
}

const APPROVE_BUTTON_GRADIENT_STYLE = {
  background:
    "linear-gradient(135deg, #0d9488 0%, #14b8a6 50%, #2dd4bf 100%)",
};

export default function OvertimeAdjustments() {
  const [rows, setRows] = useState<Row[]>([]);
  const [employeesList, setEmployeesList] = useState<EmployeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "ALL" | "PENDING" | "MANUAL" | "WEEKEND" | "APPROVED" | "REJECTED"
  >("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingOtId, setSavingOtId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [editForm, setEditForm] = useState<EditForm>({
    clockIn: "",
    clockOut: "",
    status: "PRESENT",
    notes: "",
    overtimeNote: "",
  });
  const [manualForm, setManualForm] = useState<ManualForm>(
    createInitialManualForm,
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [attendanceRows, employeeRows] = await Promise.all([
        attendance.list(),
        employees.list({ status: "ACTIVE" }),
      ]);

      const employeeMap = new Map(employeeRows.map((employee) => [employee.id, employee]));
      const mapped: Row[] = attendanceRows.map((row) => {
        const employee = row.employee ?? employeeMap.get(row.employeeId);
        const employeeName = employee?.name ?? "Unknown Employee";
        return {
          ...row,
          employeeName,
          avatarText: avatarInitials(employeeName, employee?.avatar),
          displayDate: attendanceDisplayDate({ date: row.date, clockIn: row.clockIn, clockOut: row.clockOut }),
          isWeekend: isWeekend(row.clockIn ?? row.clockOut ?? row.date),
        };
      });

      setEmployeesList(employeeRows);
      setRows(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load adjustments",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openEdit(row: Row) {
    setEditing(row);
    setEditForm({
      clockIn: isoToLocalInput(row.clockIn),
      clockOut: isoToLocalInput(row.clockOut),
      status: row.status,
      notes: row.notes ?? "",
      overtimeNote: row.overtimeNote ?? "",
    });
    setFormError("");
  }

  async function decideOvertime(
    recordId: string,
    decision: "APPROVED" | "REJECTED",
    overtimeNote?: string,
  ) {
    setSavingOtId(recordId);
    try {
      await attendance.update(recordId, {
        overtimeStatus: decision,
        overtimeNote,
      });
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update overtime decision",
      );
    } finally {
      setSavingOtId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    setFormError("");
    try {
      await attendance.update(editing.id, {
        clockIn: localInputToIso(editForm.clockIn),
        clockOut: localInputToIso(editForm.clockOut),
        status: editForm.status,
        notes: editForm.notes || null,
        overtimeNote: editForm.overtimeNote || undefined,
      });
      setEditing(null);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSaving(false);
    }
  }

  async function createManualEntry() {
    setSaving(true);
    setFormError("");
    try {
      const payload: AttendanceManualCreatePayload = {
        employeeId: manualForm.employeeId,
        date: manualForm.date,
        clockIn: localInputToIso(manualForm.clockIn) ?? "",
        clockOut: localInputToIso(manualForm.clockOut) ?? "",
        status: manualForm.status,
        notes: manualForm.notes || null,
      };
      await attendance.createManual(payload);
      setShowManual(false);
      setManualForm(createInitialManualForm());
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create manual entry");
    } finally {
      setSaving(false);
    }
  }

  const focusedRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows
      .filter((row) => row.overtime > 0 || row.editedByHr || row.isWeekend)
      .filter((row) => {
        const matchSearch =
          query.length === 0 ||
          row.employeeName.toLowerCase().includes(query) ||
          row.displayDate.toLowerCase().includes(query) ||
          String(row.notes ?? "").toLowerCase().includes(query);
        const matchFilter =
          filter === "ALL"
            ? true
            : filter === "PENDING"
              ? row.overtime > 0 && (!row.overtimeStatus || row.overtimeStatus === "PENDING")
              : filter === "APPROVED"
                ? row.overtimeStatus === "APPROVED"
                : filter === "REJECTED"
                  ? row.overtimeStatus === "REJECTED"
                  : filter === "MANUAL"
                    ? Boolean(row.editedByHr)
                    : row.isWeekend;
        return matchSearch && matchFilter;
      })
      .sort((left, right) => {
        const leftTime = new Date(left.date).getTime();
        const rightTime = new Date(right.date).getTime();
        return rightTime - leftTime;
      });
  }, [filter, rows, search]);

  const pendingCount = useMemo(
    () =>
      rows.filter(
        (row) => row.overtime > 0 && (!row.overtimeStatus || row.overtimeStatus === "PENDING"),
      ).length,
    [rows],
  );
  const approvedCount = useMemo(
    () => rows.filter((row) => row.overtimeStatus === "APPROVED").length,
    [rows],
  );
  const manualCount = useMemo(
    () => rows.filter((row) => row.editedByHr).length,
    [rows],
  );
  const weekendCount = useMemo(
    () => rows.filter((row) => row.isWeekend).length,
    [rows],
  );

  return (
    <PageWrapper>
      <PageHeader
        title="Overtime & Adjustments"
        subtitle={`${focusedRows.length} records in view`}
        searchPlaceholder="Search employee, date, or note..."
        searchValue={search}
        onSearch={setSearch}
      >
        <select
          value={filter}
          onChange={(event) =>
            setFilter(
              event.target.value as
                | "ALL"
                | "PENDING"
                | "MANUAL"
                | "WEEKEND"
                | "APPROVED"
                | "REJECTED",
            )
          }
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:outline-none"
        >
          <option value="ALL">All Adjustments</option>
          <option value="PENDING">Pending Overtime</option>
          <option value="APPROVED">Approved Overtime</option>
          <option value="REJECTED">Rejected Overtime</option>
          <option value="MANUAL">Manual Entries</option>
          <option value="WEEKEND">Weekend Work</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setManualForm(createInitialManualForm());
            setFormError("");
            setShowManual(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-3 py-2 text-sm font-medium text-white hover:bg-teal-600"
        >
          <Plus size={14} /> Add Manual Entry
        </button>
      </PageHeader>

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          gradient
          title="Pending OT"
          value={pendingCount}
          subtitle="Awaiting HR review"
          icon={<Clock size={18} />}
        />
        <StatCard
          title="Approved OT"
          value={approvedCount}
          subtitle="Ready for payroll"
          iconBg="bg-emerald-50"
          icon={<Clock size={18} className="text-emerald-600" />}
        />
        <StatCard
          title="Manual Entries"
          value={manualCount}
          subtitle="HR-authored records"
          iconBg="bg-amber-50"
          icon={<Pencil size={18} className="text-amber-600" />}
        />
        <StatCard
          title="Weekend Work"
          value={weekendCount}
          subtitle="Saturday / Sunday records"
          iconBg="bg-blue-50"
          icon={<Clock size={18} className="text-blue-600" />}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-245">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {[
                  "Employee",
                  "Date",
                  "Type",
                  "Clock In",
                  "Clock Out",
                  "Worked",
                  "Status",
                  "Overtime",
                  "Decision",
                  "Actions",
                ].map((label) => (
                  <th
                    key={label}
                    className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-5 py-8 text-center text-sm text-slate-500">
                    Loading overtime adjustments...
                  </td>
                </tr>
              ) : focusedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-8 text-center text-sm text-slate-500">
                    No overtime or adjustment records found.
                  </td>
                </tr>
              ) : (
                focusedRows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <Avatar initials={row.avatarText} name={row.employeeName} />
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-600">{row.displayDate}</td>
                    <td className="px-5 py-3.5 text-sm">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${row.editedByHr ? "border border-amber-200 bg-amber-50 text-amber-700" : row.isWeekend ? "border border-blue-200 bg-blue-50 text-blue-700" : "border border-slate-200 bg-slate-50 text-slate-600"}`}
                      >
                        {row.editedByHr ? "Manual" : row.isWeekend ? "Weekend" : "System"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-slate-700">
                      {row.clockIn ? formatTimeFull(row.clockIn) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-slate-700">
                      {row.clockOut ? formatTimeFull(row.clockOut) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-slate-700">
                      {(() => {
                        if (row.clockIn && row.clockOut) {
                          const ms =
                            new Date(row.clockOut).getTime() -
                            new Date(row.clockIn).getTime();
                          if (!Number.isNaN(ms) && ms >= 0)
                            return formatDurationHMS(ms / 3600000);
                        }
                        if (row.hours != null && Number.isFinite(row.hours))
                          return formatDurationHMS(row.hours);
                        return "—";
                      })()}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={attendanceStatusLabel(row.status)} />
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-700">
                      {row.overtime > 0 ? `${row.overtime}h` : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-sm">
                      {row.overtime > 0 ? (
                        <span
                          className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium ${row.overtimeStatus === "APPROVED" ? "bg-emerald-50 text-emerald-700" : row.overtimeStatus === "REJECTED" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}
                        >
                          {row.overtimeStatus === "APPROVED"
                            ? "Approved"
                            : row.overtimeStatus === "REJECTED"
                              ? "Rejected"
                              : "Pending"}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {row.overtime > 0 &&
                          (!row.overtimeStatus || row.overtimeStatus === "PENDING") && (
                            <>
                              <button
                                type="button"
                                onClick={() => void decideOvertime(row.id, "REJECTED")}
                                disabled={savingOtId === row.id}
                                className="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => void decideOvertime(row.id, "APPROVED")}
                                disabled={savingOtId === row.id}
                                className="rounded px-2 py-1 text-[11px] font-medium text-white hover:brightness-105 disabled:opacity-50"
                                style={APPROVE_BUTTON_GRADIENT_STYLE}
                              >
                                {savingOtId === row.id ? "..." : "Approve"}
                              </button>
                            </>
                          )}
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="rounded p-1.5 text-slate-500 hover:text-teal-600"
                        >
                          <Pencil size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={showManual}
        onClose={() => setShowManual(false)}
        title="Add Manual Attendance Entry"
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Employee</label>
              <select
                value={manualForm.employeeId}
                onChange={(event) =>
                  setManualForm((current) => ({
                    ...current,
                    employeeId: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                <option value="">Select employee</option>
                {employeesList.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Work Date</label>
              <input
                type="date"
                value={manualForm.date}
                onChange={(event) =>
                  setManualForm((current) => ({
                    ...current,
                    date: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Clock In</label>
              <input
                type="datetime-local"
                value={manualForm.clockIn}
                onChange={(event) =>
                  setManualForm((current) => ({
                    ...current,
                    clockIn: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Clock Out</label>
              <input
                type="datetime-local"
                value={manualForm.clockOut}
                onChange={(event) =>
                  setManualForm((current) => ({
                    ...current,
                    clockOut: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">Status</label>
            <select
              value={manualForm.status}
              onChange={(event) =>
                setManualForm((current) => ({
                  ...current,
                  status: event.target.value as AttendanceRecordSummary["status"],
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              <option value="PRESENT">PRESENT</option>
              <option value="LATE">LATE</option>
              <option value="HALF_DAY">HALF_DAY</option>
              <option value="ABSENT">ABSENT</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">Reason / Note</label>
            <textarea
              rows={3}
              value={manualForm.notes}
              onChange={(event) =>
                setManualForm((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder="Weekend work, holiday assignment, emergency support, etc."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void createManualEntry()}
              disabled={saving}
              className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Create Entry"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit adjustment - ${editing.employeeName}` : "Edit adjustment"}
      >
        {editing && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Clock In</label>
                <input
                  type="datetime-local"
                  value={editForm.clockIn}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      clockIn: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Clock Out</label>
                <input
                  type="datetime-local"
                  value={editForm.clockOut}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      clockOut: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Status</label>
              <select
                value={editForm.status}
                onChange={(event) =>
                  setEditForm((current) => ({
                    ...current,
                    status: event.target.value as AttendanceRecordSummary["status"],
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                <option value="PRESENT">PRESENT</option>
                <option value="LATE">LATE</option>
                <option value="HALF_DAY">HALF_DAY</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Adjustment Note</label>
              <textarea
                rows={2}
                value={editForm.notes}
                onChange={(event) =>
                  setEditForm((current) => ({
                    ...current,
                    notes: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            {editing.overtime > 0 && (
              <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Overtime - {editing.overtime}h
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${editing.overtimeStatus === "APPROVED" ? "bg-emerald-50 text-emerald-700" : editing.overtimeStatus === "REJECTED" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}
                  >
                    {editing.overtimeStatus === "APPROVED"
                      ? "Approved"
                      : editing.overtimeStatus === "REJECTED"
                        ? "Rejected"
                        : "Pending"}
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Overtime Note</label>
                  <input
                    type="text"
                    value={editForm.overtimeNote}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        overtimeNote: event.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                </div>
                {(!editing.overtimeStatus || editing.overtimeStatus === "PENDING") && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void decideOvertime(
                          editing.id,
                          "REJECTED",
                          editForm.overtimeNote || undefined,
                        )
                      }
                      disabled={savingOtId === editing.id}
                      className="flex-1 rounded-lg border border-red-200 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void decideOvertime(
                          editing.id,
                          "APPROVED",
                          editForm.overtimeNote || undefined,
                        )
                      }
                      disabled={savingOtId === editing.id}
                      className="flex-1 rounded-lg py-1.5 text-sm font-medium text-white hover:brightness-105 disabled:opacity-50"
                      style={APPROVE_BUTTON_GRADIENT_STYLE}
                    >
                      Approve
                    </button>
                  </div>
                )}
              </div>
            )}
            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveEdit()}
                disabled={saving}
                className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </PageWrapper>
  );
}