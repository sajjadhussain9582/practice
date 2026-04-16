import { Download, DollarSign, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { PageWrapper, PageHeader } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { payrollRecords } from '../../data/mockData';

const pastPayslips = [
  { month: 'March 2026', baseSalary: 8500, overtime: 200, deductions: 180, tax: 1820, netPay: 6700 },
  { month: 'February 2026', baseSalary: 8500, overtime: 0, deductions: 180, tax: 1764, netPay: 6556 },
  { month: 'January 2026', baseSalary: 8500, overtime: 320, deductions: 180, tax: 1848, netPay: 6792 },
];

export default function EmpPayslips() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? 'e1';
  const currentPayroll = payrollRecords.find(p => p.employeeId === employeeId);

  const allPayslips = currentPayroll
    ? [{ month: currentPayroll.month, baseSalary: currentPayroll.baseSalary, overtime: currentPayroll.overtime, deductions: currentPayroll.deductions, tax: currentPayroll.tax, netPay: currentPayroll.netPay }, ...pastPayslips]
    : pastPayslips;

  const latest = allPayslips[0];
  const prev = allPayslips[1];
  const diff = latest.netPay - prev.netPay;

  return (
    <PageWrapper>
      <PageHeader title="My Payslips" subtitle="View and download your monthly payslips" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-start justify-between mb-5">
            <div>
              <p className="text-slate-500 text-sm">Latest Payslip</p>
              <p className="text-slate-900 text-xl font-bold mt-0.5">{latest.month}</p>
            </div>
            <button className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 text-teal-600 border border-teal-200 text-xs font-semibold rounded-lg hover:bg-teal-100 transition-colors cursor-pointer">
              <Download size={13} />
              Download PDF
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: 'Base Salary', value: latest.baseSalary, color: 'text-slate-900', icon: DollarSign },
              { label: 'Overtime', value: latest.overtime, color: 'text-emerald-600', icon: TrendingUp },
              { label: 'Deductions', value: latest.deductions, color: 'text-amber-600', icon: Minus },
              { label: 'Tax', value: latest.tax, color: 'text-red-500', icon: TrendingDown },
              { label: 'Net Pay', value: latest.netPay, color: 'text-teal-600', icon: DollarSign },
            ].map(item => (
              <div key={item.label} className="bg-slate-50 rounded-lg p-3">
                <p className="text-slate-400 text-xs mb-1">{item.label}</p>
                <p className={`text-base font-bold ${item.color}`}>${item.value.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <p className="text-slate-500 text-sm mb-1">vs Previous Month</p>
            <div className={`flex items-center gap-2 mt-3 ${diff >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
              {diff >= 0 ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
              <span className="text-2xl font-bold">{diff >= 0 ? '+' : ''}${Math.abs(diff).toLocaleString()}</span>
            </div>
            <p className="text-slate-400 text-xs mt-1">
              {diff >= 0 ? 'Increase' : 'Decrease'} from {prev.month}
            </p>
          </div>
          <div className="mt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">This month</span>
              <span className="text-slate-900 font-semibold">${latest.netPay.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Last month</span>
              <span className="text-slate-600">${prev.netPay.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-slate-900 font-semibold text-base">Payslip History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="text-left text-slate-500 font-medium px-5 py-3">Month</th>
                <th className="text-right text-slate-500 font-medium px-5 py-3">Base Salary</th>
                <th className="text-right text-slate-500 font-medium px-5 py-3">Overtime</th>
                <th className="text-right text-slate-500 font-medium px-5 py-3">Deductions</th>
                <th className="text-right text-slate-500 font-medium px-5 py-3">Tax</th>
                <th className="text-right text-slate-500 font-medium px-5 py-3">Net Pay</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {allPayslips.map((p, i) => (
                <tr key={i} className="hover:bg-slate-50 transition-colors">
                  <td className="px-5 py-3 text-slate-700 font-medium">
                    {p.month}
                    {i === 0 && (
                      <span className="ml-2 text-[10px] bg-teal-50 text-teal-600 border border-teal-200 px-1.5 py-0.5 rounded font-semibold">Latest</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-600 text-right">${p.baseSalary.toLocaleString()}</td>
                  <td className="px-5 py-3 text-emerald-600 text-right">+${p.overtime.toLocaleString()}</td>
                  <td className="px-5 py-3 text-amber-600 text-right">-${p.deductions.toLocaleString()}</td>
                  <td className="px-5 py-3 text-red-500 text-right">-${p.tax.toLocaleString()}</td>
                  <td className="px-5 py-3 text-slate-900 font-bold text-right">${p.netPay.toLocaleString()}</td>
                  <td className="px-5 py-3 text-right">
                    <button className="text-slate-400 hover:text-teal-600 transition-colors cursor-pointer">
                      <Download size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
