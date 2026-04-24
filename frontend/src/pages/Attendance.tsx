import { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import type { AttendanceRecord } from '../types';
import { StatCard, Badge, Avatar, PageHeader, PageWrapper } from '../components/ui';
import { attendance, employees, type AttendanceRecordSummary } from '../lib/api';
import {
  attendanceDisplayDate,
  attendanceRecordDayKey,
  attendanceStatusLabel,
  formatShortDate,
  formatTime12h,
  formatWorkedFromClocks,
  formatYmd,
} from '../lib/employeeAdapters';

type EmployeeSummary = {
  id: string;
  name: string;
  avatar?: string | null;
};

function avatarInitials(name: string, avatar?: string | null) {
  if (avatar) return avatar;
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function Attendance() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAttendance(showLoader = true) {
      if (showLoader) {
        setLoading(true);
      }
      setError(null);

      try {
        const today = formatYmd(new Date());
        const [employeeResponse, attendanceResponse] = await Promise.all([
          employees.list({ status: 'ACTIVE' }),
          attendance.list(),
        ]);

        if (cancelled) return;

        const todaysAttendance = attendanceResponse.filter(
          (record) => attendanceRecordDayKey(record) === today
        );

        const employeeRows: EmployeeSummary[] = employeeResponse.map((employee) => ({
          id: employee.id,
          name: employee.name,
          avatar: employee.avatar,
        }));

        const recordMap = new Map<string, AttendanceRecordSummary>(
          todaysAttendance.map((record): [string, AttendanceRecordSummary] => [record.employeeId, record])
        );

        const mergedRows = employeeRows
          .map((employee) => {
            const record = recordMap.get(employee.id);

            if (!record) {
              return {
                id: `missing-${employee.id}`,
                employeeId: employee.id,
                employeeName: employee.name,
                avatar: avatarInitials(employee.name, employee.avatar),
                date: formatShortDate(new Date()),
                clockIn: null,
                clockOut: null,
                hours: null,
                status: 'Absent' as const,
                overtime: 0,
              };
            }

            return {
              id: record.id,
              employeeId: record.employeeId,
              employeeName: record.employee?.name ?? employee.name,
              avatar: avatarInitials(record.employee?.name ?? employee.name, record.employee?.avatar ?? employee.avatar),
              date: attendanceDisplayDate(record),
              clockIn: record.clockIn,
              clockOut: record.clockOut,
              hours: record.hours,
              status: attendanceStatusLabel(record.status),
              overtime: Number(record.overtime ?? 0),
            };
          })
          .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

        setRecords(mergedRows);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load attendance records.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadAttendance();

    const intervalId = window.setInterval(() => {
      void loadAttendance(false);
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  const present = useMemo(
    () => records.filter((record) => ['Present', 'Late', 'Half Day'].includes(record.status)).length,
    [records]
  );
  const absent = useMemo(() => records.filter((record) => record.status === 'Absent').length, [records]);
  const avgHours = useMemo(() => {
    const trackedRecords = records.filter((record) => typeof record.hours === 'number');
    if (trackedRecords.length === 0) return '0.0';
    const total = trackedRecords.reduce((sum, record) => sum + (record.hours ?? 0), 0);
    return (total / trackedRecords.length).toFixed(1);
  }, [records]);
  const overtime = useMemo(() => records.filter((record) => record.overtime > 0).length, [records]);
  const attendanceRate = records.length === 0 ? 0 : Math.round((present / records.length) * 100);

  return (
    <PageWrapper>
      <PageHeader title="Attendance & Time Tracking" subtitle="Monitor employee attendance for your organization" />

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard
          gradient
          title="Present Today"
          value={present}
          subtitle={`${attendanceRate}% rate`}
          icon={<Clock size={18} />}
        />
        <StatCard
          title="Absent Today"
          value={absent}
          subtitle="Needs follow-up"
          subtitleColor="text-red-600"
          iconBg="bg-red-50"
          icon={<Clock size={18} className="text-red-600" />}
        />
        <StatCard
          title="Avg Hours"
          value={`${avgHours}h`}
          subtitle="Across completed shifts"
          subtitleColor="text-slate-400"
          iconBg="bg-blue-50"
          icon={<Clock size={18} className="text-blue-600" />}
        />
        <StatCard
          title="Overtime Cases"
          value={overtime}
          subtitle="Logged today"
          subtitleColor="text-amber-600"
          iconBg="bg-amber-50"
          icon={<Clock size={18} className="text-amber-600" />}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm section-enter">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Employee', 'Date', 'Clock In', 'Clock Out', 'Worked', 'Status'].map((heading) => (
                  <th
                    key={heading}
                    className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-sm text-slate-500 text-center">
                    Loading attendance records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-sm text-slate-500 text-center">
                    No active employees found for this organization.
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr
                    key={record.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                    style={{ transition: 'background 0.15s' }}
                  >
                    <td className="px-5 py-3.5">
                      <Avatar initials={record.avatar} name={record.employeeName} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 text-sm">{record.date}</td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {formatTime12h(record.clockIn) ?? '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {formatTime12h(record.clockOut) ?? '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">
                      {formatWorkedFromClocks(record.clockIn, record.clockOut, record.hours)}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge status={record.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
