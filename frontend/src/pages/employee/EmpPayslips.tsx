import { useCallback, useEffect, useState } from 'react';
import { Download, DollarSign, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { PageWrapper, PageHeader } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { payroll } from '../../lib/api';

type Row = {
  month: string;
  baseSalary: number;
  overtime: number;
  deductions: number;
  tax: number;
  netPay: number;
};

export default function EmpPayslips() {
  const { user, isAuthenticated } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== 'EMPLOYEE') {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const list = (await payroll.my()) as {
        month: string;
        baseSalary: number;
        overtime: number;
        deductions: number;
        tax: number;
        netPay: number;
      }[];
      setRows(
        list.map(p => ({
          month: p.month,
          baseSalary: p.baseSalary,
          overtime: p.overtime,
          deductions: p.deductions,
          tax: p.tax,
          netPay: p.netPay,
        }))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load payslips');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const latest = rows[0];
  const prev = rows[1];
  const diff = latest && prev ? latest.netPay - prev.netPay : 0;

  if (!isAuthenticated || user?.role !== 'EMPLOYEE') {
    return (
      <PageWrapper>
        <PageHeader title="My Payslips" subtitle="Sign in as an employee to view payslips." />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <PageHeader title="My Payslips" subtitle="View and download your monthly payslips" />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-slate-500 text-sm">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm shadow-sm">
          No payslips available yet.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-start justify-between mb-5">
                <div>
                  <p className="text-slate-500 text-sm">Latest Payslip</p>
                  <p className="text-slate-900 text-xl font-bold mt-0.5">{latest.month}</p>
                </div>
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 text-teal-600 border border-teal-200 text-xs font-semibold rounded-lg hover:bg-teal-100 transition-colors cursor-pointer opacity-60"
                  title="Download is not available until file storage is connected"
                >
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
              {prev ? (
                <>
                  <div>
                    <p className="text-slate-500 text-sm mb-1">vs Previous Month</p>
                    <div className={`flex items-center gap-2 mt-3 ${diff >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {diff >= 0 ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                      <span className="text-2xl font-bold">
                        {diff >= 0 ? '+' : ''}${Math.abs(diff).toLocaleString()}
                      </span>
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
                </>
              ) : (
                <p className="text-slate-500 text-sm">Only one payslip on file — comparison appears when more months are added.</p>
              )}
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
                  {rows.map((p, i) => (
                    <tr key={`${p.month}-${i}`} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 text-slate-700 font-medium">
                        {p.month}
                        {i === 0 && (
                          <span className="ml-2 text-[10px] bg-teal-50 text-teal-600 border border-teal-200 px-1.5 py-0.5 rounded font-semibold">
                            Latest
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-600 text-right">${p.baseSalary.toLocaleString()}</td>
                      <td className="px-5 py-3 text-emerald-600 text-right">+${p.overtime.toLocaleString()}</td>
                      <td className="px-5 py-3 text-amber-600 text-right">-${p.deductions.toLocaleString()}</td>
                      <td className="px-5 py-3 text-red-500 text-right">-${p.tax.toLocaleString()}</td>
                      <td className="px-5 py-3 text-slate-900 font-bold text-right">${p.netPay.toLocaleString()}</td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          className="text-slate-400 hover:text-teal-600 transition-colors cursor-pointer opacity-50"
                          title="Not available yet"
                        >
                          <Download size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </PageWrapper>
  );
}
