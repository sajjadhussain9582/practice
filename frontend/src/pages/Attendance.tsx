import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Pencil, ExternalLink } from "lucide-react";
import type { AttendanceRecord } from "../types";
import {
  StatCard,
  Badge,
  Avatar,
  PageHeader,
  PageWrapper,
  Modal,
} from "../components/ui";
import {
  attendance,
  employees,
  type AttendanceRecordSummary,
} from "../lib/api";
import {
  attendanceDisplayDate,
  attendanceRecordDayKey,
  attendanceStatusLabel,
  formatDurationHMS,
  formatShortDate,
  formatTimeFull,
  formatYmd,
} from "../lib/employeeAdapters";
import { useNavigate } from "react-router-dom";

type EmployeeSummary = {
  id: string;
  name: string;
  avatar?: string | null;
};

type AttendanceRow = AttendanceRecord & {
  rawClockIn: string | null;
  rawClockOut: string | null;
  recordId: string | null;
  editedByHr: boolean;
  overtimeStatus: AttendanceRecordSummary["overtimeStatus"];
  overtimeNote: string | null;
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

function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

type EditForm = {
  clockIn: string;
  clockOut: string;
  status: AttendanceRecordSummary["status"];
  notes: string;
  overtimeNote: string;
};

export default function Attendance() {
  const [records, setRecords] = useState<AttendanceRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All Statuses" | AttendanceRow["status"]
  >("All Statuses");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AttendanceRow | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    clockIn: "",
    clockOut: "",
    status: "PRESENT",
    notes: "",
    overtimeNote: "",
  });
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingOt, setSavingOt] = useState(false);
  const [editError, setEditError] = useState("");
  const navigate = useNavigate();

  const loadAttendance = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError(null);

    try {
      const today = formatYmd(new Date());
      const [employeeResponse, attendanceResponse] = await Promise.all([
        employees.list({ status: "ACTIVE" }),
        attendance.list(),
      ]);

      const todaysAttendance = attendanceResponse.filter(
        (record) => attendanceRecordDayKey(record) === today,
      );

      const employeeRows: EmployeeSummary[] = employeeResponse.map(
        (employee) => ({
          id: employee.id,
          name: employee.name,
          avatar: employee.avatar,
        }),
      );

      const recordMap = new Map<string, AttendanceRecordSummary>(
        todaysAttendance.map((record): [string, AttendanceRecordSummary] => [
          record.employeeId,
          record,
        ]),
      );

      const mergedRows: AttendanceRow[] = employeeRows
        .map((employee) => {
          const record = recordMap.get(employee.id);

          if (!record) {
            return {
              id: `missing-${employee.id}`,
              recordId: null,
              employeeId: employee.id,
              employeeName: employee.name,
              avatar: avatarInitials(employee.name, employee.avatar),
              date: formatShortDate(new Date()),
              clockIn: null,
              clockOut: null,
              rawClockIn: null,
              rawClockOut: null,
              hours: null,
              status: "Absent" as const,
              overtime: 0,
              editedByHr: false,
              overtimeStatus: null,
              overtimeNote: null,
            };
          }

          return {
            id: record.id,
            recordId: record.id,
            employeeId: record.employeeId,
            employeeName: record.employee?.name ?? employee.name,
            avatar: avatarInitials(
              record.employee?.name ?? employee.name,
              record.employee?.avatar ?? employee.avatar,
            ),
            date: attendanceDisplayDate(record),
            clockIn: record.clockIn,
            clockOut: record.clockOut,
            rawClockIn: record.clockIn,
            rawClockOut: record.clockOut,
            hours: record.hours,
            status: attendanceStatusLabel(record.status),
            overtime: Number(record.overtime ?? 0),
            editedByHr: Boolean(record.editedByHr),
            overtimeStatus: record.overtimeStatus ?? null,
            overtimeNote: record.overtimeNote ?? null,
          };
        })
        .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

      setRecords(mergedRows);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load attendance records.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAttendance();
    const intervalId = window.setInterval(() => {
      void loadAttendance(false);
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [loadAttendance]);

  function openEdit(row: AttendanceRow) {
    if (!row.recordId) return;
    const apiStatus = ((): AttendanceRecordSummary["status"] => {
      switch (row.status) {
        case "Present":
          return "PRESENT";
        case "Late":
          return "LATE";
        case "Half Day":
          return "HALF_DAY";
        case "Absent":
          return "ABSENT";
        default:
          return "PRESENT";
      }
    })();
    setEditing(row);
    setEditForm({
      clockIn: isoToLocalInput(row.rawClockIn),
      clockOut: isoToLocalInput(row.rawClockOut),
      status: apiStatus,
      notes: "",
      overtimeNote: row.overtimeNote ?? "",
    });
    setEditError("");
  }

  async function decideOvertime(decision: "APPROVED" | "REJECTED") {
    if (!editing?.recordId) return;
    setEditError("");
    setSavingOt(true);
    try {
      await attendance.update(editing.recordId, {
        overtimeStatus: decision,
        overtimeNote: editForm.overtimeNote || undefined,
      });
      setEditing(null);
      await loadAttendance(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to save overtime decision",
      );
    } finally {
      setSavingOt(false);
    }
  }

  async function saveEdit() {
    if (!editing?.recordId) return;
    setEditError("");
    setSaving(true);
    try {
      await attendance.update(editing.recordId, {
        clockIn: localInputToIso(editForm.clockIn),
        clockOut: editForm.clockOut ? localInputToIso(editForm.clockOut) : null,
        status: editForm.status,
        notes: editForm.notes || null,
      });
      setEditing(null);
      await loadAttendance(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to save changes",
      );
    } finally {
      setSaving(false);
    }
  }

  const present = useMemo(
    () =>
      records.filter((record) =>
        ["Present", "Late", "Half Day"].includes(record.status),
      ).length,
    [records],
  );
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchSearch =
        query.length === 0 ||
        record.employeeName.toLowerCase().includes(query) ||
        record.date.toLowerCase().includes(query);
      const matchStatus =
        statusFilter === "All Statuses" || record.status === statusFilter;
      const dayKey =
        attendanceRecordDayKey({ clockIn: record.rawClockIn, clockOut: record.rawClockOut }) ||
        formatYmd(new Date());
      const matchDate =
        (!fromDate || dayKey >= fromDate) && (!toDate || dayKey <= toDate);
      return matchSearch && matchStatus && matchDate;
    });
  }, [records, search, statusFilter, fromDate, toDate]);
  const absent = useMemo(
    () => records.filter((record) => record.status === "Absent").length,
    [records],
  );
  const avgHours = useMemo(() => {
    const trackedRecords = records.filter(
      (record) => typeof record.hours === "number",
    );
    if (trackedRecords.length === 0) return "0.0";
    const total = trackedRecords.reduce(
      (sum, record) => sum + (record.hours ?? 0),
      0,
    );
    return (total / trackedRecords.length).toFixed(1);
  }, [records]);
  const overtime = useMemo(
    () => records.filter((record) => record.overtime > 0).length,
    [records],
  );
  const attendanceRate =
    records.length === 0 ? 0 : Math.round((present / records.length) * 100);

  return (
    <PageWrapper>
      <PageHeader
        title="Attendance & Time Tracking"
        subtitle={`${filteredRecords.length} records in view`}
        searchPlaceholder="Search employee or date..."
        searchValue={search}
        onSearch={setSearch}
      >
        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(
              event.target.value as "All Statuses" | AttendanceRow["status"],
            )
          }
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        >
          {["All Statuses", "Present", "Late", "Half Day", "Absent"].map(
            (value) => (
              <option key={value}>{value}</option>
            ),
          )}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        />
        <span className="text-xs text-slate-400 self-center">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        />
        <button
          type="button"
          onClick={() => { setFromDate(""); setToDate(""); }}
          className="text-xs text-slate-500 hover:text-slate-700 font-medium px-3 py-2"
        >
          Clear
        </button>
      </PageHeader>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard
          gradient
          title="Present Today"
          value={present}
          subtitle={`${attendanceRate}% rate`}
          icon={<Clock size={18} />}
        />
        <StatCard
          title="Absent Today"
          value={absent}
          subtitle="Needs follow-up"
          subtitleColor="text-red-600"
          iconBg="bg-red-50"
          icon={<Clock size={18} className="text-red-600" />}
        />
        <StatCard
          title="Avg Hours"
          value={`${avgHours}h`}
          subtitle="Across completed shifts"
          subtitleColor="text-slate-400"
          iconBg="bg-blue-50"
          icon={<Clock size={18} className="text-blue-600" />}
        />
        <StatCard
          title="Overtime Cases"
          value={overtime}
          subtitle="Logged today"
          subtitleColor="text-amber-600"
          iconBg="bg-amber-50"
          icon={<Clock size={18} className="text-amber-600" />}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm section-enter">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {[
                  "Employee",
                  "Date",
                  "Clock In",
                  "Clock Out",
                  "Worked",
                  "Status",
                  "Overtime",
                  "Record",
                  "",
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
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    Loading attendance records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No active employees found for this organization.
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-sm text-slate-500 text-center"
                  >
                    No attendance records match your current search/filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr
                    key={record.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                    style={{ transition: "background 0.15s" }}
                  >
                    <td className="px-5 py-3.5">
                      <Avatar
                        initials={record.avatar}
                        name={record.employeeName}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {record.date}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {record.clockIn ? formatTimeFull(record.clockIn) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {record.clockOut ? formatTimeFull(record.clockOut) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {(() => {
                        if (record.rawClockIn && record.rawClockOut) {
                          const ms =
                            new Date(record.rawClockOut).getTime() -
                            new Date(record.rawClockIn).getTime();
                          if (!Number.isNaN(ms) && ms >= 0)
                            return formatDurationHMS(ms / 3600000);
                        }
                        if (record.hours != null && Number.isFinite(record.hours))
                          return formatDurationHMS(record.hours);
                        return "—";
                      })()}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Badge status={record.status} />
                        {record.editedByHr && (
                          <span
                            className="text-[10px] uppercase tracking-wider text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded"
                            title="Manually edited by HR; sync will not overwrite."
                          >
                            edited
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-sm">
                      {record.overtime > 0 ? (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                            record.overtimeStatus === "APPROVED"
                              ? "bg-emerald-50 text-emerald-700"
                              : record.overtimeStatus === "REJECTED"
                                ? "bg-red-50 text-red-600"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {record.overtime}h&nbsp;·&nbsp;
                          {record.overtimeStatus === "APPROVED"
                            ? "Approved"
                            : record.overtimeStatus === "REJECTED"
                              ? "Rejected"
                              : "Pending"}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <button
                        onClick={() =>
                          navigate(`/employees/${record.employeeId}/history`)
                        }
                        className="p-1.5 text-slate-500 hover:text-teal-600 rounded flex items-center justify-center"
                        title="View employee record"
                      >
                        <ExternalLink size={14} />
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {record.recordId ? (
                        <button
                          onClick={() => openEdit(record)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 rounded"
                          title="Edit attendance record"
                        >
                          <Pencil size={14} />
                        </button>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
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
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={
          editing
            ? `Edit attendance — ${editing.employeeName}`
            : "Edit attendance"
        }
      >
        {editing && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              Saving will mark this record as manually edited. Future device
              syncs won't overwrite it.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-slate-500 text-xs mb-1 block">
                  Clock In
                </label>
                <input
                  type="datetime-local"
                  value={editForm.clockIn}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, clockIn: e.target.value }))
                  }
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">
                  Clock Out
                </label>
                <input
                  type="datetime-local"
                  value={editForm.clockOut}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, clockOut: e.target.value }))
                  }
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                />
              </div>
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Status
              </label>
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm((p) => ({
                    ...p,
                    status: e.target.value as AttendanceRecordSummary["status"],
                  }))
                }
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              >
                <option value="PRESENT">PRESENT</option>
                <option value="LATE">LATE</option>
                <option value="HALF_DAY">HALF_DAY</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">Notes</label>
              <textarea
                value={editForm.notes}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, notes: e.target.value }))
                }
                rows={2}
                placeholder="Reason for adjustment, if any."
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>

            {editing.overtime > 0 && (
              <div className="border border-slate-200 rounded-lg p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Overtime — {editing.overtime}h
                  </span>
                  {editing.overtimeStatus && (
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                        editing.overtimeStatus === "APPROVED"
                          ? "bg-emerald-50 text-emerald-700"
                          : editing.overtimeStatus === "REJECTED"
                            ? "bg-red-50 text-red-600"
                            : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {editing.overtimeStatus === "APPROVED"
                        ? "Approved"
                        : editing.overtimeStatus === "REJECTED"
                          ? "Rejected"
                          : "Pending review"}
                    </span>
                  )}
                </div>
                <div>
                  <label className="text-slate-500 text-xs mb-1 block">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    value={editForm.overtimeNote}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        overtimeNote: e.target.value,
                      }))
                    }
                    placeholder="Reason for approval or rejection"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
                {editing.overtimeStatus !== "APPROVED" &&
                  editing.overtimeStatus !== "REJECTED" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => void decideOvertime("REJECTED")}
                        disabled={savingOt}
                        className="flex-1 py-1.5 text-sm font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => void decideOvertime("APPROVED")}
                        disabled={savingOt}
                        className="flex-1 py-1.5 text-sm font-medium rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50"
                      >
                        {savingOt ? "Saving…" : "Approve"}
                      </button>
                    </div>
                  )}
              </div>
            )}

            {editError && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-3 py-2 rounded-lg">
                {editError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={saving}
                className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
              >
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </PageWrapper>
  );
}
