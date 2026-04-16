import { useState } from 'react';
import { User, Mail, Phone, MapPin, Briefcase, Building2, Calendar, CreditCard, CheckCircle2 } from 'lucide-react';
import { PageWrapper, PageHeader } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { employees } from '../../data/mockData';

export default function EmpProfile() {
  const { user } = useAuth();
  const emp = employees.find(e => e.id === user?.employeeId) ?? employees[0];

  const [bankForm, setBankForm] = useState({
    accountName: emp.name,
    accountNumber: '•••• •••• 4521',
    bankName: 'Chase Bank',
    routingNumber: '•••• 0123',
  });
  const [editingBank, setEditingBank] = useState(false);
  const [bankSaved, setBankSaved] = useState(false);

  function handleBankSave(e: React.FormEvent) {
    e.preventDefault();
    setEditingBank(false);
    setBankSaved(true);
    setTimeout(() => setBankSaved(false), 3000);
  }

  const infoFields = [
    { icon: Mail, label: 'Email', value: emp.email },
    { icon: Phone, label: 'Phone', value: emp.phone },
    { icon: MapPin, label: 'Location', value: emp.location },
    { icon: Briefcase, label: 'Role', value: emp.role },
    { icon: Building2, label: 'Department', value: emp.department },
    { icon: Calendar, label: 'Join Date', value: emp.joinDate },
  ];

  return (
    <PageWrapper>
      <PageHeader title="My Profile" subtitle="View your personal and employment information" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
            <div className="w-20 h-20 rounded-full bg-teal-500/10 border-2 border-teal-400/30 flex items-center justify-center mx-auto mb-4">
              <span className="text-teal-500 text-2xl font-bold">{emp.avatar}</span>
            </div>
            <p className="text-slate-900 text-lg font-bold">{emp.name}</p>
            <p className="text-slate-500 text-sm mt-0.5">{emp.role}</p>
            <p className="text-slate-400 text-xs mt-0.5">{emp.department}</p>
            <div className="mt-4 inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-medium px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {emp.status}
            </div>
            <div className="mt-5 pt-4 border-t border-slate-100">
              <p className="text-slate-400 text-xs">Employee ID</p>
              <p className="text-slate-700 text-sm font-mono font-semibold mt-0.5">{emp.id.toUpperCase()}</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <User size={16} className="text-teal-500" />
              <h2 className="text-slate-900 font-semibold text-base">Personal Information</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {infoFields.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                    <Icon size={14} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-xs">{label}</p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5">{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CreditCard size={16} className="text-teal-500" />
                <h2 className="text-slate-900 font-semibold text-base">Bank Information</h2>
              </div>
              {!editingBank && (
                <button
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
                Bank information updated successfully.
              </div>
            )}

            {editingBank ? (
              <form onSubmit={handleBankSave} className="space-y-3">
                {[
                  { label: 'Account Name', key: 'accountName' },
                  { label: 'Account Number', key: 'accountNumber' },
                  { label: 'Bank Name', key: 'bankName' },
                  { label: 'Routing Number', key: 'routingNumber' },
                ].map(({ label, key }) => (
                  <div key={key}>
                    <label className="block text-slate-600 text-xs font-medium mb-1">{label}</label>
                    <input
                      type="text"
                      value={bankForm[key as keyof typeof bankForm]}
                      onChange={e => setBankForm(p => ({ ...p, [key]: e.target.value }))}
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
                  { label: 'Account Name', value: bankForm.accountName },
                  { label: 'Account Number', value: bankForm.accountNumber },
                  { label: 'Bank Name', value: bankForm.bankName },
                  { label: 'Routing Number', value: bankForm.routingNumber },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-slate-400 text-xs">{label}</p>
                    <p className="text-slate-700 text-sm font-medium mt-0.5 font-mono">{value}</p>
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
