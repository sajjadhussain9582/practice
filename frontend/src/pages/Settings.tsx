import { useEffect, useRef, useState } from "react";
import { Camera, Check, X } from "lucide-react";
import { PageWrapper } from "../components/ui";
import { employees, type EmployeeRecord } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useToast } from "../components/Toast";

const toggles = [
  {
    key: "emailNotifications",
    label: "Email notifications for leave approvals",
  },
  { key: "overtimeAlerts", label: "Overtime alerts to managers" },
  { key: "payrollReminders", label: "Payroll processing reminders" },
  { key: "weeklyAttendance", label: "Weekly attendance summary" },
  { key: "attritionAlerts", label: "Attrition risk alerts" },
];

const securityToggles = [
  { key: "twoFactor", label: "Two-factor authentication" },
  { key: "sessionTimeout", label: "Session timeout (30 minutes)" },
  { key: "ipWhitelisting", label: "IP whitelisting" },
  { key: "encryptPii", label: "Encrypt PII at rest" },
];

function ToggleSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className={`relative w-10 h-5 rounded-full shrink-0 ${on ? "bg-teal-500" : "bg-slate-200"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm ${on ? "translate-x-5" : "translate-x-0"}`}
        style={{ transition: "transform 0.2s" }}
      />
    </button>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const toast = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [company, setCompany] = useState({
    name: "Acme Corporation",
    timezone: "America/New_York (UTC-5)",
    workWeek: "Monday - Friday",
  });
  const [notifState, setNotifState] = useState<Record<string, boolean>>({
    emailNotifications: true,
    overtimeAlerts: true,
    payrollReminders: true,
    weeklyAttendance: false,
    attritionAlerts: true,
  });
  const [secState, setSecState] = useState<Record<string, boolean>>({
    twoFactor: true,
    sessionTimeout: true,
    ipWhitelisting: false,
    encryptPii: true,
  });
  const [saved, setSaved] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profile, setProfile] = useState({ name: "", phone: "", location: "" });
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileAvatarFile, setProfileAvatarFile] = useState<File | null>(null);
  const [profileAvatarPreview, setProfileAvatarPreview] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!profileAvatarFile) {
      setProfileAvatarPreview(null);
      return;
    }

    const objectUrl = URL.createObjectURL(profileAvatarFile);
    setProfileAvatarPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [profileAvatarFile]);

  useEffect(() => {
    if (user?.role !== "HR_ADMIN" || !user.employeeId) {
      return;
    }

    let cancelled = false;
    const loadProfile = async () => {
      try {
        setProfileLoading(true);
        const data = (await employees.get(user.employeeId!)) as EmployeeRecord;
        if (cancelled) return;
        setProfile({
          name: data.name,
          phone: data.phone ?? "",
          location: data.location ?? "",
        });
        setProfileAvatarUrl(data.avatarUrl ?? null);
      } catch (err) {
        if (!cancelled) {
          toast(
            err instanceof Error ? err.message : "Failed to load your profile",
            "error",
          );
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [toast, user?.employeeId, user?.role]);

  async function handleProfileSave() {
    if (user?.role !== "HR_ADMIN" || !user.employeeId) {
      return;
    }

    if (!profile.name.trim()) {
      toast("Name is required.", "error");
      return;
    }

    try {
      setProfileSaving(true);
      const updated = await employees.update(user.employeeId, {
        name: profile.name.trim(),
        phone: profile.phone.trim() || undefined,
        location: profile.location.trim() || undefined,
      });
      setProfileAvatarUrl(updated.avatarUrl ?? null);
      toast("Profile updated.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update profile",
        "error",
      );
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAvatarUpload() {
    if (user?.role !== "HR_ADMIN" || !user.employeeId || !profileAvatarFile) {
      return;
    }

    try {
      setProfileSaving(true);
      const updated = await employees.uploadAvatar(
        user.employeeId,
        profileAvatarFile,
      );
      setProfileAvatarUrl(updated.avatarUrl ?? null);
      setProfileAvatarFile(null);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = "";
      }
      toast("Profile photo updated.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update profile photo",
        "error",
      );
    } finally {
      setProfileSaving(false);
    }
  }

  const profileInitials =
    profile.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "HR";
  const profileAvatarSrc = profileAvatarPreview ?? profileAvatarUrl;

  function handleSave() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Configure system preferences, security, and notifications
        </p>
      </div>

      {user?.role === "HR_ADMIN" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="text-slate-800 font-semibold text-sm">My Profile</p>
              <p className="text-slate-400 text-xs">
                Update your own HR admin profile details
              </p>
            </div>
          </div>

          {!user.employeeId ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Your HR admin account is not linked to an employee record yet.
            </div>
          ) : profileLoading ? (
            <p className="text-sm text-slate-500">Loading profile...</p>
          ) : (
            <>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) =>
                  setProfileAvatarFile(event.target.files?.[0] ?? null)
                }
              />
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-3">
                  {profileAvatarSrc ? (
                    <img
                      src={profileAvatarSrc}
                      alt={profile.name}
                      className="h-14 w-14 rounded-full border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700">
                      {profileInitials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-700">
                      Profile photo
                    </p>
                    <p className="text-xs text-slate-400">
                      {profileAvatarFile
                        ? profileAvatarFile.name
                        : "Choose image, then use check to upload"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-teal-300 hover:text-teal-700"
                  >
                    <Camera size={13} />
                    {profileAvatarFile || profileAvatarUrl
                      ? "Change"
                      : "Upload"}
                  </button>
                  {profileAvatarFile && (
                    <button
                      type="button"
                      onClick={() => void handleAvatarUpload()}
                      disabled={profileSaving}
                      className="rounded-full p-1 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="Upload selected avatar"
                    >
                      <Check size={14} />
                    </button>
                  )}
                  {profileAvatarFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileAvatarFile(null);
                        if (avatarInputRef.current) {
                          avatarInputRef.current.value = "";
                        }
                      }}
                      disabled={profileSaving}
                      className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="Remove selected avatar"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {profileAvatarFile && (
                  <p className="mt-2 text-xs text-slate-400">
                    {profileSaving
                      ? "Uploading..."
                      : "Use check to upload or cross to cancel"}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-500 text-xs mb-1 block">
                    Full Name
                  </label>
                  <input
                    value={profile.name}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
                <div>
                  <label className="text-slate-500 text-xs mb-1 block">
                    Phone
                  </label>
                  <input
                    value={profile.phone}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-slate-500 text-xs mb-1 block">
                    Location
                  </label>
                  <input
                    value={profile.location}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, location: e.target.value }))
                    }
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleProfileSave()}
                  disabled={profileSaving}
                  className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
                >
                  {profileSaving ? "Saving..." : "Save My Profile"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
            <span className="text-teal-600 text-sm">🏢</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">Organization</p>
            <p className="text-slate-400 text-xs">
              Company name, timezone, and basic settings
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {[
            { label: "Company Name", key: "name" },
            { label: "Timezone", key: "timezone" },
            { label: "Work Week", key: "workWeek" },
          ].map(({ label, key }) => (
            <div
              key={key}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <label className="text-slate-500 text-sm">{label}</label>
              <input
                value={company[key as keyof typeof company]}
                onChange={(e) =>
                  setCompany((p) => ({ ...p, [key]: e.target.value }))
                }
                className="bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
            <span className="text-blue-600 text-sm">🔔</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">
              Notifications
            </p>
            <p className="text-slate-400 text-xs">
              Configure system alerts and email notifications
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {toggles.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-slate-600 text-sm">{label}</span>
              <ToggleSwitch
                on={notifState[key]}
                onToggle={() =>
                  setNotifState((p) => ({ ...p, [key]: !p[key] }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center shrink-0">
            <span className="text-amber-600 text-sm">🔒</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">Security</p>
            <p className="text-slate-400 text-xs">
              Authentication and data protection settings
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {securityToggles.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-slate-600 text-sm">{label}</span>
              <ToggleSwitch
                on={secState[key]}
                onToggle={() => setSecState((p) => ({ ...p, [key]: !p[key] }))}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          className="px-6 py-2.5 text-sm font-medium rounded-lg bg-teal-500 hover:bg-teal-600 text-white"
        >
          {saved ? "✓ Saved!" : "Save Changes"}
        </button>
      </div>
    </PageWrapper>
  );
}
