import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Star, Building2, Timer } from "lucide-react";

import {
  shifts as shiftApi,
  type BreakPolicy,
  type ShiftPolicyRecord,
  type ShiftPolicyPayload,
} from "../lib/api";
import { PageHeader, PageWrapper, Modal } from "../components/ui";
import { useAuth } from "../context/useAuth";

const COMMON_TIMEZONES = [
  "Asia/Karachi",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

type FormState = {
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: string;
  halfDayThresholdMinutes: string;
  timezone: string;
  isDefault: boolean;
  breakPolicy: BreakPolicy;
  breakMinutes: string;
  breakStartTime: string;
  breakEndTime: string;
};

const emptyForm: FormState = {
  name: "",
  startTime: "09:00",
  endTime: "17:00",
  graceMinutes: "10",
  halfDayThresholdMinutes: "240",
  timezone: "Asia/Karachi",
  isDefault: false,
  breakPolicy: "NONE",
  breakMinutes: "0",
  breakStartTime: "",
  breakEndTime: "",
};

function toPayload(form: FormState): ShiftPolicyPayload {
  const hasWindow = form.breakPolicy === "FIXED_WINDOW";
  const hasMinutes = form.breakPolicy !== "NONE";
  return {
    name: form.name.trim(),
    startTime: form.startTime,
    endTime: form.endTime,
    graceMinutes: Number(form.graceMinutes),
    halfDayThresholdMinutes: Number(form.halfDayThresholdMinutes),
    timezone: form.timezone,
    isDefault: form.isDefault,
    breakPolicy: form.breakPolicy,
    breakMinutes: hasMinutes ? Number(form.breakMinutes) : 0,
    breakStartTime: hasWindow && form.breakStartTime ? form.breakStartTime : null,
    breakEndTime: hasWindow && form.breakEndTime ? form.breakEndTime : null,
  };
}

function fmt12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${period}`;
}

function fromRecord(record: ShiftPolicyRecord): FormState {
  return {
    name: record.name,
    startTime: record.startTime,
    endTime: record.endTime,
    graceMinutes: String(record.graceMinutes),
    halfDayThresholdMinutes: String(record.halfDayThresholdMinutes),
    timezone: record.timezone,
    isDefault: record.isDefault,
    breakPolicy: record.breakPolicy,
    breakMinutes: String(record.breakMinutes),
    breakStartTime: record.breakStartTime ?? "",
    breakEndTime: record.breakEndTime ?? "",
  };
}

export default function Shifts() {
  const { user } = useAuth();
  const [policies, setPolicies] = useState<ShiftPolicyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ShiftPolicyRecord | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ShiftPolicyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPolicies = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const data = await shiftApi.list();
      setPolicies(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shifts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPolicies();
  }, [fetchPolicies]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setShowModal(true);
  }

  function openEdit(policy: ShiftPolicyRecord) {
    setEditing(policy);
    setForm(fromRecord(policy));
    setShowModal(true);
  }

  async function handleSave() {
    setError("");
    setSuccess("");
    if (!form.name.trim()) {
      setError("Name is required.");
      return;
    }

    try {
      setSaving(true);
      if (editing) {
        await shiftApi.update(editing.id, toPayload(form));
        setSuccess("Shift updated.");
      } else {
        await shiftApi.create(toPayload(form));
        setSuccess("Shift created.");
      }
      setShowModal(false);
      await fetchPolicies();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save shift");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setError("");
      await shiftApi.remove(deleteTarget.id);
      setSuccess("Shift deleted.");
      setDeleteTarget(null);
      await fetchPolicies();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete shift");
    } finally {
      setDeleting(false);
    }
  }

  const sortedPolicies = useMemo(
    () =>
      [...policies].sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) ||
          a.name.localeCompare(b.name),
      ),
    [policies],
  );

  return (
    <PageWrapper>
      <PageHeader
        title="Shift Policies"
        subtitle="Define start time, grace, half-day rules and timezone for your organization"
      >
        <button
          onClick={openCreate}
          disabled={!user?.orgId}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add Shift
        </button>
      </PageHeader>

      <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-700 flex items-center gap-2">
        <Building2 size={15} />
        <span>
          Active organization:{" "}
          <strong>{user?.org?.name ?? "Select an organization"}</strong>
        </span>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 bg-green-50 border border-green-200 text-green-600 text-sm px-4 py-3 rounded-lg">
          {success}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="text-center py-12 text-slate-400">
            Loading shifts...
          </div>
        ) : sortedPolicies.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <Timer size={28} className="mx-auto mb-2 opacity-40" />
            No shifts yet. Create one to start.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-175">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {[
                    "Name",
                    "Start",
                    "End",
                    "Grace",
                    "Half-day",
                    "Break",
                    "Timezone",
                    "Default",
                    "",
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedPolicies.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {p.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 font-mono text-sm">
                      {fmt12h(p.startTime)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 font-mono text-sm">
                      {fmt12h(p.endTime)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {p.graceMinutes} min
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {p.halfDayThresholdMinutes} min
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {p.breakPolicy === "NONE" || !p.breakPolicy
                        ? <span className="text-slate-300">—</span>
                        : p.breakPolicy === "FIXED_WINDOW" && p.breakStartTime && p.breakEndTime
                          ? <span>{p.breakStartTime}–{p.breakEndTime}</span>
                          : p.breakPolicy === "FLEXIBLE"
                            ? <span>Flexible ({p.breakMinutes} min)</span>
                            : <span>{p.breakMinutes} min</span>}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {p.timezone}
                    </td>
                    <td className="px-5 py-3.5">
                      {p.isDefault ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 text-xs font-medium">
                          <Star size={12} fill="currentColor" /> Default
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(p)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 rounded"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(p)}
                          disabled={p.isDefault}
                          className="p-1.5 text-slate-500 hover:text-red-600 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                          title={
                            p.isDefault
                              ? "Make another shift the default first"
                              : "Delete"
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? "Edit Shift" : "Add Shift"}
        locked={saving}
      >
        <div className="space-y-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Morning Shift"
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Start time
              </label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) =>
                  setForm((p) => ({ ...p, startTime: e.target.value }))
                }
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                End time
              </label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) =>
                  setForm((p) => ({ ...p, endTime: e.target.value }))
                }
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Grace (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={form.graceMinutes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, graceMinutes: e.target.value }))
                }
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Late if clock-in after start + grace.
              </p>
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Half-day threshold (minutes)
              </label>
              <input
                type="number"
                min={30}
                max={720}
                value={form.halfDayThresholdMinutes}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    halfDayThresholdMinutes: e.target.value,
                  }))
                }
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                If worked &lt; this, status = HALF_DAY.
              </p>
            </div>
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">
              Timezone
            </label>
            <select
              value={form.timezone}
              onChange={(e) =>
                setForm((p) => ({ ...p, timezone: e.target.value }))
              }
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          {/* ── Break policy ───────────────────────────────────────── */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Break policy</p>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">Mode</label>
              <select
                value={form.breakPolicy}
                onChange={(e) =>
                  setForm((p) => ({ ...p, breakPolicy: e.target.value as BreakPolicy }))
                }
                className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              >
                <option value="NONE">None (no break deduction)</option>
                <option value="FIXED_MINUTES">Fixed minutes (always deduct)</option>
                <option value="FIXED_WINDOW">Fixed window (deduct overlap)</option>
                <option value="FLEXIBLE">Flexible (future phase)</option>
              </select>
            </div>
            {form.breakPolicy !== "NONE" && (
              <div>
                <label className="text-slate-500 text-xs mb-1 block">
                  Break duration (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={form.breakMinutes}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, breakMinutes: e.target.value }))
                  }
                  className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {form.breakPolicy === "FIXED_WINDOW"
                    ? "Maximum cap — actual deduction is the overlap with the window below."
                    : "Always deducted from gross hours to compute net hours."}
                </p>
              </div>
            )}
            {form.breakPolicy === "FIXED_WINDOW" && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-slate-500 text-xs mb-1 block">
                    Break start
                  </label>
                  <input
                    type="time"
                    value={form.breakStartTime}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, breakStartTime: e.target.value }))
                    }
                    className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
                <div>
                  <label className="text-slate-500 text-xs mb-1 block">
                    Break end
                  </label>
                  <input
                    type="time"
                    value={form.breakEndTime}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, breakEndTime: e.target.value }))
                    }
                    className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) =>
                setForm((p) => ({ ...p, isDefault: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 text-teal-500 accent-teal-500 cursor-pointer"
            />
            <span className="text-sm text-slate-700">
              Set as the default shift for this org
            </span>
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={() => setShowModal(false)}
              disabled={saving}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
            >
              {saving ? "Saving..." : editing ? "Save changes" : "Create shift"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Shift"
        locked={deleting}
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <strong>This cannot be undone.</strong> Employees assigned to this
            shift will revert to the org default.
          </div>
          <p className="text-sm text-slate-700">
            You are about to delete:{" "}
            <span className="font-semibold text-slate-900">
              {deleteTarget?.name}
            </span>
          </p>
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={() => void confirmDelete()}
              disabled={deleting}
              className="px-5 py-2 bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg inline-flex items-center gap-2"
            >
              <Trash2 size={14} />
              {deleting ? "Deleting..." : "Delete Shift"}
            </button>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
