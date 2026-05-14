import { useCallback, useEffect, useRef, useState } from "react";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  CheckCircle2,
  Camera,
  Check,
  X,
} from "lucide-react";
import { PageWrapper, PageHeader } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { employees, onboarding, type EmployeeRecord } from "../../lib/api";
import { employeeStatusLabel } from "../../lib/employeeAdapters";
import { useToast } from "../../components/Toast";

type ApiEmployee = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  department: string;
  role: string;
  location: string | null;
  status: string;
  joinDate: string;
  avatar: string | null;
  avatarUrl: string | null;
};

function adaptEmployee(raw: EmployeeRecord): ApiEmployee {
  return {
    id: raw.id,
    name: raw.name,
    email: raw.email,
    phone: raw.phone ?? null,
    department: typeof raw.department === "object" && raw.department
      ? raw.department.name
      : (raw.department as string | null | undefined) ?? "—",
    role: typeof raw.jobRole === "object" && raw.jobRole
      ? raw.jobRole.name
      : "—",
    location: raw.location ?? null,
    status: raw.status,
    joinDate: raw.joinDate,
    avatar: raw.avatar ?? null,
    avatarUrl: raw.avatarUrl ?? null,
  };
}

export default function EmpProfile() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [emp, setEmp] = useState<ApiEmployee | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE" || !user.employeeId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const data = await employees.get(user.employeeId);
      const adapted = adaptEmployee(data);
      setEmp(adapted);

      // Silently repair avatar if onboarding was completed and avatar may be wrong
      if (user.onboardingCompleted) {
        try {
          const repair = await onboarding.repairAvatar();
          if (repair.avatarUrl && repair.avatarUrl !== adapted.avatarUrl) {
            // Re-fetch to pick up the corrected avatarUrl
            const fresh = await employees.get(user.employeeId);
            setEmp(adaptEmployee(fresh));
          }
        } catch {
          // Non-fatal — ignore repair errors
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role, user?.employeeId, user?.onboardingCompleted]);

  useEffect(() => {
    void load();
  }, [load]);

  const [bankForm, setBankForm] = useState({
    accountName: "",
    accountNumber: "•••• •••• 4521",
    bankName: "Chase Bank",
    routingNumber: "•••• 0123",
  });
  const [editingBank, setEditingBank] = useState(false);
  const [bankSaved, setBankSaved] = useState(false);

  useEffect(() => {
    if (emp?.name) {
      setBankForm((p) => ({ ...p, accountName: emp.name }));
    }
  }, [emp?.name]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }

    const objectUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile]);

  function handleBankSave(e: React.FormEvent) {
    e.preventDefault();
    setEditingBank(false);
    setBankSaved(true);
    setTimeout(() => setBankSaved(false), 3000);
  }

  async function handleAvatarUpload() {
    if (!emp || !avatarFile) return;

    try {
      setUploadingAvatar(true);
      const updated = await employees.uploadAvatar(emp.id, avatarFile);
      setEmp(adaptEmployee(updated));
      setAvatarFile(null);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = "";
      }
      toast("Profile photo updated.", "success");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Failed to update profile photo",
        "error",
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <PageHeader
          title="My Profile"
          subtitle="Sign in as an employee to view your profile."
        />
      </PageWrapper>
    );
  }

  if (!user.employeeId) {
    return (
      <PageWrapper>
        <PageHeader
          title="My Profile"
          subtitle="Your account is not linked to an employee record."
        />
      </PageWrapper>
    );
  }

  if (loading) {
    return (
      <PageWrapper>
        <PageHeader
          title="My Profile"
          subtitle="View your personal and employment information"
        />
        <p className="text-slate-500 text-sm">Loading…</p>
      </PageWrapper>
    );
  }

  if (error || !emp) {
    return (
      <PageWrapper>
        <PageHeader
          title="My Profile"
          subtitle="View your personal and employment information"
        />
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error ?? "Not found"}
        </div>
      </PageWrapper>
    );
  }

  const joinLabel = new Date(emp.joinDate).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const avatar = emp.avatar ?? emp.name.slice(0, 2).toUpperCase();
  const avatarSrc = avatarPreview ?? emp.avatarUrl ?? null;
  const statusUi = employeeStatusLabel(emp.status);

  const infoFields = [
    { icon: Mail, label: "Email", value: emp.email },
    { icon: Phone, label: "Phone", value: emp.phone ?? "—" },
    { icon: MapPin, label: "Location", value: emp.location ?? "—" },
    { icon: Briefcase, label: "Role", value: emp.role },
    { icon: Building2, label: "Department", value: emp.department },
    { icon: Calendar, label: "Join Date", value: joinLabel },
  ];

  return (
    <PageWrapper>
      <PageHeader
        title="My Profile"
        subtitle="View your personal and employment information"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) =>
                setAvatarFile(event.target.files?.[0] ?? null)
              }
            />

            <div className="relative mx-auto mb-4 h-24 w-24">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={emp.name}
                  className="h-24 w-24 rounded-full border-2 border-teal-400/30 object-cover"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-teal-400/30 bg-teal-500/10">
                  <span className="text-2xl font-bold text-teal-500">
                    {avatar}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute bottom-0 right-0 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white bg-slate-900 text-white shadow-sm transition hover:bg-slate-700"
                aria-label="Choose profile photo"
              >
                <Camera size={15} />
              </button>
            </div>

            {avatarFile && (
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left">
                <div className="flex items-center gap-3">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt={avatarFile.name}
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">
                      {avatarFile.name}
                    </p>
                    <p className="text-xs text-slate-400">Ready to upload</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAvatarUpload()}
                    disabled={uploadingAvatar}
                    className="rounded-full p-1 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Upload selected avatar"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (uploadingAvatar) {
                        return;
                      }
                      setAvatarFile(null);
                      if (avatarInputRef.current) {
                        avatarInputRef.current.value = "";
                      }
                    }}
                    disabled={uploadingAvatar}
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Remove selected avatar"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {uploadingAvatar
                    ? "Uploading..."
                    : "Use check to upload or cross to cancel"}
                </p>
              </div>
            )}

            <p className="text-slate-900 text-lg font-bold">{emp.name}</p>
            <p className="text-slate-500 text-sm mt-0.5">{emp.role}</p>
            <p className="text-slate-400 text-xs mt-0.5">{emp.department}</p>
            <div className="mt-4 inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-medium px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {statusUi}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100">
              <p className="text-slate-400 text-xs">Employee ID</p>
              <p className="text-slate-700 text-sm font-mono font-semibold mt-0.5">
                {emp.id}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <User size={16} className="text-teal-500" />
              <h2 className="text-slate-900 font-semibold text-base">
                Personal Information
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {infoFields.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                    <Icon size={14} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-xs">{label}</p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5">
                      {value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CreditCard size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">
                  Bank Information
                </h2>
              </div>
              {!editingBank && (
                <button
                  type="button"
                  onClick={() => setEditingBank(true)}
                  className="text-xs text-teal-600 hover:text-teal-700 font-semibold cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>

            {bankSaved && (
              <div className="mb-3 flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs px-3 py-2 rounded-lg">
                <CheckCircle2 size={13} />
                Bank details saved locally (not synced to the server).
              </div>
            )}

            {editingBank ? (
              <form onSubmit={handleBankSave} className="space-y-3">
                {[
                  { label: "Account Name", key: "accountName" as const },
                  { label: "Account Number", key: "accountNumber" as const },
                  { label: "Bank Name", key: "bankName" as const },
                  { label: "Routing Number", key: "routingNumber" as const },
                ].map(({ label, key }) => (
                  <div key={key}>
                    <label className="block text-slate-600 text-xs font-medium mb-1">
                      {label}
                    </label>
                    <input
                      type="text"
                      value={bankForm[key]}
                      onChange={(e) =>
                        setBankForm((p) => ({ ...p, [key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                    />
                  </div>
                ))}
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingBank(false)}
                    className="flex-1 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { label: "Account Name", value: bankForm.accountName },
                  { label: "Account Number", value: bankForm.accountNumber },
                  { label: "Bank Name", value: bankForm.bankName },
                  { label: "Routing Number", value: bankForm.routingNumber },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-slate-400 text-xs">{label}</p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5 font-mono">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
