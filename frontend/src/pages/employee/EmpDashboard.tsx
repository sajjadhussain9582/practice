import { useState } from 'react';
import { Clock, CalendarDays, DollarSign, FileText, TrendingUp, CheckCircle2, AlertCircle } from 'lucide-react';
import { PageWrapper, StatCard } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { employees, attendanceRecords, payrollRecords, leaveBalance, leaveRequests } from '../../data/mockData';

export default function EmpDashboard() {
  const { user } = useAuth();
  const emp = employees.find(e => e.id === user?.employeeId) ?? employees[0];
  const todayRecord = attendanceRecords.find(r => r.employeeId === emp.id);
  const latestPayroll = payrollRecords.find(p => p.employeeId === emp.id);
  const myLeaves = leaveRequests.filter(l => l.employeeId === emp.id);
  const pendingLeaves = myLeaves.filter(l => l.status === 'Pending').length;

  const [clockedIn, setClockedIn] = useState(!!todayRecord?.clockIn);
  const [clockTime, setClockTime] = useState<string | null>(todayRecord?.clockIn ?? null);

  function handleClock() {
    if (!clockedIn) {
      const now = new Date();
      const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setClockTime(t);
      setClockedIn(true);
    } else {
      setClockedIn(false);
    }
  }

  const recentActivity = [
    { icon: CheckCircle2, color: 'text-emerald-500', text: 'Leave request approved — Annual Leave Apr 14–18', time: '2 days ago' },
    { icon: DollarSign, color: 'text-teal-500', text: `Payslip for ${latestPayroll?.month ?? 'April 2026'} is available`, time: '5 days ago' },
    { icon: FileText, color: 'text-blue-500', text: 'Performance Review Q1 2026 document uploaded', time: '1 week ago' },
    { icon: AlertCircle, color: 'text-amber-500', text: 'Reminder: Submit timesheet by end of week', time: '1 week ago' },
  ];

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">
          Good morning, {emp.name.split(' ')[0]}!
        </h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {emp.role} &middot; {emp.department} &middot; {emp.location}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Today's Status"
          value={clockedIn ? 'Clocked In' : 'Not Clocked In'}
          subtitle={clockTime ? `Since ${clockTime}` : 'Haven\'t clocked in yet'}
          subtitleColor={clockedIn ? 'text-emerald-500' : 'text-amber-500'}
          icon={<Clock size={20} className="text-teal-600" />}
          iconBg="bg-teal-50"
        />
        <StatCard
          title="Annual Leave Left"
          value={`${leaveBalance.annualLeave.total - leaveBalance.annualLeave.used} days`}
          subtitle={`${leaveBalance.annualLeave.used} used of ${leaveBalance.annualLeave.total}`}
          icon={<CalendarDays size={20} className="text-purple-600" />}
          iconBg="bg-purple-50"
        />
        <StatCard
          title="Net Pay (April)"
          value={`$${latestPayroll?.netPay.toLocaleString() ?? '—'}`}
          subtitle="Processed"
          subtitleColor="text-emerald-500"
          icon={<DollarSign size={20} className="text-emerald-600" />}
          iconBg="bg-emerald-50"
        />
        <StatCard
          title="Pending Leaves"
          value={pendingLeaves}
          subtitle={pendingLeaves > 0 ? 'Awaiting approval' : 'None pending'}
          subtitleColor={pendingLeaves > 0 ? 'text-amber-500' : 'text-slate-400'}
          icon={<TrendingUp size={20} className="text-blue-600" />}
          iconBg="bg-blue-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col items-center justify-center gap-4">
          <div className="w-20 h-20 rounded-full bg-teal-500/10 border-2 border-teal-400/30 flex items-center justify-center">
            <span className="text-teal-500 text-2xl font-bold">{emp.avatar}</span>
          </div>
          <div className="text-center">
            <p className="text-slate-900 font-semibold text-lg">{emp.name}</p>
            <p className="text-slate-500 text-sm">{emp.role}</p>
            <p className="text-slate-400 text-xs mt-1">{emp.email}</p>
          </div>
          <div className="w-full border-t border-slate-100 pt-4 grid grid-cols-2 gap-3 text-center">
            <div>
              <p className="text-slate-900 font-semibold text-base">{emp.department}</p>
              <p className="text-slate-400 text-xs">Department</p>
            </div>
            <div>
              <p className="text-slate-900 font-semibold text-base">{emp.location}</p>
              <p className="text-slate-400 text-xs">Location</p>
            </div>
          </div>
          <button
            onClick={handleClock}
            className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              clockedIn
                ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
                : 'bg-teal-500 text-white hover:bg-teal-600'
            }`}
          >
            {clockedIn ? 'Clock Out' : 'Clock In'}
          </button>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-slate-900 font-semibold text-base mb-4">Recent Activity</h2>
          <div className="space-y-4">
            {recentActivity.map((item, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center flex-shrink-0">
                  <item.icon size={16} className={item.color} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-slate-700 text-sm">{item.text}</p>
                  <p className="text-slate-400 text-xs mt-0.5">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
