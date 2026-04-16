import { useState } from 'react';
import { Plus, CalendarDays } from 'lucide-react';
import { PageWrapper, PageHeader, Badge, Modal } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { leaveRequests, leaveBalance } from '../../data/mockData';
import type { LeaveRequest } from '../../types';

const leaveTypes: LeaveRequest['type'][] = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Maternity/Paternity'];

export default function EmpLeave() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? 'e1';

  const [requests, setRequests] = useState<LeaveRequest[]>(
    leaveRequests.filter(l => l.employeeId === employeeId)
  );
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<{ type: LeaveRequest['type']; startDate: string; endDate: string; reason: string }>({ type: 'Annual Leave', startDate: '', endDate: '', reason: '' });
  const [submitted, setSubmitted] = useState(false);

  function calcDays(start: string, end: string) {
    if (!start || !end) return 0;
    const diff = (new Date(end).getTime() - new Date(start).getTime()) / 86400000;
    return Math.max(1, Math.round(diff) + 1);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const days = calcDays(form.startDate, form.endDate);
    const newReq: LeaveRequest = {
      id: `l${Date.now()}`,
      employeeId,
      employeeName: user?.name ?? 'Sarah Chen',
      avatar: 'SC',
      type: form.type,
      startDate: form.startDate,
      endDate: form.endDate,
      days,
      reason: form.reason,
      status: 'Pending',
    };
    setRequests(prev => [newReq, ...prev]);
    setShowModal(false);
    setSubmitted(true);
    setForm({ type: 'Annual Leave', startDate: '', endDate: '', reason: '' });
    setTimeout(() => setSubmitted(false), 3000);
  }

  const balances = [
    { label: 'Annual Leave', used: leaveBalance.annualLeave.used, total: leaveBalance.annualLeave.total, color: 'bg-teal-500' },
    { label: 'Sick Leave', used: leaveBalance.sickLeave.used, total: leaveBalance.sickLeave.total, color: 'bg-blue-500' },
    { label: 'Personal Leave', used: leaveBalance.personalLeave.used, total: leaveBalance.personalLeave.total, color: 'bg-purple-500' },
    { label: 'Maternity / Paternity', used: leaveBalance.maternityLeave.used, total: leaveBalance.maternityLeave.total, color: 'bg-pink-500' },
  ];

  return (
    <PageWrapper>
      <PageHeader title="My Leave" subtitle="Apply for leave and track your balances">
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          <Plus size={15} />
          New Request
        </button>
      </PageHeader>

      {submitted && (
        <div className="mb-4 flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm px-4 py-3 rounded-lg">
          <CalendarDays size={15} />
          Leave request submitted successfully! Awaiting approval.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {balances.map(b => (
          <div key={b.label} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <p className="text-slate-500 text-xs mb-1">{b.label}</p>
            <p className="text-slate-900 text-2xl font-bold mb-2">{b.total - b.used} <span className="text-slate-400 text-sm font-normal">days left</span></p>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${b.color}`}
                style={{ width: `${Math.round((b.used / b.total) * 100)}%` }}
              />
            </div>
            <p className="text-slate-400 text-xs mt-1.5">{b.used} used of {b.total}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-slate-900 font-semibold text-base">My Leave Requests</h2>
        </div>
        {requests.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <CalendarDays size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">No leave requests yet</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {requests.map(r => (
              <div key={r.id} className="px-5 py-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-slate-800 font-medium text-sm">{r.type}</p>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {r.startDate} — {r.endDate} &middot; {r.days} day{r.days !== 1 ? 's' : ''}
                  </p>
                  {r.reason && <p className="text-slate-500 text-xs mt-0.5 italic">"{r.reason}"</p>}
                </div>
                <Badge status={r.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="New Leave Request">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">Leave Type</label>
            <select
              value={form.type}
              onChange={e => setForm(p => ({ ...p, type: e.target.value as LeaveRequest['type'] }))}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              {leaveTypes.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">Start Date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={e => setForm(p => ({ ...p, startDate: e.target.value }))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
            <div>
              <label className="block text-slate-600 text-sm font-medium mb-1.5">End Date</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={e => setForm(p => ({ ...p, endDate: e.target.value }))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
          </div>
          {form.startDate && form.endDate && (
            <p className="text-teal-600 text-xs font-medium">
              Duration: {calcDays(form.startDate, form.endDate)} day(s)
            </p>
          )}
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">Reason <span className="text-slate-400">(optional)</span></label>
            <textarea
              rows={3}
              value={form.reason}
              onChange={e => setForm(p => ({ ...p, reason: e.target.value }))}
              placeholder="Briefly describe the reason..."
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Submit Request
            </button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
