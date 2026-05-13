import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  CalendarDays,
  Pencil,
  Plus,
  Star,
  Timer,
  Trash2,
} from "lucide-react";
import {
  departments as departmentsApi,
  jobRoles as jobRolesApi,
  shifts as shiftApi,
  leavePolicies as leavePoliciesApi,
  type BreakPolicy,
  type ShiftPolicyRecord,
  type ShiftPolicyPayload,
  type OrgLeavePolicyRecord,
  type LeavePolicyPayload,
} from "../lib/api";
import { PageHeader, PageWrapper, Modal } from "../components/ui";
import { useAuth } from "../context/useAuth";
import { useToast } from "../components/Toast";

// ─── Shared helpers ────────────────────────────────────────────────────────────

function fmt12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${period}`;
}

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

// ─── Generic Departments / Job Roles tab ──────────────────────────────────────

type NamedItem = { id: string; name: string; _count?: { employees: number } };

interface NamedApi {
  list: () => Promise<NamedItem[]>;
  create: (name: string) => Promise<NamedItem>;
  update: (id: string, name: string) => Promise<NamedItem>;
  remove: (id: string) => Promise<{ message: string }>;
}

function NamedItemsTab({
  singular,
  placeholder,
  api,
}: {
  singular: string;
  placeholder: string;
  api: NamedApi;
}) {
  const toast = useToast();
  const [items, setItems] = useState<NamedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<NamedItem | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NamedItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setItems(await api.list());
    } catch (err) {
      toast(
        err instanceof Error ? err.message : `Failed to load ${singular}s`,
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [api, singular, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  function openAdd() {
    setEditing(null);
    setNameInput("");
    setShowModal(true);
  }

  function openEdit(item: NamedItem) {
    setEditing(item);
    setNameInput(item.name);
    setShowModal(true);
  }

  async function handleSave() {
    const name = nameInput.trim();
    if (!name) {
      toast("Name is required.", "error");
      return;
    }
    try {
      setSaving(true);
      if (editing) {
        await api.update(editing.id, name);
        toast(`${singular} updated.`, "success");
      } else {
        await api.create(name);
        toast(`${singular} created.`, "success");
      }
      setShowModal(false);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : `Failed to save ${singular}`,
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await api.remove(deleteTarget.id);
      toast(`${singular} deleted.`, "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : `Failed to delete ${singular}`,
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  const sorted = useMemo(
    () => [...items].sort((a, b) => a.name.localeCompare(b.name)),
    [items],
  );

  return (
    <>
      <div className="flex justify-end mb-4">
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add {singular}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-slate-400">Loading...</div>
        ) : sorted.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            No {singular.toLowerCase()}s yet. Add one to get started.
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {["Name", "Employees", ""].map((h) => (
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
              {sorted.map((item) => {
                const count = item._count?.employees ?? 0;
                return (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {item.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {count}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-500 hover:text-teal-600 rounded"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(item)}
                          disabled={count > 0}
                          className="p-1.5 text-slate-500 hover:text-red-600 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                          title={
                            count > 0
                              ? "Reassign employees before deleting"
                              : "Delete"
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? `Edit ${singular}` : `Add ${singular}`}
        locked={saving}
      >
        <div className="space-y-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Name</label>
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSave();
              }}
              placeholder={placeholder}
              autoFocus
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setShowModal(false)}
              disabled={saving}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={() => void handleSave()}
              disabled={saving}
              className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
            >
              {saving ? "Saving..." : editing ? "Save changes" : `Create ${singular}`}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${singular}`}
        locked={deleting}
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <strong>This cannot be undone.</strong>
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
              {deleting ? "Deleting..." : `Delete ${singular}`}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

// ─── Leave Types tab ──────────────────────────────────────────────────────────

type LeaveForm = {
  name: string;
  totalDays: string;
  isCasualFallback: boolean;
};

const emptyLeaveForm: LeaveForm = { name: "", totalDays: "0", isCasualFallback: false };

