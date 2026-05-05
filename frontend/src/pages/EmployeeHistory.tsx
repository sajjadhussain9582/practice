import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { employees as employeeApi, type EmployeeHistoryResponse } from '../lib/api';
import { Badge, PageWrapper } from '../components/ui';

type Tab = 'attendance' | 'leave' | 'payroll';

const statusLabel: Record<'ACTIVE' | 'INACTIVE' | 'ON_LEAVE', 'Active' | 'Inactive' | 'On Leave'> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ON_LEAVE: 'On Leave',
};

const attendanceStatusColor: Record<string, string> = {
  PRESENT: 'text-teal-700 bg-teal-50',
  LATE: 'text-amber-700 bg-amber-50',
  ABSENT: 'text-red-700 bg-red-50',
  HALF_DAY: 'text-violet-700 bg-violet-50',
};

const leaveStatusColor: Record<string, string> = {
  PENDING: 'text-amber-700 bg-amber-50',
  APPROVED: 'text-teal-700 bg-teal-50',
  REJECTED: 'text-red-700 bg-red-50',
};

const payrollStatusColor: Record<string, string> = {
  PENDING: 'text-amber-700 bg-amber-50',
  PROCESSED: 'text-teal-700 bg-teal-50',
  FAILED: 'text-red-700 bg-red-50',
};

function fmt(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtLeaveType(type: string): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function StatusPill({ label, colorClass }: { label: string; colorClass: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${colorClass}`}>
      {label}
    </span>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
        active
          ? 'bg-teal-500 text-white shadow-sm'
          : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

export default function EmployeeHistory() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<EmployeeHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('attendance');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError('');
    employeeApi
      .history(id)
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex items-center justify-center py-24 text-slate-400 text-sm">
          Loading employee history...
        </div>
      </PageWrapper>
    );
  }

  if (error) {
    return (
      <PageWrapper>
        <div className="rounded-xl bg-red-50 border border-red-200 px-5 py-4 text-red-700 text-sm">
          {error}
        </div>
      </PageWrapper>
    );
  }

  if (!data) return null;

  const { employee, attendance, leave, payroll, leaveBalance } = data;

  return (
    <PageWrapper>
      {/* Back button */}
      <button
        onClick={() => navigate('/employees')}
        className="mb-5 flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft size={14} /> Back to Employees
      </button>

      {/* Header card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-teal-100 flex items-center justify-center flex-shrink-0 text-teal-700 text-xl font-bold">
            {employee.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900">{employee.name}</h1>
              <Badge status={statusLabel[employee.status]} />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">{employee.role} &middot; {employee.department}</p>
            <p className="text-xs text-slate-400 mt-1">
              Joined {fmtDate(employee.joinDate)} &middot; {employee.email}
            </p>
          </div>
        </div>
      </div>

      {/* Leave balance summary */}
      {leaveBalance && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">Leave Balance</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {(
              [
                { label: 'Annual', used: leaveBalance.annualLeaveUsed, total: leaveBalance.annualLeaveTotal },
                { label: 'Sick', used: leaveBalance.sickLeaveUsed, total: leaveBalance.sickLeaveTotal },
                { label: 'Personal', used: leaveBalance.personalLeaveUsed, total: leaveBalance.personalLeaveTotal },
                { label: 'Maternity / Paternity', used: leaveBalance.maternityLeaveUsed, total: leaveBalance.maternityLeaveTotal },
              ] as const
            ).map(({ label, used, total }) => (
              <div key={label} className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-1">{label}</p>
                <p className="text-sm font-semibold text-slate-800">{used} / {total} days</p>
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-500"
                    style={{ width: `${total > 0 ? Math.min(100, (used / total) * 100) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <TabButton active={tab === 'attendance'} onClick={() => setTab('attendance')}>
          Attendance ({attendance.length})
        </TabButton>
        <TabButton active={tab === 'leave'} onClick={() => setTab('leave')}>
          Leave ({leave.length})
        </TabButton>
        <TabButton active={tab === 'payroll'} onClick={() => setTab('payroll')}>
          Payroll ({payroll.length})
        </TabButton>
      </div>

      {/* Attendance tab */}
      {tab === 'attendance' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {attendance.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">No attendance records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-225">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {['Date', 'Clock In', 'Clock Out', 'Gross', 'Break', 'Net', 'Status', 'Overtime', 'Notes', 'HR Edited'].map(h => (
                      <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {attendance.map(r => (
                    <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-700">{fmtDate(r.date)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmt(r.clockIn)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmt(r.clockOut)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{r.grossHours != null ? `${r.grossHours}h` : '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{r.breakHours > 0 ? `${r.breakHours}h` : '—'}</td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{r.hours != null ? `${r.hours}h` : '—'}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={r.status} colorClass={attendanceStatusColor[r.status] ?? 'text-slate-600 bg-slate-100'} />
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{r.overtime > 0 ? `${r.overtime}h` : '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-[180px] truncate">{r.notes ?? '—'}</td>
                      <td className="px-4 py-3 text-sm">
                        {r.editedByHr ? (
                          <span className="text-amber-600 font-medium text-xs">Yes</span>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Leave tab */}
      {tab === 'leave' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {leave.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">No leave requests found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {['Type', 'From', 'To', 'Days', 'Status', 'Reason', 'Review Note'].map(h => (
                      <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {leave.map(l => (
                    <tr key={l.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-700">{fmtLeaveType(l.type)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmtDate(l.startDate)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{fmtDate(l.endDate)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{l.days}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={l.status} colorClass={leaveStatusColor[l.status] ?? 'text-slate-600 bg-slate-100'} />
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-[180px] truncate">{l.reason ?? '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-[180px] truncate">{l.reviewNote ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payroll tab */}
      {tab === 'payroll' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {payroll.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">No payroll records found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {['Month', 'Base Salary', 'Net Pay', 'Status'].map(h => (
                      <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payroll.map(p => (
                    <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-700">{p.month}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">${Number(p.baseSalary).toLocaleString()}</td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-800">${Number(p.netPay).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <StatusPill label={p.status} colorClass={payrollStatusColor[p.status] ?? 'text-slate-600 bg-slate-100'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </PageWrapper>
  );
}
