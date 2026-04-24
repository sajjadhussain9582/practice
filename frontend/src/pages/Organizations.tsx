import { useState, useEffect, useCallback } from 'react';
import { Plus, Building2, Users, UserPlus, Edit2 } from 'lucide-react';
import { organizations } from '../lib/api';
import { PageWrapper } from '../components/ui';
import { useAuth } from '../context/useAuth';

interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  plan: string;
  createdAt: string;
  _count: {
    employees: number;
    users: number;
  };
}

export default function Organizations() {
  const { user } = useAuth();
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState<string | null>(null);
  const [orgName, setOrgName] = useState('');
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [assigningHr, setAssigningHr] = useState(false);
  const [hrFormData, setHrFormData] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const selectedOrg = showAssignModal
    ? orgs.find((org) => org.id === showAssignModal) ?? null
    : null;

  const fetchOrganizations = useCallback(async () => {
    try {
      setError('');
      setLoading(true);
      const data = user?.role === 'SUPER_ADMIN'
        ? await organizations.list()
        : await organizations.my();
      setOrgs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    void fetchOrganizations();
  }, [fetchOrganizations]);

  useEffect(() => {
    if (!showAssignModal) return;

    const scrollY = window.scrollY;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyPosition = document.body.style.position;
    const previousBodyTop = document.body.style.top;
    const previousBodyWidth = document.body.style.width;
    const previousBodyLeft = document.body.style.left;
    const previousBodyRight = document.body.style.right;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.position = previousBodyPosition;
      document.body.style.top = previousBodyTop;
      document.body.style.width = previousBodyWidth;
      document.body.style.left = previousBodyLeft;
      document.body.style.right = previousBodyRight;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.scrollTo({ top: scrollY });
    };
  }, [showAssignModal]);

  useEffect(() => {
    if (!error && !success) return;

    const timer = window.setTimeout(() => {
      setError('');
      setSuccess('');
    }, 10000);

    return () => window.clearTimeout(timer);
  }, [error, success]);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!orgName.trim()) {
      setError('Organization name is required');
      return;
    }

    try {
      setCreatingOrg(true);
      const slug = orgName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      await organizations.create({
        name: orgName.trim(),
        slug,
      });
      setSuccess('Organization created successfully!');
      setShowCreateModal(false);
      setOrgName('');
      await fetchOrganizations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleAssignHR(orgId: string) {
    setError('');
    setSuccess('');

    try {
      setAssigningHr(true);
      await organizations.assignHrAdmin(orgId, {
        name: hrFormData.name,
        email: hrFormData.email,
        password: hrFormData.password,
      });
      setSuccess('HR Admin assigned successfully!');
      setShowAssignModal(null);
      setHrFormData({ name: '', email: '', password: '' });
      await fetchOrganizations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign HR Admin');
    } finally {
      setAssigningHr(false);
    }
  }

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex items-center justify-center h-64">
          <p className="text-slate-500">Loading organizations...</p>
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-slate-900 text-2xl font-bold">Organizations</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {user?.role === 'SUPER_ADMIN'
              ? 'Manage all organizations in the system'
              : 'Your organization'}
          </p>
          {user?.org && user.role !== 'SUPER_ADMIN' && (
            <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-100 text-teal-700 text-xs font-medium">
              Active organization: {user.org.name}
            </div>
          )}
        </div>
        {user?.role === 'SUPER_ADMIN' && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm rounded-lg"
          >
            <Plus size={16} />
            Create Organization
          </button>
        )}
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

      {orgs.length === 0 ? (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <Building2 size={48} className="mx-auto text-slate-300 mb-4" />
        <h3 className="text-slate-800 font-semibold text-lg mb-2">No organizations found</h3>
        <p className="text-slate-500 text-sm mb-6">
          {user?.role === 'SUPER_ADMIN'
              ? 'Create your first organization to get started'
              : 'Contact your administrator to get access'}
        </p>
          {user?.role === 'SUPER_ADMIN' && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm rounded-lg"
            >
              <Plus size={16} />
              Create Organization
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {orgs.map((org) => (
            <div
              key={org.id}
              className={`bg-white border rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow ${
                user?.role !== 'SUPER_ADMIN' && user?.orgId === org.id
                  ? 'border-teal-500 ring-1 ring-teal-200'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-slate-800 font-semibold text-lg mb-1">{org.name}</h3>
                  <p className="text-slate-400 text-xs">/{org.slug}</p>
                </div>
                <span
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                    org.plan === 'ENTERPRISE'
                      ? 'bg-purple-100 text-purple-700'
                      : org.plan === 'PRO'
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {org.plan}
                </span>
              </div>

              {org.industry && (
                <p className="text-slate-600 text-sm mb-4">{org.industry}</p>
              )}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <Users size={14} className="text-teal-600" />
                    <span className="text-slate-500 text-xs">Employees</span>
                  </div>
                  <p className="text-slate-800 font-bold text-lg">{org._count.employees}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <UserPlus size={14} className="text-blue-600" />
                    <span className="text-slate-500 text-xs">HR Admins</span>
                  </div>
                  <p className="text-slate-800 font-bold text-lg">{org._count.users}</p>
                </div>
              </div>

              {user?.role === 'SUPER_ADMIN' && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowAssignModal(org.id)}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-teal-50 hover:bg-teal-100 text-teal-700 text-sm font-medium rounded-lg"
                  >
                    <UserPlus size={14} />
                    Invite HR
                  </button>
                  <button className="flex items-center justify-center gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-medium rounded-lg">
                    <Edit2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Organization Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 sm:p-6">
          <div className="flex min-h-[calc(100dvh-2rem)] items-start justify-center sm:items-center">
          <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-white p-6">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Create Organization</h2>
            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label className="block text-slate-600 text-sm font-medium mb-1.5">
                  Organization Name
                </label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                  placeholder="Acme Corporation"
                  required
                  disabled={creatingOrg}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setOrgName('');
                  }}
                  disabled={creatingOrg}
                  className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-sm rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingOrg}
                  className="flex-1 px-4 py-2.5 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg"
                >
                  {creatingOrg ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
          </div>
        </div>
      )}

      {/* Assign HR Admin Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <button
            type="button"
            aria-label="Close invite drawer"
            onClick={() => {
              setShowAssignModal(null);
              setHrFormData({ name: '', email: '', password: '' });
            }}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
          />
          <div className="absolute right-0 inset-y-0 h-dvh w-full max-w-xl bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-6 border-b border-slate-200 bg-gradient-to-r from-teal-50 via-white to-white">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-teal-600 mb-2">Invite HR Admin</p>
                  <h2 className="text-2xl font-bold text-slate-900">Add a team member</h2>
                  <p className="text-slate-500 text-sm mt-2 max-w-md">
                    Give this person access to the selected organization. They will log in with a temporary password and change it on first sign-in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAssignModal(null);
                    setHrFormData({ name: '', email: '', password: '' });
                  }}
                  className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-500 text-xl leading-none shadow-sm"
                >
                  ×
                </button>
              </div>
              {selectedOrg && (
                <div className="mt-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-100 text-teal-700 text-xs font-medium">
                  Inviting HR for: {selectedOrg.name}
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAssignHR(showAssignModal);
                }}
                className="flex h-full min-h-full flex-col"
              >
                <div className="flex-1 space-y-4">
                  <div>
                    <label className="block text-slate-600 text-sm font-medium mb-1.5">Name *</label>
                    <input
                      type="text"
                      value={hrFormData.name}
                      onChange={(e) => setHrFormData({ ...hrFormData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                      placeholder="John Doe"
                      required
                      disabled={assigningHr}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 text-sm font-medium mb-1.5">Email *</label>
                    <input
                      type="email"
                      value={hrFormData.email}
                      onChange={(e) => setHrFormData({ ...hrFormData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                      placeholder="john@company.com"
                      required
                      disabled={assigningHr}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 text-sm font-medium mb-1.5">
                      Temporary Password *
                    </label>
                    <input
                      type="password"
                      value={hrFormData.password}
                      onChange={(e) => setHrFormData({ ...hrFormData, password: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                      placeholder="Min 8 characters"
                      minLength={8}
                      required
                      disabled={assigningHr}
                    />
                    <p className="text-slate-400 text-xs mt-1">
                      They can log in once with this password and will be prompted to change it immediately.
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex gap-3 pt-8 border-t border-slate-200 bg-white mt-8">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAssignModal(null);
                      setHrFormData({ name: '', email: '', password: '' });
                    }}
                    disabled={assigningHr}
                    className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 font-medium text-sm rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assigningHr}
                    className="flex-1 px-4 py-3 bg-teal-500 hover:bg-teal-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl shadow-sm"
                  >
                    {assigningHr ? 'Sending...' : 'Send Invite'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
