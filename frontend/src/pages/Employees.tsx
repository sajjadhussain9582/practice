import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Eye,
  EyeOff,
  Fingerprint,
  History,
  KeyRound,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Timer,
  Trash2,
  Pencil,
  ScanEye,
  Camera,
  Check,
  X,
} from "lucide-react";
import {
  employees as employeeApi,
  devices as deviceApi,
  shifts as shiftApi,
  departments as departmentsApi,
  jobRoles as jobRolesApi,
  type EmployeeRecord,
  type DeviceRecord,
  type DeviceUser,
  type ShiftPolicyRecord,
  type DepartmentRecord,
  type JobRoleRecord,
} from "../lib/api";
import {
  Avatar,
  Badge,
  Modal,
  PageHeader,
  PageWrapper,
} from "../components/ui";
import { Sheet, SheetBody, SheetContent } from "../components/ui/sheet";
import { useAuth } from "../context/useAuth";
import { useToast } from "../components/Toast";

const ALL_DEPARTMENTS_OPTION = "All Departments";

type StatusKey = EmployeeRecord["status"];
const statusLabel: Record<StatusKey, "Active" | "Inactive" | "On Leave"> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ON_LEAVE: "On Leave",
};

function avatarFor(name: string, fallback?: string | null): string {
  if (fallback) return fallback;
  return (
    name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "EM"
  );
}

function formatDeviceUserLabel(user: DeviceUser): string {
  return `${user.uid}${user.name ? ` — ${user.name}` : ""}`;
}

function generatePassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*";
  const pools = [upper, lower, digits, symbols];
  const all = upper + lower + digits + symbols;
  const chars: string[] = pools.map(
    (p) => p[Math.floor(Math.random() * p.length)],
  );
  for (let i = chars.length; i < length; i++) {
    chars.push(all[Math.floor(Math.random() * all.length)]);
  }
  return chars.sort(() => Math.random() - 0.5).join("");
}

