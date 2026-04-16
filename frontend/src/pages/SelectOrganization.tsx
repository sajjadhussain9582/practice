import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Plus, ArrowRight, Loader2 } from 'lucide-react';
import { organizations } from '../lib/api';
import { useAuth } from '../context/useAuth';

interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  plan: string;
  _count: {
    employees: number;
    users: number;
  };
}

export default function SelectOrganization() {
  const { user, selectOrganization } = useAuth();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchOrganizations();
  }, []);

  async function fetchOrganizations() {
    try {
      setError('');
      setLoading(true);
      const data =
        user?.role === 'SUPER_ADMIN' ? await organizations.list() : await organizations.my();
      setOrgs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!orgName.trim()) return;

    setError('');
    setCreating(true);

    try {
      const slug = orgName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      await organizations.create({
        name: orgName.trim(),
        slug,
      });
      
      await fetchOrganizations();
      setShowCreateForm(false);
      setOrgName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization');
    } finally {
      setCreating(false);
    }
  }

  async function handleSelectOrganization(org: Organization) {
    try {
      setError('');
      await selectOrganization(org.id);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select organization');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={40} className="mx-auto text-teal-500 animate-spin mb-4" />
          <p className="text-slate-600">Loading organizations...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500 flex items-center justify-center">
              <Building2 size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-slate-900 font-bold text-lg">TeamOps</h1>
              <p className="text-slate-500 text-xs">HR Management System</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-slate-800 text-sm font-medium">{user?.name}</p>
              <p className="text-slate-500 text-xs">{user?.email}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-teal-500/20 border border-teal-500/30 flex items-center justify-center">
              <span className="text-teal-600 text-sm font-bold">
                {user?.name?.split(' ').map(n => n[0]).join('').slice(0, 2) ?? 'U'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="text-center mb-10">
          <h2 className="text-slate-900 text-3xl font-bold mb-3">
            {orgs.length === 0 ? 'No organizations found' : 'Select an Organization'}
          </h2>
          <p className="text-slate-500 text-lg">
            {orgs.length === 0
              ? user?.role === 'SUPER_ADMIN'
                ? 'Create your first organization to continue'
                : 'Ask a super admin to assign you to an organization'
              : user?.role === 'SUPER_ADMIN'
                ? 'Choose an organization to continue or create a new one'
                : 'Choose your organization to continue'}
          </p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg max-w-2xl mx-auto">
            {error}
          </div>
        )}

        {/* Create Organization Form */}
        {user?.role === 'SUPER_ADMIN' && (orgs.length === 0 || showCreateForm) ? (
          <div className="max-w-md mx-auto mb-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-slate-800 font-semibold text-lg mb-4">
                {orgs.length === 0 ? 'Create Your First Organization' : 'Create New Organization'}
              </h3>
              <form onSubmit={handleCreateOrg}>
                <div className="mb-4">
                  <label className="block text-slate-600 text-sm font-medium mb-2">
                    Organization Name
                  </label>
                  <input
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
                    placeholder="Acme Corporation"
                    required
                    disabled={creating}
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating || !orgName.trim()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-teal-500 hover:bg-teal-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg"
                >
                  {creating ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus size={16} />
                      Create Organization
                    </>
                  )}
                </button>
              </form>
              {orgs.length > 0 && (
                <button
                  onClick={() => {
                    setShowCreateForm(false);
                    setOrgName('');
                  }}
                  className="w-full mt-3 px-4 py-2.5 text-slate-600 text-sm font-medium hover:text-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* Organization List */}
        {orgs.length > 0 && !showCreateForm && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {orgs.map((org) => (
              <button
                key={org.id}
                onClick={() => handleSelectOrganization(org)}
                className="bg-white border-2 border-slate-200 hover:border-teal-500 rounded-xl p-6 shadow-sm hover:shadow-md transition-all text-left group"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 rounded-lg bg-teal-500/10 flex items-center justify-center group-hover:bg-teal-500/20 transition-colors">
                    <Building2 size={24} className="text-teal-600" />
                  </div>
                  <ArrowRight size={20} className="text-slate-300 group-hover:text-teal-500 transition-colors" />
                </div>
                <h3 className="text-slate-800 font-semibold text-lg mb-1 group-hover:text-teal-600 transition-colors">
                  {org.name}
                </h3>
                <p className="text-slate-400 text-xs mb-4">/{org.slug}</p>
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span>{org._count.employees} employees</span>
                  <span>•</span>
                  <span>{org._count.users} admins</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Create New Button */}
        {user?.role === 'SUPER_ADMIN' && orgs.length > 0 && !showCreateForm && (
          <div className="text-center">
            <button
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white border-2 border-dashed border-slate-300 hover:border-teal-500 text-slate-600 hover:text-teal-600 font-medium text-sm rounded-lg transition-all"
            >
              <Plus size={16} />
              Create New Organization
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
