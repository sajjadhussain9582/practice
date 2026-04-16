import { auditLogs } from '../data/mockData';
import { StatCard, PageHeader, PageWrapper } from '../components/ui';
import { ShieldCheck, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { clsx } from 'clsx';

const complianceChecks = [
  { label: 'Overtime compliance', detail: '2 employees exceeded weekly limits', status: 'warning', icon: AlertTriangle },
  { label: 'Data encryption', detail: 'All PII fields encrypted at rest', status: 'passed', icon: CheckCircle },
  { label: 'Tax filing deadlines', detail: 'Q1 2026 filings submitted on time', status: 'passed', icon: CheckCircle },
  { label: 'Leave accrual accuracy', detail: 'Balances match policy calculations', status: 'passed', icon: CheckCircle },
  { label: 'Payroll audit', detail: 'March payroll verified, no discrepancies', status: 'passed', icon: CheckCircle },
  { label: 'Access control review', detail: 'Scheduled for Apr 15, 2026', status: 'pending', icon: Clock },
];

const statusStyles: Record<string, string> = {
  warning: 'text-amber-600',
  passed: 'text-teal-600',
  pending: 'text-slate-400',
};
const statusLabel: Record<string, string> = {
  warning: 'WARNING',
  passed: 'PASSED',
  pending: 'PENDING',
};
const statusBg: Record<string, string> = {
  warning: 'bg-amber-50 border-amber-200',
  passed: 'bg-teal-50 border-teal-200',
  pending: 'bg-slate-50 border-slate-200',
};

export default function Compliance() {
  return (
    <PageWrapper>
      <PageHeader title="Compliance & Audit Trail" subtitle="Automated compliance monitoring and complete audit history" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 stagger-children">
        <StatCard gradient title="Compliance Score" value="94%"
          subtitle="Excellent" icon={<ShieldCheck size={18} />} />
        <StatCard title="Audit Events" value="7" subtitle="Last 7 days"
          subtitleColor="text-slate-400" iconBg="bg-blue-50" icon={<ShieldCheck size={18} className="text-blue-600" />} />
        <StatCard title="Warnings" value="1" subtitle="Review needed"
          subtitleColor="text-amber-600" iconBg="bg-amber-50" icon={<AlertTriangle size={18} className="text-amber-600" />} />
        <StatCard title="Checks Passed" value="5/6" subtitle="On track"
          subtitleColor="text-teal-600" iconBg="bg-teal-50" icon={<CheckCircle size={18} className="text-teal-600" />} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm section-enter">
        <p className="text-slate-800 font-semibold mb-4">Compliance Checks</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {complianceChecks.map((check) => {
            const Icon = check.icon;
            return (
              <div key={check.label} className={clsx('border rounded-lg p-4', statusBg[check.status])}
                style={{ transition: 'transform 0.2s ease, box-shadow 0.2s ease' }}>
                <div className="flex items-start gap-2 mb-1.5">
                  <Icon size={15} className={clsx('mt-0.5 flex-shrink-0', statusStyles[check.status])} />
                  <p className="text-slate-700 text-sm font-medium">{check.label}</p>
                </div>
                <p className="text-slate-500 text-xs mb-2 pl-5">{check.detail}</p>
                <span className={clsx('text-[10px] font-bold tracking-wider pl-5', statusStyles[check.status])}>
                  {statusLabel[check.status]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm section-enter">
        <div className="px-5 py-4 border-b border-slate-200">
          <p className="text-slate-800 font-semibold">Audit Log</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Action', 'Entity', 'Details', 'Performed By', 'Timestamp'].map(h => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {auditLogs.map(log => (
                <tr key={log.id} className="border-b border-slate-100 hover:bg-slate-50" style={{ transition: 'background 0.15s' }}>
                  <td className="px-5 py-3.5 text-slate-700 text-sm font-medium">{log.action}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{log.entity}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{log.details}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{log.performedBy}</td>
                  <td className="px-5 py-3.5 text-slate-400 text-xs font-mono">{log.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PageWrapper>
  );
}
