import { useState } from 'react';
import { Download, FileText, DollarSign, TrendingUp } from 'lucide-react';
import { payrollRecords } from '../data/mockData';
import { StatCard, Badge, Avatar, PageHeader, PageWrapper } from '../components/ui';

const months = ['April 2026', 'March 2026', 'February 2026', 'January 2026'];

export default function Payroll() {
  const [month, setMonth] = useState('April 2026');

  const totalPayroll = payrollRecords.reduce((s, r) => s + r.netPay, 0);
  const totalTax = payrollRecords.reduce((s, r) => s + r.tax, 0);
  const totalOvertime = payrollRecords.reduce((s, r) => s + r.overtime, 0);
  const processed = payrollRecords.filter(r => r.status === 'Processed').length;

  return (
    <PageWrapper>
      <PageHeader title="Payroll & Compensation" subtitle="End-to-end payroll management with compliance tracking">
        <select
          value={month}
          onChange={e => setMonth(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
        >
          {months.map(m => <option key={m}>{m}</option>)}
        </select>
        <button className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-sm px-4 py-2 rounded-lg hover:bg-slate-50 shadow-sm">
          <Download size={14} /> Export
        </button>
        <button className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-sm px-4 py-2 rounded-lg hover:bg-slate-50 shadow-sm">
          <FileText size={14} /> Generate Payslips
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard gradient title="Total Payroll" value={`$${totalPayroll.toLocaleString()}`}
          subtitle="+4.2% vs last month" icon={<DollarSign size={18} />} />
        <StatCard title="Total Tax" value={`$${totalTax.toLocaleString()}`} subtitle="Federal + State" subtitleColor="text-slate-400" iconBg="bg-purple-50" icon={<TrendingUp size={18} className="text-purple-600" />} />
        <StatCard title="Overtime Pay" value={`$${totalOvertime.toLocaleString()}`} subtitle={`${payrollRecords.filter(r => r.overtime > 0).length} employees`} subtitleColor="text-amber-600" iconBg="bg-amber-50" icon={<DollarSign size={18} className="text-amber-600" />} />
        <StatCard title="Processed" value={`${processed}/${payrollRecords.length}`} subtitle="All clear" subtitleColor="text-teal-600" iconBg="bg-teal-50" icon={<DollarSign size={18} className="text-teal-600" />} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Employee', 'Department', 'Base Salary', 'Overtime', 'Deductions', 'Tax', 'Net Pay', 'Status'].map(h => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payrollRecords.map(rec => (
                <tr key={rec.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3.5"><Avatar initials={rec.avatar} name={rec.employeeName} /></td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{rec.department}</td>
                  <td className="px-5 py-3.5 text-slate-700 text-sm">${rec.baseSalary.toLocaleString()}</td>
                  <td className="px-5 py-3.5 text-sm">
                    {rec.overtime > 0
                      ? <span className="text-amber-600 font-medium">${rec.overtime.toLocaleString()}</span>
                      : <span className="text-slate-400">$0</span>}
                  </td>
                  <td className="px-5 py-3.5 text-red-600 text-sm">${rec.deductions.toLocaleString()}</td>
                  <td className="px-5 py-3.5 text-red-600 text-sm">${rec.tax.toLocaleString()}</td>
                  <td className="px-5 py-3.5 text-slate-900 text-sm font-semibold">${rec.netPay.toLocaleString()}</td>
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