// ─── Reusable password input with eye-toggle + auto-generate ─────────────────
function PasswordField({
  value,
  onChange,
  label,
  helper,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  helper?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-slate-500 text-xs">{label}</label>
        <button
          type="button"
          onClick={() => onChange(generatePassword())}
          className="text-xs text-teal-600 hover:text-teal-700 inline-flex items-center gap-1"
        >
          <RefreshCw size={12} /> Auto-generate
        </button>
      </div>
      <div className="relative">
        <KeyRound
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Min 8 characters"
          className="w-full pl-9 pr-9 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
        />
        <button
          type="button"
          onClick={() => setShow((p) => !p)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
        >
          {show ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      </div>
      {helper && <p className="text-[11px] text-slate-500 mt-1">{helper}</p>}
    </div>
  );
}

// ─── 3-dot dropdown actions menu ─────────────────────────────────────────────
function ActionsMenu({
  onView,
  onEdit,
  onDelete,
  onHistory,
}: {
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label="Open actions"
        className="p-1.5 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 w-36 bg-white border border-slate-200 rounded-lg shadow-lg py-1">
          <button
            onClick={() => {
              setOpen(false);
              onView();
            }}
            className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <ScanEye size={14} /> View
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <Pencil size={14} /> Edit
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onHistory();
            }}
            className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <History size={14} /> View Record
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 inline-flex items-center gap-2"
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Add Employee form (modal) ───────────────────────────────────────────────
type AddFormState = {
  name: string;
  email: string;
  phone: string;
  departmentId: string;
  jobRoleId: string;
  location: string;
  password: string;
  createLogin: boolean;
  deviceId: string;
  deviceUserId: string;
  shiftPolicyId: string;
};

const initialAddForm: AddFormState = {
  name: "",
  email: "",
  phone: "",
  departmentId: "",
  jobRoleId: "",
  location: "",
  password: "",
  createLogin: true,
  deviceId: "",
  deviceUserId: "",
  shiftPolicyId: "",
};

function AddEmployeeFields({
  form,
  setForm,
  deviceList,
  deviceUsers,
  deviceUsersLoading,
  deviceUsersError,
  shiftList,
  departmentList,
  jobRoleList,
  touchedFields,
  onBlurField,
}: {
  form: AddFormState;
  setForm: Dispatch<SetStateAction<AddFormState>>;
  deviceList: DeviceRecord[];
  deviceUsers: DeviceUser[];
  deviceUsersLoading: boolean;
  deviceUsersError: string;
  shiftList: ShiftPolicyRecord[];
  departmentList: DepartmentRecord[];
  jobRoleList: JobRoleRecord[];
  touchedFields: Set<string>;
  onBlurField: (field: string) => void;
}) {
  const [deviceUserSearch, setDeviceUserSearch] = useState("");
  const [deviceUserDropdownOpen, setDeviceUserDropdownOpen] = useState(false);
  const deviceUserDropdownRef = useRef<HTMLDivElement>(null);

  const update = <K extends keyof AddFormState>(
    key: K,
    value: AddFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    setDeviceUserSearch("");
    setDeviceUserDropdownOpen(false);
  }, [form.deviceId]);

  useEffect(() => {
    const selectedUser = deviceUsers.find(
      (user) => user.uid === form.deviceUserId,
    );
    if (selectedUser) {
      setDeviceUserSearch(formatDeviceUserLabel(selectedUser));
      return;
    }
    if (!form.deviceUserId) {
      setDeviceUserSearch("");
    }
  }, [deviceUsers, form.deviceUserId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        deviceUserDropdownRef.current &&
        !deviceUserDropdownRef.current.contains(event.target as Node)
      ) {
        setDeviceUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredDeviceUsers = useMemo(() => {
    const query = deviceUserSearch.trim().toLowerCase();
    if (!query) return deviceUsers;
    return deviceUsers.filter((user) => {
      const name = user.name?.toLowerCase() ?? "";
      return user.uid.toLowerCase().includes(query) || name.includes(query);
    });
  }, [deviceUserSearch, deviceUsers]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Input
          label="Full Name *"
          value={form.name}
          onChange={(v) => update("name", v)}
          onBlur={() => onBlurField("name")}
          error={touchedFields.has("name") && !form.name.trim() ? "Name is required" : undefined}
        />
        <Input
          label="Email *"
          value={form.email}
          onChange={(v) => update("email", v)}
          onBlur={() => onBlurField("email")}
          error={touchedFields.has("email") && !form.email.trim() ? "Email is required" : undefined}
        />
        <Input
          label="Phone"
          value={form.phone}
          onChange={(v) => update("phone", v)}
        />
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Department</label>
          <select
            value={form.departmentId}
            onChange={(e) => update("departmentId", e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            <option value="">— None —</option>
            {departmentList.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Role</label>
          <select
            value={form.jobRoleId}
            onChange={(e) => update("jobRoleId", e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            <option value="">— None —</option>
            {jobRoleList.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
        <Input
          label="Location"
          value={form.location}
          onChange={(v) => update("location", v)}
          placeholder="e.g. Karachi"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Timer size={14} className="text-teal-600" />
          <span>Shift policy</span>
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Shift</label>
          <select
            value={form.shiftPolicyId}
            onChange={(e) => update("shiftPolicyId", e.target.value)}
            className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            <option value="">— Use org default —</option>
            {shiftList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.startTime}–{s.endTime}, {s.timezone})
                {s.isDefault ? "  ★" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Fingerprint size={14} className="text-teal-600" />
          <span>Pair with biometric device (optional)</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">
              Biometric Device
            </label>
            <select
              value={form.deviceId}
              onChange={(e) => {
                update("deviceId", e.target.value);
                update("deviceUserId", "");
              }}
              className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              <option value="">— None —</option>
              {deviceList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.ipAddress})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">
              Device User ID
            </label>
            <div ref={deviceUserDropdownRef} className="relative">
              <input
                type="text"
                value={deviceUserSearch}
                onFocus={() => {
                  if (form.deviceId && !deviceUsersLoading) {
                    setDeviceUserDropdownOpen(true);
                  }
                }}
                onChange={(e) => {
                  setDeviceUserSearch(e.target.value);
                  update("deviceUserId", "");
                  if (form.deviceId && !deviceUsersLoading) {
                    setDeviceUserDropdownOpen(true);
                  }
                }}
                placeholder={
                  !form.deviceId
                    ? "Pick a device first"
                    : deviceUsersLoading
                      ? "Loading users..."
                      : "Search by user ID or name"
                }
                disabled={!form.deviceId || deviceUsersLoading}
                className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 disabled:opacity-60"
              />
              {deviceUserDropdownOpen &&
                form.deviceId &&
                !deviceUsersLoading && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        update("deviceUserId", "");
                        setDeviceUserSearch("");
                        setDeviceUserDropdownOpen(false);
                      }}
                      className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"
                    >
                      — Not paired —
                    </button>
                    {filteredDeviceUsers.length > 0 ? (
                      <div className="max-h-48 overflow-y-auto py-1">
                        {filteredDeviceUsers.map((user) => (
                          <button
                            key={user.uid}
                            type="button"
                            onClick={() => {
                              update("deviceUserId", user.uid);
                              setDeviceUserSearch(formatDeviceUserLabel(user));
                              setDeviceUserDropdownOpen(false);
                            }}
                            className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                          >
                            {formatDeviceUserLabel(user)}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="px-3 py-2 text-sm text-slate-500">
                        No matching users
                      </div>
                    )}
                  </div>
                )}
            </div>
            {deviceUsersError && (
              <p className="text-[11px] text-red-500 mt-1">
                {deviceUsersError}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.createLogin}
            onChange={(e) => update("createLogin", e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-teal-500 accent-teal-500 cursor-pointer"
          />
          <span className="text-sm text-slate-700 font-medium">
            Create login account
          </span>
        </label>

        {form.createLogin && (
          <PasswordField
            value={form.password}
            onChange={(v) => update("password", v)}
            label="Password"
            helper="The employee logs in with this and is prompted to change it."
          />
        )}
      </div>
    </div>
  );
}

// ─── Edit Employee form (drawer) ─────────────────────────────────────────────
type EditFormState = {
  name: string;
  phone: string;
  departmentId: string;
  jobRoleId: string;
  location: string;
  status: StatusKey;
  password: string;
  deviceId: string;
  deviceUserId: string;
  shiftPolicyId: string;
};

function fromEmployee(e: EmployeeRecord): EditFormState {
  return {
    name: e.name,
    phone: e.phone ?? "",
    departmentId: e.departmentId ?? "",
    jobRoleId: e.jobRoleId ?? "",
    location: e.location ?? "",
    status: e.status,
    password: "",
    deviceId: "",
    deviceUserId: e.deviceUserId ?? "",
    shiftPolicyId: e.shiftPolicyId ?? "",
  };
}

function EditEmployeeFields({
  form,
  setForm,
  deviceList,
  deviceUsers,
  deviceUsersLoading,
  deviceUsersError,
  shiftList,
  departmentList,
  jobRoleList,
  touchedFields,
  onBlurField,
}: {
  form: EditFormState;
  setForm: Dispatch<SetStateAction<EditFormState>>;
  deviceList: DeviceRecord[];
  deviceUsers: DeviceUser[];
  deviceUsersLoading: boolean;
  deviceUsersError: string;
  shiftList: ShiftPolicyRecord[];
  departmentList: DepartmentRecord[];
  jobRoleList: JobRoleRecord[];
  touchedFields: Set<string>;
  onBlurField: (field: string) => void;
}) {
  const update = <K extends keyof EditFormState>(
    key: K,
    value: EditFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Input
          label="Full Name *"
          value={form.name}
          onChange={(v) => update("name", v)}
          onBlur={() => onBlurField("name")}
          error={touchedFields.has("name") && !form.name.trim() ? "Name is required" : undefined}
        />
        <Input
          label="Phone"
          value={form.phone}
          onChange={(v) => update("phone", v)}
        />
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Department</label>
          <select
            value={form.departmentId}
            onChange={(e) => update("departmentId", e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            <option value="">— None —</option>
            {departmentList.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-slate-500 text-xs mb-1 block">Role</label>
          <select
            value={form.jobRoleId}
            onChange={(e) => update("jobRoleId", e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
          >
            <option value="">— None —</option>
            {jobRoleList.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
        <Input
          label="Location"
          value={form.location}
          onChange={(v) => update("location", v)}
        />
        <Select
          label="Status"
          value={form.status}
          onChange={(v) => update("status", v as StatusKey)}
          options={["ACTIVE", "INACTIVE", "ON_LEAVE"]}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Timer size={14} className="text-teal-600" />
          <span>Shift policy</span>
        </div>
        <select
          value={form.shiftPolicyId}
          onChange={(e) => update("shiftPolicyId", e.target.value)}
          className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
        >
          <option value="">— Use org default —</option>
          {shiftList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.startTime}–{s.endTime}, {s.timezone})
              {s.isDefault ? "  ★" : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Fingerprint size={14} className="text-teal-600" />
          <span>Biometric device pairing</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">
              Re-pair from device
            </label>
            <select
              value={form.deviceId}
              onChange={(e) => {
                update("deviceId", e.target.value);
              }}
              className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              <option value="">— Keep current —</option>
              {deviceList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.ipAddress})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">
              Device User ID
            </label>
            <select
              value={form.deviceUserId}
              onChange={(e) => update("deviceUserId", e.target.value)}
              disabled={!form.deviceId && !form.deviceUserId}
              className="w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 disabled:opacity-60"
            >
              {form.deviceUserId && !form.deviceId && (
                <option value={form.deviceUserId}>
                  {form.deviceUserId} (current)
                </option>
              )}
              {form.deviceId && (
                <option value="">
                  {deviceUsersLoading ? "Loading users..." : "— Unpair —"}
                </option>
              )}
              {form.deviceId &&
                deviceUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.uid}
                    {u.name ? ` — ${u.name}` : ""}
                  </option>
                ))}
            </select>
            {deviceUsersError && (
              <p className="text-[11px] text-red-500 mt-1">
                {deviceUsersError}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <PasswordField
          value={form.password}
          onChange={(v) => update("password", v)}
          label="New password (optional)"
          helper="Leave blank to keep the existing password unchanged."
        />
      </div>
    </div>
  );
}

// Reusable styled inputs to keep forms compact
function Input({
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  type = "text",
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  type?: string;
  error?: string;
}) {
  return (
    <div>
      <label className="text-slate-500 text-xs mb-1 block">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        className={`w-full bg-slate-50 border text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 ${error ? "border-red-400 bg-red-50" : "border-slate-200"}`}
      />
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
}) {
  return (
    <div>
      <label className="text-slate-500 text-xs mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

function EmployeeAvatarEditor({
  employee,
  previewUrl,
  pendingFile,
  uploading,
  onChoose,
  onClear,
  onUpload,
}: {
  employee: EmployeeRecord;
  previewUrl: string | null;
  pendingFile: File | null;
  uploading: boolean;
  onChoose: () => void;
  onClear: () => void;
  onUpload: () => void;
}) {
  const displayInitials = avatarFor(employee.name, employee.avatar);
  const displayImage = previewUrl ?? employee.avatarUrl ?? null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 shrink-0">
          {displayImage ? (
            <img
              src={displayImage}
              alt={employee.name}
              className="h-16 w-16 rounded-full border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-lg font-bold text-teal-700">
              {displayInitials}
            </div>
          )}
          <button
            type="button"
            onClick={onChoose}
            className="absolute bottom-0 right-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white bg-slate-900 text-white shadow-sm transition hover:bg-slate-700"
            aria-label="Choose profile photo"
          >
            <Camera size={13} />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-700">Profile photo</p>
          <p className="mt-0.5 text-xs text-slate-400">
            Upload a square image for the cleanest employee avatar.
          </p>
          {pendingFile ? (
            <p className="mt-1 truncate text-xs text-slate-500">
              {pendingFile.name}
            </p>
          ) : null}
        </div>
      </div>

      {pendingFile && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-3">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={pendingFile.name}
                className="h-12 w-12 rounded-lg object-cover"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-700">
                {pendingFile.name}
              </p>
              <p className="text-xs text-slate-400">
                Ready to replace current avatar
              </p>
            </div>
            <button
              type="button"
              onClick={onUpload}
              disabled={uploading}
              className="rounded-full p-1 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Upload selected avatar"
            >
              <Check size={14} />
            </button>
            <button
              type="button"
              onClick={onClear}
              disabled={uploading}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Remove selected avatar"
            >
              <X size={14} />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {uploading
              ? "Uploading..."
              : "Use check to upload or cross to cancel"}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Page component ──────────────────────────────────────────────────────────
export default function Employees() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const addAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const editAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const [rows, setRows] = useState<EmployeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState<string>(ALL_DEPARTMENTS_OPTION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modal/drawer state
  const [showAdd, setShowAdd] = useState(false);
  const [viewing, setViewing] = useState<EmployeeRecord | null>(null);
  const [editing, setEditing] = useState<EmployeeRecord | null>(null);
  const [deleting, setDeleting] = useState<EmployeeRecord | null>(null);
  const [deleteText, setDeleteText] = useState("");
  const [addAvatarFile, setAddAvatarFile] = useState<File | null>(null);
  const [addAvatarPreview, setAddAvatarPreview] = useState<string | null>(null);
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(
    null,
  );
  const [avatarSaving, setAvatarSaving] = useState(false);

  // Forms
  const [addForm, setAddForm] = useState<AddFormState>(initialAddForm);
  const [addTouched, setAddTouched] = useState<Set<string>>(new Set());
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [editTouched, setEditTouched] = useState<Set<string>>(new Set());

  // Linked data for pairing dropdowns
  const [deviceList, setDeviceList] = useState<DeviceRecord[]>([]);
  const [shiftList, setShiftList] = useState<ShiftPolicyRecord[]>([]);
  const [departmentList, setDepartmentList] = useState<DepartmentRecord[]>([]);
  const [jobRoleList, setJobRoleList] = useState<JobRoleRecord[]>([]);
  const [deviceUsers, setDeviceUsers] = useState<DeviceUser[]>([]);
  const [deviceUsersLoading, setDeviceUsersLoading] = useState(false);
  const [deviceUsersError, setDeviceUsersError] = useState("");

  const isOverlayOpen =
    showAdd || Boolean(viewing) || Boolean(editing) || Boolean(deleting);

  // Stable ref so toast identity changes never re-trigger fetchEmployees
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const data = await employeeApi.list(
        dept === ALL_DEPARTMENTS_OPTION ? undefined : { departmentId: dept },
      );
      setRows(data);
    } catch (err) {
      toastRef.current(
        err instanceof Error ? err.message : "Failed to load employees",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [dept]); // toast excluded — accessed via stable ref

  useEffect(() => {
    void fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    departmentsApi.list().then(setDepartmentList).catch(() => setDepartmentList([]));
  }, []);

  useEffect(() => {
    if (!addAvatarFile) {
      setAddAvatarPreview(null);
      return;
    }

    const objectUrl = URL.createObjectURL(addAvatarFile);
    setAddAvatarPreview(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [addAvatarFile]);

  useEffect(() => {
    if (!editAvatarFile) {
      setEditAvatarPreview(null);
      return;
    }

    const objectUrl = URL.createObjectURL(editAvatarFile);
    setEditAvatarPreview(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [editAvatarFile]);

  // Load devices + shifts + departments + job roles when any modal/drawer opens
  const needLinked = showAdd || Boolean(editing);
  useEffect(() => {
    if (!needLinked) return;
    deviceApi.list().then(setDeviceList).catch(() => setDeviceList([]));
    shiftApi.list().then(setShiftList).catch(() => setShiftList([]));
    departmentsApi.list().then(setDepartmentList).catch(() => setDepartmentList([]));
    jobRolesApi.list().then(setJobRoleList).catch(() => setJobRoleList([]));
  }, [needLinked]);

  // Fetch device users when a device is picked
  const activeDeviceId = showAdd
    ? addForm.deviceId
    : (editForm?.deviceId ?? "");
  useEffect(() => {
    if (!activeDeviceId) {
      setDeviceUsers([]);
      setDeviceUsersError("");
      return;
    }
    setDeviceUsersLoading(true);
    setDeviceUsersError("");
    deviceApi
      .getUsers(activeDeviceId)
      .then((res) => setDeviceUsers(res.users))
      .catch((err: unknown) => {
        setDeviceUsers([]);
        setDeviceUsersError(
          err instanceof Error ? err.message : "Could not reach device",
        );
      })
      .finally(() => setDeviceUsersLoading(false));
  }, [activeDeviceId]);

  const filtered = useMemo(() => {
    // Keep table stable while any overlay is open.
    if (isOverlayOpen) return rows;
    return rows.filter((emp) => {
      const matchSearch =
        emp.name.toLowerCase().includes(search.toLowerCase()) ||
        emp.email.toLowerCase().includes(search.toLowerCase());
      const matchDept =
        dept === ALL_DEPARTMENTS_OPTION || emp.departmentId === dept;
      return matchSearch && matchDept;
    });
  }, [rows, search, dept, isOverlayOpen]);

  // ─── Create ────────────────────────────────────────────────────────────────
  async function handleAdd() {
    if (!addForm.name.trim() || !addForm.email.trim()) {
      toast("Please fill in name and email.", "error");
      return;
    }
    if (addForm.createLogin && addForm.password.trim().length < 8) {
      toast(
        "Password must be at least 8 characters. Type one or use Auto-generate.",
        "error",
      );
      return;
    }

    try {
      setSaving(true);
      const created = await employeeApi.create({
        name: addForm.name.trim(),
        email: addForm.email.trim(),
        phone: addForm.phone.trim() || undefined,
        departmentId: addForm.departmentId || undefined,
        jobRoleId: addForm.jobRoleId || undefined,
        location: addForm.location.trim() || undefined,
        createLogin: addForm.createLogin,
        tempPassword: addForm.createLogin ? addForm.password : undefined,
        deviceUserId: addForm.deviceUserId || undefined,
        shiftPolicyId: addForm.shiftPolicyId || undefined,
      });
      if (addAvatarFile) {
        await employeeApi.uploadAvatar(created.id, addAvatarFile);
      }
      toast(
        addAvatarFile
          ? "Employee added with profile photo."
          : "Employee added.",
        "success",
      );
      setAddForm(initialAddForm);
      setAddAvatarFile(null);
      if (addAvatarInputRef.current) {
        addAvatarInputRef.current.value = "";
      }
      setShowAdd(false);
      await fetchEmployees();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to add employee",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  // ─── Edit ──────────────────────────────────────────────────────────────────
  function openEdit(emp: EmployeeRecord) {
    setEditing(emp);
    setEditForm(fromEmployee(emp));
    setDeviceUsers([]);
    setDeviceUsersError("");
    setEditAvatarFile(null);
    if (editAvatarInputRef.current) {
      editAvatarInputRef.current.value = "";
    }
  }

  async function handleAvatarSave() {
    if (!editing || !editAvatarFile) return;

    try {
      setAvatarSaving(true);
      const updated = await employeeApi.uploadAvatar(
        editing.id,
        editAvatarFile,
      );
      setEditing(updated);
      setViewing((current) => (current?.id === updated.id ? updated : current));
      setRows((current) =>
        current.map((row) => (row.id === updated.id ? updated : row)),
      );
      setEditAvatarFile(null);
      if (editAvatarInputRef.current) {
        editAvatarInputRef.current.value = "";
      }
      toast("Employee photo updated.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update employee photo",
        "error",
      );
    } finally {
      setAvatarSaving(false);
    }
  }

  async function handleEditSave() {
    if (!editing || !editForm) return;
    if (!editForm.name.trim()) {
      toast("Please fill in the employee name.", "error");
      return;
    }

    const payload: Record<string, unknown> = {
      name: editForm.name.trim(),
      phone: editForm.phone.trim() || undefined,
      departmentId: editForm.departmentId || undefined,
      jobRoleId: editForm.jobRoleId || undefined,
      location: editForm.location.trim() || undefined,
      status: editForm.status,
      shiftPolicyId: editForm.shiftPolicyId || null,
      deviceUserId: editForm.deviceUserId || null,
    };

    // Only send password when HR has typed/generated one.
    const newPassword = editForm.password.trim();
    if (newPassword.length > 0) {
      if (newPassword.length < 8) {
        toast("Password must be at least 8 characters.", "error");
        return;
      }
      payload.password = newPassword;
    }

    try {
      setSaving(true);
      await employeeApi.update(editing.id, payload);
      toast("Employee updated.", "success");
      setEditing(null);
      setEditForm(null);
      setSearch("");
      await fetchEmployees();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update employee",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  // ─── Delete ────────────────────────────────────────────────────────────────
  function openDelete(emp: EmployeeRecord) {
    setDeleting(emp);
    setDeleteText("");
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    try {
      setSaving(true);
      await employeeApi.deactivate(deleting.id);
      toast(`${deleting.name} has been deactivated.`, "success");
      setDeleting(null);
      setDeleteText("");
      await fetchEmployees();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to delete employee",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Employee Directory"
        subtitle={`${filtered.length} employees across ${dept === ALL_DEPARTMENTS_OPTION ? "all departments" : (departmentList.find((d) => d.id === dept)?.name ?? dept)}`}
        searchPlaceholder={
          isOverlayOpen ? undefined : "Search by name or email..."
        }
        searchValue={isOverlayOpen ? undefined : search}
        onSearch={isOverlayOpen ? undefined : setSearch}
      >
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 shadow-sm"
        >
          <option value={ALL_DEPARTMENTS_OPTION}>{ALL_DEPARTMENTS_OPTION}</option>
          {departmentList.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <button
          onClick={() => {
            setAddForm(initialAddForm);
            setAddAvatarFile(null);
            if (addAvatarInputRef.current) {
              addAvatarInputRef.current.value = "";
            }
            setShowAdd(true);
          }}
          disabled={!user?.orgId}
          className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          <Plus size={15} /> Add Employee
        </button>
      </PageHeader>

      <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-700 flex items-center gap-2">
        <Building2 size={15} />
        <span>
          Active organization:{" "}
          <strong>{user?.org?.name ?? "Select an organization"}</strong>
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="text-center py-12 text-slate-400">
            Loading employees...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-175">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {[
                    "Employee",
                    "Department",
                    "Role",
                    "Location",
                    "Status",
                    "Join Date",
                    "Device UID",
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
                {filtered.map((emp) => (
                  <tr
                    key={emp.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5">
                      <Avatar
                        initials={avatarFor(emp.name, emp.avatar)}
                        imageUrl={emp.avatarUrl}
                        name={emp.name}
                        subtitle={emp.email}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {emp.department?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {emp.jobRole?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {emp.location || "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={statusLabel[emp.status]} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">
                      {new Date(emp.joinDate).toLocaleDateString("en-US")}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm font-mono">
                      {emp.deviceUserId ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <ActionsMenu
                        onView={() => setViewing(emp)}
                        onEdit={() => openEdit(emp)}
                        onDelete={() => openDelete(emp)}
                        onHistory={() =>
                          navigate(`/employees/${emp.id}/history`)
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            No employees found.
          </div>
        )}
      </div>

      {/* ─── View Modal ───────────────────────────────────────────────────── */}
      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="Employee Details"
      >
        {viewing && (
          <div>
            <div className="mb-6 flex flex-col items-center">
              {viewing.avatarUrl ? (
                <img
                  src={viewing.avatarUrl}
                  alt={viewing.name}
                  className="mb-3 h-16 w-16 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-2xl font-bold text-teal-700">
                  {avatarFor(viewing.name, viewing.avatar)}
                </div>
              )}
              <p className="text-slate-900 font-semibold text-lg">
                {viewing.name}
              </p>
              <p className="text-slate-500 text-sm">{viewing.jobRole?.name ?? "—"}</p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <Field label="Employee ID">
                <span className="font-mono text-xs text-slate-700 break-all">
                  {viewing.id}
                </span>
              </Field>
              <Field label="Status">
                <Badge status={statusLabel[viewing.status]} />
              </Field>
              <Field label="Email">
                <span className="text-teal-600 text-xs break-all">
                  ✉ {viewing.email}
                </span>
              </Field>
              <Field label="Phone">📞 {viewing.phone ?? "—"}</Field>
              <Field label="Department">{viewing.department?.name ?? "—"}</Field>
              <Field label="Designation / Role">{viewing.jobRole?.name ?? "—"}</Field>
              <Field label="Location">📍 {viewing.location ?? "—"}</Field>
              <Field label="Join Date">
                {new Date(viewing.joinDate).toLocaleDateString("en-US")}
              </Field>
              <Field label="Salary">
                {viewing.salary != null
                  ? `$${Number(viewing.salary).toLocaleString()}`
                  : "—"}
              </Field>
              <Field label="Device User ID">
                <span className="font-mono">{viewing.deviceUserId ?? "—"}</span>
              </Field>
              <Field label="Shift Policy">
                {viewing.shiftPolicy
                  ? `${viewing.shiftPolicy.name} (${viewing.shiftPolicy.startTime}–${viewing.shiftPolicy.endTime}, ${viewing.shiftPolicy.timezone})`
                  : "— Org default —"}
              </Field>
            </dl>
          </div>
        )}
      </Modal>

      {/* ─── Add Modal ───────────────────────────────────────────────────── */}
      <Modal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        title="Add New Employee"
        locked={saving}
      >
        <div className="mb-4 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs text-teal-700 flex items-center gap-2">
          <Building2 size={14} />
          <span>
            Employee will be created in:{" "}
            <strong>{user?.org?.name ?? "current organization"}</strong>
          </span>
        </div>
        <input
          ref={addAvatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) =>
            setAddAvatarFile(event.target.files?.[0] ?? null)
          }
        />
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-4">
            {addAvatarPreview ? (
              <img
                src={addAvatarPreview}
                alt={addAvatarFile?.name ?? "Selected avatar"}
                className="h-16 w-16 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-lg font-bold text-teal-700">
                {avatarFor(addForm.name || "Employee")}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-700">
                Profile photo
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Optional now. If you choose one, it uploads right after the
                employee is created.
              </p>
              {addAvatarFile && (
                <p className="mt-1 truncate text-xs text-slate-500">
                  {addAvatarFile.name}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => addAvatarInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-teal-300 hover:text-teal-700"
              >
                <Camera size={14} />
                {addAvatarFile ? "Change" : "Upload"}
              </button>
              {addAvatarFile && (
                <button
                  type="button"
                  onClick={() => {
                    setAddAvatarFile(null);
                    if (addAvatarInputRef.current) {
                      addAvatarInputRef.current.value = "";
                    }
                  }}
                  className="rounded-full p-2 text-slate-400 hover:bg-white hover:text-slate-700"
                  aria-label="Remove selected avatar"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
        <AddEmployeeFields
          form={addForm}
          setForm={setAddForm}
          deviceList={deviceList}
          deviceUsers={deviceUsers}
          deviceUsersLoading={deviceUsersLoading}
          deviceUsersError={deviceUsersError}
          shiftList={shiftList}
          departmentList={departmentList}
          jobRoleList={jobRoleList}
          touchedFields={addTouched}
          onBlurField={(f) => setAddTouched((prev) => new Set(prev).add(f))}
        />
        <div className="flex justify-end gap-3 mt-5">
          <button
            onClick={() => {
              setShowAdd(false);
              setAddAvatarFile(null);
              if (addAvatarInputRef.current) {
                addAvatarInputRef.current.value = "";
              }
            }}
            disabled={saving}
            className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={saving}
            className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
          >
            {saving ? "Adding..." : "Add Employee"}
          </button>
        </div>
      </Modal>

      {/* ─── Edit Drawer ─────────────────────────────────────────────────── */}
      <Sheet
        open={Boolean(editing)}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setEditForm(null);
            setSearch("");
          }
        }}
        locked={saving || avatarSaving}
      >
        <SheetContent
          side="right"
          className="max-w-115 flex h-dvh flex-col p-0"
        >
          <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-teal-600">
                Edit employee
              </p>
              <h2 className="text-xl font-bold text-slate-900 mt-1">
                {editing?.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{editing?.email}</p>
            </div>
          </div>
          <SheetBody>
            {editing && editForm && (
              <div className="space-y-4">
                <input
                  ref={editAvatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) =>
                    setEditAvatarFile(event.target.files?.[0] ?? null)
                  }
                />
                <EmployeeAvatarEditor
                  employee={editing}
                  previewUrl={editAvatarPreview}
                  pendingFile={editAvatarFile}
                  uploading={avatarSaving}
                  onChoose={() => editAvatarInputRef.current?.click()}
                  onClear={() => {
                    setEditAvatarFile(null);
                    if (editAvatarInputRef.current) {
                      editAvatarInputRef.current.value = "";
                    }
                  }}
                  onUpload={() => void handleAvatarSave()}
                />
                <EditEmployeeFields
                  form={editForm}
                  setForm={
                    setEditForm as Dispatch<SetStateAction<EditFormState>>
                  }
                  deviceList={deviceList}
                  deviceUsers={deviceUsers}
                  deviceUsersLoading={deviceUsersLoading}
                  deviceUsersError={deviceUsersError}
                  shiftList={shiftList}
                  departmentList={departmentList}
                  jobRoleList={jobRoleList}
                  touchedFields={editTouched}
                  onBlurField={(f) => setEditTouched((prev) => new Set(prev).add(f))}
                />
              </div>
            )}
          </SheetBody>
          <div className="border-t border-slate-200 px-6 py-4 flex justify-end gap-3">
            <button
              onClick={() => {
                setEditing(null);
                setEditForm(null);
                setSearch("");
              }}
              disabled={saving || avatarSaving}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={handleEditSave}
              disabled={saving}
              className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ─── Delete Confirmation ─────────────────────────────────────────── */}
      <Modal
        isOpen={Boolean(deleting)}
        onClose={() => {
          setDeleting(null);
          setDeleteText("");
        }}
        title="Delete employee"
        locked={saving}
      >
        {deleting && (
          <div className="space-y-4">
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              <strong>This action cannot be undone.</strong> The employee
              account will be deactivated and no longer able to sign in.
            </div>
            <div className="text-sm text-slate-700">
              You are about to delete:
              <p className="text-lg font-bold text-slate-900 mt-1">
                {deleting.name}
              </p>
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">
                Type{" "}
                <span className="font-mono text-slate-700">
                  {deleting.name}
                </span>{" "}
                to confirm:
              </label>
              <input
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder={`Type ${deleting.name} to confirm`}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setDeleting(null);
                  setDeleteText("");
                }}
                disabled={saving}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={saving || deleteText !== deleting.name}
                className="px-5 py-2 bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg inline-flex items-center gap-2"
              >
                <Trash2 size={14} />
                {saving ? "Deleting..." : "Delete employee"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </PageWrapper>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-slate-400 text-xs mb-1">{label}</p>
      <div className="text-slate-700 font-medium">{children}</div>
    </div>
  );
}
