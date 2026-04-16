import { useState } from 'react';
import { Plus, Check, X, CalendarDays } from 'lucide-react';
import { leaveRequests as initialRequests, leaveBalance } from '../data/mockData';
import type { LeaveRequest } from '../types';
import { StatCard, Badge, Avatar, PageHeader, Modal, PageWrapper } from '../components/ui';

const leaveTypes = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Maternity/Paternity'] as const;

export default function Leave() {
  const [requests, setRequests] = useState<LeaveRequest[]>(initialRequests);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ type: 'Annual Leave', startDate: '', endDate: '', reason: '' });

  const pending = requests.filter(r => r.status === 'Pending').length;
  const approved = requests.filter(r => r.status === 'Approved').length;

  function handleApprove(id: string) {
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'Approved' } : r));
  }
  function handleReject(id: string) {
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'Rejected' } : r));
  }

  function handleSubmit() {
    if (!form.startDate || !form.endDate) return;
    const start = new Date(form.startDate);
    const end = new Date(form.endDate);
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
    setRequests(prev => [...prev, {
      id: `l${Date.now()}`, employeeId: 'e1', employeeName: 'John Doe', avatar: 'JD',
      type: form.type as LeaveRequest['type'],
      startDate: start.toLocaleDateString('en-US'),
      endDate: end.toLocaleDateString('en-US'),
      days, reason: form.reason, status: 'Pending',
    }]);
    setForm({ type: 'Annual Leave', startDate: '', endDate: '', reason: '' });
    setShowModal(false);
  }

  return (
    <PageWrapper>
      <PageHeader title="Leave Management" subtitle="Manage leave requests, balances, and accruals">
        <button onClick={() => setShowModal(true)} className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-lg">
          <Plus size={15} /> New Request
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard title="Pending Requests" value={pending} subtitle="Needs attention" subtitleColor="text-amber-600" iconBg="bg-amber-50" icon={<CalendarDays size={18} className="text-amber-600" />} />
        <StatCard title="Approved This Month" value={approved} subtitle="On track" subtitleColor="text-teal-600" iconBg="bg-teal-50" icon={<CalendarDays size={18} className="text-teal-600" />} />
        <StatCard title="On Leave Today" value={1} subtitle="Team coverage: OK" subtitleColor="text-slate-400" iconBg="bg-blue-50" icon={<CalendarDays size={18} className="text-blue-600" />} />
        <StatCard title="Avg Leave Used" value="6.2 days" subtitle="Per employee" subtitleColor="text-slate-400" iconBg="bg-purple-50" icon={<CalendarDays size={18} className="text-purple-600" />} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm">
        <p className="text-slate-800 font-semibold mb-4">Your Leave Balance</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Annual Leave', data: leaveBalance.annualLeave, color: 'bg-teal-500' },
            { label: 'Sick Leave', data: leaveBalance.sickLeave, color: 'bg-blue-500' },
            { label: 'Personal Leave', data: leaveBalance.personalLeave, color: 'bg-purple-500' },
            { label: 'Maternity/Paternity', data: leaveBalance.maternityLeave, color: 'bg-pink-500' },
          ].map(({ label, data, color }) => (
            <div key={label}>
              <p className="text-slate-500 text-sm mb-1">{label}</p>
              <p className="text-slate-900 text-2xl font-bold">{data.total - data.used}</p>
              <p className="text-slate-400 text-xs mb-2">/ {data.total} days</p>
              <div className="w-full bg-slate-100 rounded-full h-1.5">
                <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${((data.total - data.used) / data.total) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Employee', 'Type', 'Duration', 'Days', 'Reason', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {requests.map(req => (
                <tr key={req.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3.5"><Avatar initials={req.avatar} name={req.employeeName} /></td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{req.type}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm whitespace-nowrap">{req.startDate} — {req.endDate}</td>
                  <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">{req.days}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm max-w-[140px] truncate">{req.reason}</td>
                  <td className="px-5 py-3.5"><Badge status={req.status} /></td>
                  <td className="px-5 py-3.5">
                    {req.status === 'Pending' && (
                      <div className="flex items-center gap-2">
                        <button onClick={() => handleApprove(req.id)} className="w-7 h-7 rounded-full bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100 flex items-center justify-center">
                          <Check size={13} />
                        </button>
                        <button onClick={() => handleReject(req.id)} className="w-7 h-7 rounded-full bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex items-center justify-center">
                          <X size={13} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Submit Leave Request">
        <div className="space-y-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Leave Type</label>
            <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500/30">
              {leaveTypes.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-slate-500 text-xs mb-1 block">Start Date</label>
              <input type="date" value={form.startDate} onChange={e => setForm(p => ({ ...p, startDate: e.target.value }))}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30" />
            </div>
            <div>
              <label className="text-slate-500 text-xs mb-1 block">End Date</label>
              <input type="date" value={form.endDate} onChange={e => setForm(p => ({ ...p, endDate: e.target.value }))}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30" />
            </div>
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Reason</label>
            <textarea value={form.reason} onChange={e => setForm(p => ({ ...p, reason: e.target.value }))} rows={3}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 resize-none" />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-5">
          <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700">Cancel</button>
          <button onClick={handleSubmit} className="px-5 py-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium rounded-lg">
            Submit Request
          </button>
        </div>
      </Modal>
    </PageWrapper>
  );
}
