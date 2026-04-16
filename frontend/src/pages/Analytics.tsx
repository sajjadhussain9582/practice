import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { departmentHeadcount, turnoverTrend, sentimentData, attritionRisks } from '../data/mockData';
import { StatCard, Avatar, PageWrapper } from '../components/ui';
import { BarChart3, TrendingDown, AlertTriangle, Users } from 'lucide-react';
import { clsx } from 'clsx';

const riskColor: Record<string, string> = {
  'High Risk': 'text-red-600',
  'Medium Risk': 'text-amber-600',
  'Low Risk': 'text-teal-600',
};

export default function Analytics() {
  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Pulse & Retention Analytics</h1>
        <p className="text-slate-500 text-sm mt-0.5">AI-powered insights into team health and attrition risk</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard gradient title="Employee Satisfaction" value="78%"
          subtitle="+4.5% vs last quarter" icon={<BarChart3 size={18} />} />
        <StatCard title="Turnover Rate" value="4.8%" subtitle="Industry avg: 6.2%"
          subtitleColor="text-teal-600" iconBg="bg-blue-50" icon={<TrendingDown size={18} className="text-blue-600" />} />
        <StatCard title="At-Risk Employees" value={attritionRisks.length} subtitle="Needs attention"
          subtitleColor="text-red-600" iconBg="bg-red-50" icon={<AlertTriangle size={18} className="text-red-600" />} />
        <StatCard title="Avg Tenure" value="2.4 yrs" subtitle="Stable workforce"
          subtitleColor="text-slate-400" iconBg="bg-purple-50" icon={<Users size={18} className="text-purple-600" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5 section-enter">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Department Headcount</p>
          <p className="text-slate-400 text-xs mb-4">Employees by department</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={departmentHeadcount} barCategoryGap="35%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="dept" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} labelStyle={{ color: '#0f172a' }} />
              <Bar dataKey="count" fill="#14b8a6" radius={[3, 3, 0, 0]} name="Employees" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-slate-800 font-semibold mb-1">Employee Sentiment</p>
          <p className="text-slate-400 text-xs mb-3">Based on pulse surveys</p>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart margin={{ top: 20, right: 40, bottom: 30, left: 40 }}>
              <Pie
                data={sentimentData}
                cx="50%" cy="45%"
                outerRadius={78} innerRadius={46}
                dataKey="value"
                labelLine={{ stroke: '#94a3b8', strokeWidth: 1 }}
                label={({ cx, cy, midAngle, outerRadius, name, value, fill }) => {
                  const RADIAN = Math.PI / 180;
                  const radius = (outerRadius as number) + 30;
                  const x = (cx as number) + radius * Math.cos(-(midAngle as number) * RADIAN);
                  const y = (cy as number) + radius * Math.sin(-(midAngle as number) * RADIAN);
                  return (
                    <text
                      x={x} y={y}
                      fill={fill as string}
                      textAnchor={x > (cx as number) ? 'start' : 'end'}
                      dominantBaseline="central"
                      style={{ fontSize: 11, fontWeight: 600 }}
                    >
                      {`${name}: ${value}%`}
                    </text>
                  );
                }}
              >
                {sentimentData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => [`${v}%`, '']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm section-enter">
        <p className="text-slate-800 font-semibold mb-1">Turnover Trend</p>
        <p className="text-slate-400 text-xs mb-4">Monthly employee turnover rate</p>
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={turnoverTrend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
            <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }} labelStyle={{ color: '#0f172a' }} formatter={(v) => [`${v as number}%`, 'Turnover Rate']} />
            <Line type="monotone" dataKey="rate" stroke="#ef4444" strokeWidth={2} dot={{ fill: '#ef4444', r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm section-enter">
        <div className="flex items-center gap-2 mb-4">
          <AlertTriangle size={16} className="text-amber-500" />
          <p className="text-slate-800 font-semibold">AI Attrition Risk Predictions</p>
        </div>
        <div className="space-y-4">
          {attritionRisks.map(risk => (
            <div key={risk.employeeId} className="flex items-center gap-4">
              <Avatar initials={risk.avatar} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-slate-800 text-sm font-medium">{risk.employeeName}</p>
                  <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-md border', {
                    'bg-red-50 text-red-600 border-red-200': risk.riskLevel === 'High Risk',
                    'bg-amber-50 text-amber-600 border-amber-200': risk.riskLevel === 'Medium Risk',
                    'bg-teal-50 text-teal-600 border-teal-200': risk.riskLevel === 'Low Risk',
                  })}>{risk.riskLevel}</span>
                </div>
                <p className="text-slate-400 text-xs">{risk.department} — {risk.reason}</p>
              </div>
              <div className="text-right">
                <p className={clsx('text-2xl font-bold', riskColor[risk.riskLevel])}>{risk.riskScore}%</p>
                <p className="text-slate-400 text-xs">risk score</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PageWrapper>
  );
}
