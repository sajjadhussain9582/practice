import { useState } from 'react';
import { Clock, CheckCircle2, AlertCircle, MinusCircle } from 'lucide-react';
import { PageWrapper, PageHeader, Badge } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { attendanceRecords } from '../../data/mockData';

const mockHistory = [
  { date: 'Mon, Apr 14', clockIn: '09:02', clockOut: '17:58', hours: 8.9, status: 'Present' },
  { date: 'Fri, Apr 11', clockIn: '09:08', clockOut: '18:08', hours: 9.0, status: 'Present' },
  { date: 'Thu, Apr 10', clockIn: '09:00', clockOut: '18:30', hours: 9.5, status: 'Present' },
  { date: 'Wed, Apr 09', clockIn: '09:08', clockOut: '18:08', hours: 9.0, status: 'Present' },
  { date: 'Tue, Apr 08', clockIn: '09:45', clockOut: '18:00', hours: 8.25, status: 'Late' },
  { date: 'Mon, Apr 07', clockIn: '09:00', clockOut: '17:30', hours: 8.5, status: 'Present' },
  { date: 'Fri, Apr 04', clockIn: null, clockOut: null, hours: null, status: 'Absent' },
  { date: 'Thu, Apr 03', clockIn: '09:10', clockOut: '13:30', hours: 4.3, status: 'Half Day' },
];

export default function EmpAttendance() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? 'e1';
  const todayRecord = attendanceRecords.find(r => r.employeeId === employeeId);

  const [clockedIn, setClockedIn] = useState(!!todayRecord?.clockIn);
  const [clockInTime, setClockInTime] = useState<string | null>(todayRecord?.clockIn ?? null);
  const [clockOutTime, setClockOutTime] = useState<string | null>(null);

  function now() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function handleClock() {
    if (!clockedIn) {
      setClockInTime(now());
      setClockOutTime(null);
      setClockedIn(true);
    } else {
      setClockOutTime(now());
      setClockedIn(false);
    }
  }

  const present = mockHistory.filter(r => r.status === 'Present').length;
  const late = mockHistory.filter(r => r.status === 'Late').length;
  const absent = mockHistory.filter(r => r.status === 'Absent').length;

  return (
    <PageWrapper>
      <PageHeader title="My Attendance" subtitle="Track your daily clock-ins and work history" />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 size={20} className="text-emerald-600" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Present Days</p>
            <p className="text-slate-900 text-xl font-bold">{present}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
            <AlertCircle size={20} className="text-amber-600" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Late Arrivals</p>
            <p className="text-slate-900 text-xl font-bold">{late}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
            <MinusCircle size={20} className="text-red-500" />
          </div>
          <div>
            <p className="text-slate-500 text-xs">Absent Days</p>
            <p className="text-slate-900 text-xl font-bold">{absent}</p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
        <h2 className="text-slate-900 font-semibold text-base mb-4">Today — Tuesday, Apr 14 2026</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
          <div className="text-center sm:text-left">
            <p className="text-slate-400 text-xs mb-1">Clock In</p>
            <p className={`text-lg font-bold ${clockInTime ? 'text-slate-900' : 'text-slate-300'}`}>
              {clockInTime ?? '—'}
            </p>
          </div>
          <div className="flex justify-center">
            <button
              onClick={handleClock}
              className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer shadow-sm ${
                clockedIn
                  ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
                  : 'bg-teal-500 text-white hover:bg-teal-600'
              }`}
            >
              <Clock size={16} />
              {clockedIn ? 'Clock Out' : 'Clock In'}
            </button>
          </div>
          <div className="text-center sm:text-right">
            <p className="text-slate-400 text-xs mb-1">Clock Out</p>
            <p className={`text-lg font-bold ${clockOutTime ? 'text-slate-900' : 'text-slate-300'}`}>
              {clockOutTime ?? '—'}
            </p>
          </div>
        </div>
        {clockedIn && (
          <div className="mt-4 text-center">
            <span className="inline-flex items-center gap-1.5 text-emerald-600 text-xs bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Currently clocked in since {clockInTime}
            </span>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-slate-900 font-semibold text-base">Attendance History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="text-left text-slate-500 font-medium px-5 py-3">Date</th>
                <th className="text-left text-slate-500 font-medium px-5 py-3">Clock In</th>
                <th className="text-left text-slate-500 font-medium px-5 py-3">Clock Out</th>
                <th className="text-left text-slate-500 font-medium px-5 py-3">Hours</th>
                <th className="text-left text-slate-500 font-medium px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {mockHistory.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3 text-slate-700 font-medium">{r.date}</td>
                  <td className="px-5 py-3 text-slate-600">{r.clockIn ?? '—'}</td>
                  <td className="px-5 py-3 text-slate-600">{r.clockOut ?? '—'}</td>
                  <td className="px-5 py-3 text-slate-600">{r.hours != null ? `${r.hours}h` : '—'}</td>
                  <td className="px-5 py-3"><Badge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
