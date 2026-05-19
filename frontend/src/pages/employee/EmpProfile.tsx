import { useCallback, useEffect, useRef, useState } from "react";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  X,
  Lock,
  GraduationCap,
  Briefcase as BriefcaseIcon,
  FileText,
  Download,
  Pencil,
} from "lucide-react";
import { PageWrapper, PageHeader } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { employees, onboarding, type EmployeeProfileData } from "../../lib/api";
import { employeeStatusLabel } from "../../lib/employeeAdapters";
import { useToast } from "../../components/Toast";
import { downloadFromUrl } from "../../lib/download";

function yearLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = iso.match(/^(\d{4})/);
  return m ? m[1] : "—";
}

function fmtFileSize(size: string | number | null | undefined): string {
  const bytes = typeof size === "number" ? size : Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function EmpProfile() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<EmployeeProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Inline edit for phone / location
  const [editing, setEditing] = useState<"phone" | "location" | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE" || !user.employeeId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const data = await employees.getProfile(user.employeeId);
      setProfile(data);

      if (user.onboardingCompleted) {
        try {
          const repair = await onboarding.repairAvatar();
          if (repair.avatarUrl && repair.avatarUrl !== data.employee.avatarUrl) {
            const fresh = await employees.getProfile(user.employeeId);
            setProfile(fresh);
          }
        } catch {
          // Non-fatal
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role, user?.employeeId, user?.onboardingCompleted]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreview(null); return; }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  async function handleAvatarUpload() {
    if (!profile || !avatarFile) return;
    try {
      setUploadingAvatar(true);
      const updated = await employees.uploadAvatar(profile.employee.id, avatarFile);
      setProfile((p) => p ? { ...p, employee: { ...p.employee, ...updated } } : p);
      setAvatarFile(null);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      toast("Profile photo updated.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to update photo", "error");
    } finally {
      setUploadingAvatar(false);
    }
  }

  function startEdit(field: "phone" | "location") {
    setEditing(field);
    setEditValue((field === "phone" ? profile?.employee.phone : profile?.employee.location) ?? "");
  }

  async function saveEdit() {
    if (!editing || !profile) return;
    setSaving(true);
    try {
      const updated = await employees.update(profile.employee.id, { [editing]: editValue });
      setProfile((p) => p ? { ...p, employee: { ...p.employee, ...updated } } : p);
      setEditing(null);
      toast("Saved.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return <PageWrapper><PageHeader title="My Profile" subtitle="Sign in as an employee to view your profile." /></PageWrapper>;
  }
  if (!user.employeeId) {
    return <PageWrapper><PageHeader title="My Profile" subtitle="Your account is not linked to an employee record." /></PageWrapper>;
  }
  if (loading) {
    return (
      <PageWrapper>
        <PageHeader title="My Profile" subtitle="View your personal and employment information" />
        <p className="text-slate-500 text-sm">Loading…</p>
      </PageWrapper>
    );
  }
  if (error || !profile) {
    return (
      <PageWrapper>
        <PageHeader title="My Profile" subtitle="View your personal and employment information" />
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error ?? "Not found"}</div>
      </PageWrapper>
    );
  }

  const emp = profile.employee;
  const avatarSrc = avatarPreview ?? emp.avatarUrl ?? null;
  const avatar = emp.avatar ?? emp.name.slice(0, 2).toUpperCase();
  const statusUi = employeeStatusLabel(emp.status);
  const deptName = typeof emp.department === "object" && emp.department ? (emp.department as { name: string }).name : (emp.department as string | null) ?? "—";
  const roleName = typeof emp.jobRole === "object" && emp.jobRole ? (emp.jobRole as { name: string }).name : "—";
  const joinLabel = new Date(emp.joinDate).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

  return (
    <PageWrapper>
      <PageHeader title="My Profile" subtitle="View your personal and employment information" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* ── Left column: avatar card ── */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)} />

            <div className="relative mx-auto mb-4 h-24 w-24">
              {avatarSrc ? (
                <img src={avatarSrc} alt={emp.name} className="h-24 w-24 rounded-full border-2 border-teal-400/30 object-cover" />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-teal-400/30 bg-teal-500/10">
                  <span className="text-2xl font-bold text-teal-500">{avatar}</span>
                </div>
              )}
              <button type="button" onClick={() => avatarInputRef.current?.click()}
                className="absolute bottom-0 right-0 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white bg-slate-900 text-white shadow-sm hover:bg-slate-700"
                aria-label="Choose profile photo">
                <Camera size={15} />
              </button>
            </div>

            {avatarFile && (
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left">
                <div className="flex items-center gap-3">
                  {avatarPreview && <img src={avatarPreview} alt="" className="h-12 w-12 rounded-lg object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">{avatarFile.name}</p>
                    <p className="text-xs text-slate-400">{uploadingAvatar ? "Uploading…" : "Ready to upload"}</p>
                  </div>
                  <button type="button" onClick={() => void handleAvatarUpload()} disabled={uploadingAvatar}
                    className="rounded-full p-1 text-emerald-600 hover:bg-emerald-100 disabled:opacity-50">
                    <Check size={14} />
                  </button>
                  <button type="button" onClick={() => { setAvatarFile(null); if (avatarInputRef.current) avatarInputRef.current.value = ""; }}
                    disabled={uploadingAvatar} className="rounded-full p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-50">
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            <p className="text-slate-900 text-lg font-bold">{emp.name}</p>
            <p className="text-slate-500 text-sm mt-0.5">{roleName}</p>
            <p className="text-slate-400 text-xs mt-0.5">{deptName}</p>
            <div className="mt-4 inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-medium px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {statusUi}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100">
              <p className="text-slate-400 text-xs">Employee ID</p>
              <p className="text-slate-700 text-sm font-mono font-semibold mt-0.5">{emp.id}</p>
            </div>
          </div>
        </div>

        {/* ── Right column ── */}
        <div className="lg:col-span-2 space-y-4">

          {/* Personal info */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <User size={16} className="text-teal-500" />
              <h2 className="text-slate-900 font-semibold text-base">Personal Information</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Email – locked */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <Mail size={14} className="text-slate-500" />
                </div>
                <div className="flex-1">
                  <p className="text-slate-400 text-xs flex items-center gap-1">
                    Email <Lock size={10} className="text-slate-300" />
                  </p>
                  <p className="text-slate-700 text-sm font-medium mt-0.5">{emp.email}</p>
                </div>
              </div>

              {/* Phone – editable */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <Phone size={14} className="text-slate-500" />
                </div>
                <div className="flex-1">
                  <p className="text-slate-400 text-xs">Phone</p>
                  {editing === "phone" ? (
                    <div className="flex items-center gap-1 mt-0.5">
                      <input autoFocus value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        className="flex-1 rounded border border-slate-200 px-2 py-1 text-sm text-slate-800 focus:border-teal-400 focus:outline-none" />
                      <button type="button" onClick={() => void saveEdit()} disabled={saving}
                        className="rounded p-1 text-teal-600 hover:bg-teal-50 disabled:opacity-50"><Check size={13} /></button>
                      <button type="button" onClick={() => setEditing(null)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={13} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 mt-0.5">
                      <p className="text-slate-700 text-sm font-medium">{emp.phone || "—"}</p>
                      <button type="button" onClick={() => startEdit("phone")}
                        className="rounded p-1 text-slate-400 hover:text-teal-600"><Pencil size={12} /></button>
                    </div>
                  )}
                </div>
              </div>

              {/* Location – editable */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <MapPin size={14} className="text-slate-500" />
                </div>
                <div className="flex-1">
                  <p className="text-slate-400 text-xs">Location / Address</p>
                  {editing === "location" ? (
                    <div className="flex items-center gap-1 mt-0.5">
                      <input autoFocus value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        className="flex-1 rounded border border-slate-200 px-2 py-1 text-sm text-slate-800 focus:border-teal-400 focus:outline-none" />
                      <button type="button" onClick={() => void saveEdit()} disabled={saving}
                        className="rounded p-1 text-teal-600 hover:bg-teal-50 disabled:opacity-50"><Check size={13} /></button>
                      <button type="button" onClick={() => setEditing(null)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={13} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 mt-0.5">
                      <p className="text-slate-700 text-sm font-medium">{emp.location || "—"}</p>
                      <button type="button" onClick={() => startEdit("location")}
                        className="rounded p-1 text-slate-400 hover:text-teal-600"><Pencil size={12} /></button>
                    </div>
                  )}
                </div>
              </div>

              {/* Role */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <Briefcase size={14} className="text-slate-500" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs">Role</p>
                  <p className="text-slate-700 text-sm font-medium mt-0.5">{roleName}</p>
                </div>
              </div>

              {/* Department */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <Building2 size={14} className="text-slate-500" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs">Department</p>
                  <p className="text-slate-700 text-sm font-medium mt-0.5">{deptName}</p>
                </div>
              </div>

              {/* Join Date – locked */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <Calendar size={14} className="text-slate-500" />
                </div>
                <div>
                  <p className="text-slate-400 text-xs flex items-center gap-1">
                    Join Date <Lock size={10} className="text-slate-300" />
                  </p>
                  <p className="text-slate-700 text-sm font-medium mt-0.5">{joinLabel}</p>
                </div>
              </div>

              {/* Extra onboarding fields – read-only */}
              {[
                { label: "CNIC", value: emp.cnic },
                { label: "Date of Birth", value: emp.dob ? new Date(emp.dob).toLocaleDateString("en-GB") : null },
                { label: "Gender", value: emp.gender },
                { label: "Blood Group", value: emp.bloodGroup },
                { label: "Marital Status", value: emp.maritalStatus },
                { label: "Religion", value: emp.religion },
                { label: "Nationality", value: emp.nationality },
                { label: "Father's / Husband's Name", value: emp.fatherHusbandName },
                { label: "Occupation", value: emp.parentOccupation },
                { label: "Permanent Address", value: emp.permanentAddress },
              ].filter((f) => f.value).map(({ label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                    <Lock size={12} className="text-slate-300" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-xs flex items-center gap-1">{label} <Lock size={10} className="text-slate-300" /></p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5">{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency contact */}
          {(emp.emergencyContactName || emp.emergencyContactNumber) && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Phone size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">Emergency Contact</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { label: "Contact Person", value: emp.emergencyContactName },
                  { label: "Relation", value: emp.emergencyContactRelation },
                  { label: "Contact Number", value: emp.emergencyContactNumber },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-slate-400 text-xs">{label}</p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5">{value ?? "—"}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Education history */}
          {profile.education.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <GraduationCap size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">Education History</h2>
              </div>
              <div className="space-y-3">
                {profile.education.map((edu) => (
                  <div key={edu.id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{edu.degree}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{edu.institution}{edu.specialization ? ` — ${edu.specialization}` : ""}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-slate-500">{yearLabel(edu.from)} – {yearLabel(edu.to)}</p>
                        {edu.gpa != null && <p className="text-xs text-teal-600 font-medium mt-0.5">GPA {edu.gpa}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Employment history */}
          {profile.employment.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <BriefcaseIcon size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">Employment History</h2>
              </div>
              <div className="space-y-3">
                {profile.employment.map((job) => (
                  <div key={job.id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{job.position}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{job.organization}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-slate-500">{yearLabel(job.from)} – {yearLabel(job.to)}</p>
                        {job.duration && <p className="text-xs text-slate-400 mt-0.5">{job.duration}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Onboarding documents */}
          {profile.onboardingDocs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <FileText size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">Submitted Documents</h2>
              </div>
              <div className="space-y-2">
                {profile.onboardingDocs.map((doc) => (
                  <div key={doc.id} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <FileText size={14} className="shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-700">{doc.name}</p>
                      <p className="text-xs text-slate-400">{doc.type}{doc.size ? ` · ${fmtFileSize(doc.size)}` : ""}</p>
                    </div>
                    {doc.fileUrl && (
                      <button type="button" onClick={() => downloadFromUrl(doc.fileUrl!, doc.name)}
                        className="shrink-0 rounded p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50">
                        <Download size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </PageWrapper>
  );
}
