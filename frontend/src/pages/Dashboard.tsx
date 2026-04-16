import { useState, useEffect } from 'react';
import { Users, Clock, DollarSign, CalendarDays, Building2, UserPlus } from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { StatCard, PageWrapper } from '../components/ui';
import { payrollTrend, weeklyAttendance, employees, attendanceRecords, leaveRequests } from '../data/mockData';
import { dashboard } from '../lib/api';
import { useAuth } from '../context/useAuth';
import { useNavigate } from 'react-router-dom';

const recentActivity = [
  { text: 'Leave request approved', sub: 'Sarah Chen', time: '2 min ago', dot: 'bg-teal-500' },
  { text: 'New employee onboarded', sub: 'Tom Brown - Sales', time: '1 hr ago', dot: 'bg-blue-500' },
  { text: 'Payroll processed', sub: 'April 2026 – 8 employees', time: '3 hrs ago', dot: 'bg-purple-500' },
  { text: 'Overtime alert', sub: 'David Park – 11.75h today', time: '5 hrs ago', dot: 'bg-amber-500' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const data = await dashboard.stats();
        setStats(data);
      } catch (err) {
        console.error('Failed to fetch dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  // SUPER_ADMIN overview (no org assigned)
  if (stats?.isSuperAdminOverview) {
    return (
      <PageWrapper>
        <div className="mb-6">
          <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Welcome back, {user?.name}. Manage your organizations from here.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
          <StatCard
            gradient
            title="Total Organizations"
            value={stats.totalOrgs}
            subtitle="Active organizations"
            icon={<Building2 size={18} />}
          />
          <StatCard
            title="Total Employees"
            value={stats.totalEmployees}
            subtitle="Across all organizations"
            iconBg="bg-blue-50"
            icon={<Users size={18} className="text-blue-600" />}
          />
          <StatCard
            title="HR Admins"
            value={stats.totalHRAdmins}
            subtitle="System-wide"
            iconBg="bg-purple-50"
            icon={<UserPlus size={18} className="text-purple-600" />}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Building2 size={48} className="mx-auto text-slate-300 mb-4" />
          <h3 className="text-slate-800 font-semibold text-lg mb-2">
            {stats.totalOrgs === 0 ? 'No organizations yet' : 'Quick Actions'}
          </h3>
          <p className="text-slate-500 text-sm mb-6">
            {stats.totalOrgs === 0
              ? 'Create your first organization to get started'
              : 'Manage organizations, assign HR admins, and monitor activity'}
          </p>
          <button
            onClick={() => navigate('/organizations')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold text-sm rounded-lg"
          >
            <Building2 size={16} />
            {stats.totalOrgs === 0 ? 'Create Organization' : 'View Organizations'}
          </button>
        </div>
      </PageWrapper>
    );
  }

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex items-center justify-center h-64">
          <p className="text-slate-500">Loading dashboard...</p>
        </div>
      </PageWrapper>
    );
  }

  const presentToday = attendanceRecords.filter(r => ['Present', 'Late', 'Half Day'].includes(r.status)).length;
  const pendingLeaves = leaveRequests.filter(r => r.status === 'Pending').length;

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500 text-sm mt-0.5">Welcome back, John. Here's your team overview.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6 stagger-children">
        <StatCard gradient title="Total Employees" value="150" subtitle="+5 this month"
          icon={<Users size={18} />} />
        <StatCard title="Present Today" value={142} subtitle="94.7% attendance"
          subtitleColor="text-teal-600" iconBg="bg-blue-50" icon={<Clock size={18} className="text-blue-600" />} />
        <StatCard title="Pending Leaves" value={pendingLeaves} subtitle={`${pendingLeaves} urgent`}
          subtitleColor="text-amber-600" iconBg="bg-amber-50" icon={<CalendarDays size={18} className="text-amber-600" />} />
        <StatCard title="Payroll This Month" value="$268K" subtitle="+4.8% vs last month"
          subtitleColor="text-teal-600" iconBg="bg-green-50" icon={<DollarSign size={18} className="text-green-600" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6 section-enter">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-slate-800 font-semibold">Payroll Trend</p>
              <p className="text-slate-400 text-xs">Monthly payroll expenditure</p>
            </div>
            <span className="text-teal-600 text-sm font-medium">▲+4.8%</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={payrollTrend}>
              <defs>
                <linearGradient id="payGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `$${v / 1000}K`} />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} labelStyle={{ color: '#0f172a' }} formatter={(v) => [`$${((v as number) / 1000).toFixed(0)}K`, 'Payroll']} />
              <Area type="monotone" dataKey="amount" stroke="#14b8a6" strokeWidth={2} fill="url(#payGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="mb-4">
            <p className="text-slate-800 font-semibold">Weekly Attendance</p>
            <p className="text-slate-400 text-xs">This week's breakdown</p>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyAttendance} barCategoryGap="35%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} labelStyle={{ color: '#0f172a' }} />
              <Bar dataKey="present" fill="#14b8a6" radius={[3, 3, 0, 0]} name="Present" />
              <Bar dataKey="absent" fill="#ef4444" radius={[3, 3, 0, 0]} name="Absent" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 section-enter">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Recent Activity</p>
          <p className="text-slate-400 text-xs mb-4">Latest actions across the system</p>
          <div className="space-y-4">
            {recentActivity.map((a, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${a.dot}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-slate-700 text-sm">{a.text}</p>
                  <p className="text-slate-400 text-xs">{a.sub}</p>
                </div>
                <span className="text-slate-400 text-xs flex-shrink-0">{a.time}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Today's Overview</p>
          <p className="text-slate-400 text-xs mb-4">Quick team snapshot</p>
          <div className="space-y-3">
            {[
              { label: 'Present', value: presentToday, color: 'text-teal-600', bar: 'bg-teal-500', pct: (presentToday / employees.length) * 100 },
              { label: 'On Leave', value: employees.filter(e => e.status === 'On Leave').length, color: 'text-amber-600', bar: 'bg-amber-500', pct: (employees.filter(e => e.status === 'On Leave').length / employees.length) * 100 },
              { label: 'Late Arrivals', value: attendanceRecords.filter(r => r.status === 'Late').length, color: 'text-orange-600', bar: 'bg-orange-500', pct: (attendanceRecords.filter(r => r.status === 'Late').length / employees.length) * 100 },
              { label: 'Absent', value: attendanceRecords.filter(r => r.status === 'Absent').length, color: 'text-red-600', bar: 'bg-red-500', pct: (attendanceRecords.filter(r => r.status === 'Absent').length / employees.length) * 100 },
            ].map(item => (
              <div key={item.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-500 text-sm">{item.label}</span>
                  <span className={`text-sm font-semibold ${item.color}`}>{item.value}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div className={`h-1.5 rounded-full ${item.bar}`} style={{ width: `${Math.min(item.pct, 100)}%`, transition: 'width 0.6s ease' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