function LeaveTypesTab() {
  const toast = useToast();
  const [policies, setPolicies] = useState<OrgLeavePolicyRecord[]>([]);
  const [totalAnnualDays, setTotalAnnualDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<OrgLeavePolicyRecord | null>(null);
  const [form, setForm] = useState<LeaveForm>(emptyLeaveForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OrgLeavePolicyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await leavePoliciesApi.list();
      setPolicies(res.policies);
      setTotalAnnualDays(res.totalAnnualDays);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load leave types", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);

  function openAdd() {
    setEditing(null);
    setForm(emptyLeaveForm);
    setShowModal(true);
  }

  function openEdit(p: OrgLeavePolicyRecord) {
    setEditing(p);
    setForm({ name: p.name, totalDays: String(p.totalDays), isCasualFallback: p.isCasualFallback });
    setShowModal(true);
  }

  async function handleSave() {
    if (!form.name.trim()) { toast("Name is required.", "error"); return; }
    const totalDays = parseInt(form.totalDays, 10);
    if (Number.isNaN(totalDays) || totalDays < 0) { toast("Days must be 0 or more.", "error"); return; }

    const payload: LeavePolicyPayload = {
      name: form.name.trim(),
      totalDays,
      isCasualFallback: form.isCasualFallback,
    };

    try {
      setSaving(true);
      if (editing) {
        await leavePoliciesApi.update(editing.id, payload);
        toast("Leave type updated.", "success");
      } else {
        await leavePoliciesApi.create(payload);
        toast("Leave type created.", "success");
      }
      setShowModal(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save leave type", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await leavePoliciesApi.remove(deleteTarget.id);
      toast("Leave type deleted.", "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete leave type", "error");
    } finally {
      setDeleting(false);
    }
  }

  const sorted = useMemo(
    () => [...policies].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [policies],
  );

  const field = "w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400";

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="rounded-lg border border-teal-100 bg-teal-50 px-4 py-2 text-sm text-teal-700">
          Total annual leave across all types:{" "}
          <span className="font-bold">{totalAnnualDays} day(s)</span>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add Leave Type
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-slate-400">Loading...</div>
        ) : sorted.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <CalendarDays size={28} className="mx-auto mb-2 opacity-40" />
            No leave types yet. Add one to get started.
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {["Leave Type", "Annual Days", "Role", ""].map((h) => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-medium text-slate-800">{p.name}</td>
                  <td className="px-5 py-3.5 text-slate-700 text-sm">{p.totalDays} days</td>
                  <td className="px-5 py-3.5">
                    {p.isCasualFallback ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                        Casual Fallback
                      </span>
                    ) : (
                      <span className="text-slate-300 text-sm">—</span>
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
                        className="p-1.5 text-slate-500 hover:text-red-600 rounded"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {sorted.length > 0 && (
        <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500">
          When an employee's primary leave bank runs out, remaining days are deducted from the{" "}
          <span className="font-semibold text-slate-700">Casual Fallback</span> type. If all banks are
          exhausted the leave is marked <span className="font-semibold text-red-600">Unpaid</span>.
        </div>
      )}

      {/* Add / Edit modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? "Edit Leave Type" : "Add Leave Type"}
        locked={saving}
      >
        <div className="space-y-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              onKeyDown={(e) => { if (e.key === "Enter") void handleSave(); }}
              placeholder="e.g. Sick Leave"
              autoFocus
              className={field}
            />
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Annual days</label>
            <input
              type="number"
              min={0}
              max={365}
              value={form.totalDays}
              onChange={(e) => setForm((p) => ({ ...p, totalDays: e.target.value }))}
              className={field}
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Employees receive this many days per year for this leave type.
            </p>
          </div>
          <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={form.isCasualFallback}
              onChange={(e) => setForm((p) => ({ ...p, isCasualFallback: e.target.checked }))}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-teal-500 cursor-pointer"
            />
            <div>
              <p className="text-sm font-medium text-slate-700">Casual Fallback</p>
              <p className="text-xs text-slate-400 mt-0.5">
                When another leave type's bank is exhausted, remaining days are deducted here.
                Only one type can be the fallback — enabling this will unset the current one.
              </p>
            </div>
          </label>
          <div className="flex justify-end gap-3 pt-1">
            <button
              onClick={() => setShowModal(false)}
              disabled={saving}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={() => void handleSave()}
              disabled={saving}
              className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
            >
              {saving ? "Saving..." : editing ? "Save changes" : "Create"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Leave Type"
        locked={deleting}
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            <strong>This cannot be undone.</strong> Any leave requests using this type will retain
            their reference but the type will no longer be available for new requests.
          </div>
          <p className="text-sm text-slate-700">
            You are about to delete:{" "}
            <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>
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
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

// ─── Shifts tab ────────────────────────────────────────────────────────────────

type ShiftForm = {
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

const emptyShiftForm: ShiftForm = {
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

function toShiftPayload(form: ShiftForm): ShiftPolicyPayload {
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
    breakStartTime:
      hasWindow && form.breakStartTime ? form.breakStartTime : null,
    breakEndTime: hasWindow && form.breakEndTime ? form.breakEndTime : null,
  };
}

function fromShiftRecord(r: ShiftPolicyRecord): ShiftForm {
  return {
    name: r.name,
    startTime: r.startTime,
    endTime: r.endTime,
    graceMinutes: String(r.graceMinutes),
    halfDayThresholdMinutes: String(r.halfDayThresholdMinutes),
    timezone: r.timezone,
    isDefault: r.isDefault,
    breakPolicy: r.breakPolicy,
    breakMinutes: String(r.breakMinutes),
    breakStartTime: r.breakStartTime ?? "",
    breakEndTime: r.breakEndTime ?? "",
  };
}

function ShiftsTab() {
  const toast = useToast();
  const { user } = useAuth();
  const [policies, setPolicies] = useState<ShiftPolicyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ShiftPolicyRecord | null>(null);
  const [form, setForm] = useState<ShiftForm>(emptyShiftForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ShiftPolicyRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setPolicies(await shiftApi.list());
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to load shifts",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyShiftForm);
    setShowModal(true);
  }

  function openEdit(p: ShiftPolicyRecord) {
    setEditing(p);
    setForm(fromShiftRecord(p));
    setShowModal(true);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      toast("Name is required.", "error");
      return;
    }
    try {
      setSaving(true);
      if (editing) {
        await shiftApi.update(editing.id, toShiftPayload(form));
        toast("Shift updated.", "success");
      } else {
        await shiftApi.create(toShiftPayload(form));
        toast("Shift created.", "success");
      }
      setShowModal(false);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to save shift",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await shiftApi.remove(deleteTarget.id);
      toast("Shift deleted.", "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to delete shift",
        "error",
      );
    } finally {
      setDeleting(false);
    }
  }

  const sorted = useMemo(
    () =>
      [...policies].sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) ||
          a.name.localeCompare(b.name),
      ),
    [policies],
  );

  const field =
    "w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400";
  const fieldWhite =
    "w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400";

  return (
    <>
      <div className="flex justify-end mb-4">
        <button
          onClick={openCreate}
          disabled={!user?.orgId}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add Shift
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-slate-400">
            Loading shifts...
          </div>
        ) : sorted.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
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
                {sorted.map((p) => (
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
                      {p.breakPolicy === "NONE" || !p.breakPolicy ? (
                        <span className="text-slate-300">—</span>
                      ) : p.breakPolicy === "FIXED_WINDOW" &&
                        p.breakStartTime &&
                        p.breakEndTime ? (
                        <span>
                          {p.breakStartTime}–{p.breakEndTime}
                        </span>
                      ) : p.breakPolicy === "FLEXIBLE" ? (
                        <span>Flexible ({p.breakMinutes} min)</span>
                      ) : (
                        <span>{p.breakMinutes} min</span>
                      )}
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
              className={field}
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
                className={field}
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
                className={field}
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
                className={field}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Late if clock-in after start + grace.
              </p>
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Half-day threshold
              </label>
              <div className="flex gap-2">
                <select
                  value={Math.floor(Number(form.halfDayThresholdMinutes) / 60)}
                  onChange={(e) => {
                    const h = Number(e.target.value);
                    const raw = Number(form.halfDayThresholdMinutes);
                    const m = raw % 60;
                    const mSnapped = [0, 15, 30, 45].includes(m) ? m : 0;
                    setForm((p) => ({
                      ...p,
                      halfDayThresholdMinutes: String(h * 60 + mSnapped),
                    }));
                  }}
                  className={field}
                >
                  {Array.from({ length: 24 }, (_, i) => i).map((h) => (
                    <option key={h} value={h}>{h}h</option>
                  ))}
                </select>
                <select
                  value={
                    [0, 15, 30, 45].includes(Number(form.halfDayThresholdMinutes) % 60)
                      ? Number(form.halfDayThresholdMinutes) % 60
                      : 0
                  }
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    const h = Math.floor(Number(form.halfDayThresholdMinutes) / 60);
                    setForm((p) => ({
                      ...p,
                      halfDayThresholdMinutes: String(h * 60 + m),
                    }));
                  }}
                  className={field}
                >
                  {[0, 15, 30, 45].map((m) => (
                    <option key={m} value={m}>{m}m</option>
                  ))}
                </select>
              </div>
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
              className={field}
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Break policy
            </p>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">Mode</label>
              <select
                value={form.breakPolicy}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    breakPolicy: e.target.value as BreakPolicy,
                  }))
                }
                className={fieldWhite}
              >
                <option value="NONE">None (no break deduction)</option>
                <option value="FIXED_MINUTES">
                  Fixed minutes (always deduct)
                </option>
                <option value="FIXED_WINDOW">
                  Fixed window (deduct overlap)
                </option>
                <option value="FLEXIBLE">Flexible (future phase)</option>
              </select>
            </div>
            {form.breakPolicy !== "NONE" && (
              <div>
                <label className="text-slate-500 text-xs mb-1 block">
                  Break duration
                </label>
                <div className="flex gap-2">
                  <select
                    value={Math.floor(Number(form.breakMinutes) / 60)}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      const raw = Number(form.breakMinutes);
                      const m = raw % 60;
                      const mSnapped = [0, 15, 30, 45].includes(m) ? m : 0;
                      setForm((p) => ({
                        ...p,
                        breakMinutes: String(h * 60 + mSnapped),
                      }));
                    }}
                    className={fieldWhite}
                  >
                    {Array.from({ length: 24 }, (_, i) => i).map((h) => (
                      <option key={h} value={h}>{h}h</option>
                    ))}
                  </select>
                  <select
                    value={
                      [0, 15, 30, 45].includes(Number(form.breakMinutes) % 60)
                        ? Number(form.breakMinutes) % 60
                        : 0
                    }
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      const h = Math.floor(Number(form.breakMinutes) / 60);
                      setForm((p) => ({
                        ...p,
                        breakMinutes: String(h * 60 + m),
                      }));
                    }}
                    className={fieldWhite}
                  >
                    {[0, 15, 30, 45].map((m) => (
                      <option key={m} value={m}>{m}m</option>
                    ))}
                  </select>
                </div>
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
                      setForm((p) => ({
                        ...p,
                        breakStartTime: e.target.value,
                      }))
                    }
                    className={fieldWhite}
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
                    className={fieldWhite}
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
              onClick={() => void handleSave()}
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
    </>
  );
}

// ─── Tab bar ──────────────────────────────────────────────────────────────────

type Tab = "departments" | "job-roles" | "shifts" | "leave-types";

const TABS: { id: Tab; label: string; icon: typeof Building2 }[] = [
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "job-roles", label: "Job Roles", icon: Briefcase },
  { id: "shifts", label: "Shifts", icon: Timer },
  { id: "leave-types", label: "Leave Types", icon: CalendarDays },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Configuration() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("departments");

  return (
    <PageWrapper>
      <PageHeader
        title="Configuration"
        subtitle="Manage departments, job roles, and shift policies for your organization"
      >
        <div className="rounded-xl border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs text-teal-700 flex items-center gap-1.5">
          <Building2 size={13} />
          <span>{user?.org?.name ?? "No organization"}</span>
        </div>
      </PageHeader>

      {/* Tab bar */}
      <div className="flex gap-1 mb-6 border-b border-slate-200">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              activeTab === id
                ? "border-teal-500 text-teal-600"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "departments" && (
        <NamedItemsTab
          singular="Department"
          placeholder="e.g. Engineering"
          api={departmentsApi as NamedApi}
        />
      )}
      {activeTab === "job-roles" && (
        <NamedItemsTab
          singular="Job Role"
          placeholder="e.g. Software Engineer"
          api={jobRolesApi as NamedApi}
        />
      )}
      {activeTab === "shifts" && <ShiftsTab />}
      {activeTab === "leave-types" && <LeaveTypesTab />}
    </PageWrapper>
  );
}
