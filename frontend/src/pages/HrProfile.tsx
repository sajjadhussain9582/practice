import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, Mail, MapPin, Phone, User, X } from "lucide-react";
import { PageHeader, PageWrapper } from "../components/ui";
import { useAuth } from "../context/useAuth";
import { employees, type EmployeeRecord } from "../lib/api";
import { useToast } from "../components/Toast";

export default function HrProfile() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<EmployeeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", location: "" });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "HR_ADMIN" || !user.employeeId) {
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const data = await employees.get(user.employeeId);
      setProfile(data);
      setForm({
        name: data.name,
        phone: data.phone ?? "",
        location: data.location ?? "",
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.employeeId, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }

    const objectUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile]);

  async function handleSaveProfile() {
    if (!profile) return;

    if (!form.name.trim()) {
      toast("Name is required.", "error");
      return;
    }

    try {
      setSaving(true);
      const updated = await employees.update(profile.id, {
        name: form.name.trim(),
        phone: form.phone.trim() || undefined,
        location: form.location.trim() || undefined,
      });
      setProfile(updated);
      toast("Profile updated.", "success");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Failed to update profile",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadAvatar() {
    if (!profile || !avatarFile) return;

    try {
      setSaving(true);
      const updated = await employees.uploadAvatar(profile.id, avatarFile);
      setProfile(updated);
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
      setSaving(false);
    }
  }

  if (!isAuthenticated || user?.role !== "HR_ADMIN") {
    return (
      <PageWrapper>
        <PageHeader
          title="My Profile"
          subtitle="Sign in as HR Admin to manage your profile."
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
        <PageHeader title="My Profile" subtitle="Edit your HR admin details" />
        <p className="text-sm text-slate-500">Loading profile...</p>
      </PageWrapper>
    );
  }

  if (error || !profile) {
    return (
      <PageWrapper>
        <PageHeader title="My Profile" subtitle="Edit your HR admin details" />
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error ?? "Unable to load profile"}
        </div>
      </PageWrapper>
    );
  }

  const avatarSrc = avatarPreview ?? profile.avatarUrl ?? null;
  const initials =
    profile.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "HR";

  return (
    <PageWrapper>
      <PageHeader title="My Profile" subtitle="Edit your HR admin details" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm lg:col-span-1">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => setAvatarFile(event.target.files?.[0] ?? null)}
          />

          <div className="relative mx-auto mb-4 h-24 w-24">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={profile.name}
                className="h-24 w-24 rounded-full border-2 border-teal-400/30 object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-teal-400/30 bg-teal-500/10">
                <span className="text-2xl font-bold text-teal-500">
                  {initials}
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
            <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-700">
                    {avatarFile.name}
                  </p>
                  <p className="text-xs text-slate-400">Ready to upload</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUploadAvatar()}
                  disabled={saving}
                  className="rounded-full p-1 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 disabled:opacity-50"
                  aria-label="Upload selected avatar"
                >
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAvatarFile(null);
                    if (avatarInputRef.current) {
                      avatarInputRef.current.value = "";
                    }
                  }}
                  disabled={saving}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50"
                  aria-label="Remove selected avatar"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          <p className="text-slate-900 text-lg font-bold text-center">
            {profile.name}
          </p>
          <p className="text-slate-500 text-sm text-center mt-0.5">HR Admin</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <User size={16} className="text-teal-500" />
            <h2 className="text-slate-900 font-semibold text-base">
              Profile Information
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-slate-600 text-xs font-medium mb-1">
                Full Name
              </label>
              <input
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
            <div>
              <label className="block text-slate-600 text-xs font-medium mb-1">
                Email
              </label>
              <div className="w-full px-3 py-2 bg-slate-100 border border-slate-200 text-slate-600 text-sm rounded-lg inline-flex items-center gap-2">
                <Mail size={14} />
                {profile.email}
              </div>
            </div>
            <div>
              <label className="block text-slate-600 text-xs font-medium mb-1">
                Phone
              </label>
              <div className="relative">
                <Phone
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={form.phone}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, phone: event.target.value }))
                  }
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 text-xs font-medium mb-1">
                Location
              </label>
              <div className="relative">
                <MapPin
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={form.location}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      location: event.target.value,
                    }))
                  }
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => void handleSaveProfile()}
              disabled={saving}
              className="px-5 py-2 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
