import { useState } from 'react';
import { Clock } from 'lucide-react';
import { attendanceRecords as initialRecords } from '../data/mockData';
import type { AttendanceRecord } from '../types';
import { StatCard, Badge, Avatar, PageHeader, PageWrapper } from '../components/ui';

export default function Attendance() {
  const [records, setRecords] = useState<AttendanceRecord[]>(initialRecords);
  const [clockedIn, setClockedIn] = useState(false);
  const [clockTime, setClockTime] = useState<string | null>(null);

  const present = records.filter(r => ['Present', 'Late', 'Half Day'].includes(r.status)).length;
  const absent = records.filter(r => r.status === 'Absent').length;
  const avgHours = (records.filter(r => r.hours).reduce((s, r) => s + (r.hours ?? 0), 0) / records.filter(r => r.hours).length).toFixed(1);
  const overtime = records.filter(r => r.overtime > 0).length;

  function handleClock() {
    const now = new Date().toTimeString().slice(0, 5);
    if (!clockedIn) {
      setClockedIn(true);
      setClockTime(now);
      setRecords(prev => prev.map(r => r.employeeId === 'e1' ? { ...r, clockIn: now, status: 'Present' } : r));
    } else {
      setClockedIn(false);
      setRecords(prev => prev.map(r => {
        if (r.employeeId === 'e1' && r.clockIn) {
          const [ih, im] = r.clockIn.split(':').map(Number);
          const [oh, om] = now.split(':').map(Number);
          const hrs = +(((oh * 60 + om) - (ih * 60 + im)) / 60).toFixed(2);
          return { ...r, clockOut: now, hours: hrs };
        }
        return r;
      }));
    }
  }

  return (
    <PageWrapper>
      <PageHeader title="Attendance & Time Tracking" subtitle="Track employee work hours and attendance patterns" />

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 flex flex-wrap items-center justify-between gap-4 shadow-sm section-enter">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
            <Clock size={18} className="text-blue-600" />
          </div>
          <div>
            <p className="text-slate-800 font-medium">
              {clockedIn ? `Clocked in at ${clockTime}` : "You're not clocked in"}
            </p>
            <p className="text-slate-400 text-sm">Thursday, April 9, 2026</p>
          </div>
        </div>
        <button
          onClick={handleClock}
          className={`flex items-center gap-2 text-sm font-medium px-5 py-2.5 rounded-lg ${
            clockedIn
              ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
              : 'bg-teal-500 hover:bg-teal-600 text-white'
          }`}
          style={{ transition: 'all 0.2s ease' }}
        >
          {clockedIn ? '⏹ Clock Out' : '→ Clock In'}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard gradient title="Present Today" value={present}
          subtitle={`${Math.round((present / records.length) * 100)}% rate`}
          icon={<Clock size={18} />} />
        <StatCard title="Absent Today" value={absent} subtitle="Unplanned"
          subtitleColor="text-red-600" iconBg="bg-red-50" icon={<Clock size={18} className="text-red-600" />} />
        <StatCard title="Avg Hours" value={`${avgHours}h`} subtitle="Target: 8h"
          subtitleColor="text-slate-400" iconBg="bg-blue-50" icon={<Clock size={18} className="text-blue-600" />} />
        <StatCard title="Overtime Cases" value={overtime} subtitle="Over 9h today"
          subtitleColor="text-amber-600" iconBg="bg-amber-50" icon={<Clock size={18} className="text-amber-600" />} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm section-enter">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Employee', 'Date', 'Clock In', 'Clock Out', 'Hours', 'Status'].map(h => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map(rec => (
                <tr key={rec.id} className="border-b border-slate-100 hover:bg-slate-50" style={{ transition: 'background 0.15s' }}>
                  <td className="px-5 py-3.5"><Avatar initials={rec.avatar} name={rec.employeeName} /></td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{rec.date}</td>
                  <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">{rec.clockIn ?? '—'}</td>
                  <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">{rec.clockOut ?? '—'}</td>
                  <td className="px-5 py-3.5">
                    {rec.hours != null ? (
                      <span className={`text-sm font-semibold ${rec.hours > 9 ? 'text-amber-600' : 'text-slate-700'}`}>{rec.hours}h</span>
                    ) : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-5 py-3.5"><Badge status={rec.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
