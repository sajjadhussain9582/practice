import { useState } from 'react';
import { PageWrapper } from '../components/ui';

const toggles = [
  { key: 'emailNotifications', label: 'Email notifications for leave approvals' },
  { key: 'overtimeAlerts', label: 'Overtime alerts to managers' },
  { key: 'payrollReminders', label: 'Payroll processing reminders' },
  { key: 'weeklyAttendance', label: 'Weekly attendance summary' },
  { key: 'attritionAlerts', label: 'Attrition risk alerts' },
];

const securityToggles = [
  { key: 'twoFactor', label: 'Two-factor authentication' },
  { key: 'sessionTimeout', label: 'Session timeout (30 minutes)' },
  { key: 'ipWhitelisting', label: 'IP whitelisting' },
  { key: 'encryptPii', label: 'Encrypt PII at rest' },
];

function ToggleSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className={`relative w-10 h-5 rounded-full flex-shrink-0 ${on ? 'bg-teal-500' : 'bg-slate-200'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm ${on ? 'translate-x-5' : 'translate-x-0'}`} style={{ transition: 'transform 0.2s' }} />
    </button>
  );
}

export default function Settings() {
  const [company, setCompany] = useState({ name: 'Acme Corporation', timezone: 'America/New_York (UTC-5)', workWeek: 'Monday - Friday' });
  const [notifState, setNotifState] = useState<Record<string, boolean>>({ emailNotifications: true, overtimeAlerts: true, payrollReminders: true, weeklyAttendance: false, attritionAlerts: true });
  const [secState, setSecState] = useState<Record<string, boolean>>({ twoFactor: true, sessionTimeout: true, ipWhitelisting: false, encryptPii: true });
  const [saved, setSaved] = useState(false);

  function handleSave() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <PageWrapper>
      <div className="mb-6">
        <h1 className="text-slate-900 text-2xl font-bold">Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">Configure system preferences, security, and notifications</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center flex-shrink-0">
            <span className="text-teal-600 text-sm">🏢</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">Organization</p>
            <p className="text-slate-400 text-xs">Company name, timezone, and basic settings</p>
          </div>
        </div>
        <div className="space-y-3">
          {[
            { label: 'Company Name', key: 'name' },
            { label: 'Timezone', key: 'timezone' },
            { label: 'Work Week', key: 'workWeek' },
          ].map(({ label, key }) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-slate-500 text-sm">{label}</label>
              <input
                value={company[key as keyof typeof company]}
                onChange={e => setCompany(p => ({ ...p, [key]: e.target.value }))}
                className="bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
            <span className="text-blue-600 text-sm">🔔</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">Notifications</p>
            <p className="text-slate-400 text-xs">Configure system alerts and email notifications</p>
          </div>
        </div>
        <div className="space-y-3">
          {toggles.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-slate-600 text-sm">{label}</span>
              <ToggleSwitch on={notifState[key]} onToggle={() => setNotifState(p => ({ ...p, [key]: !p[key] }))} />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
            <span className="text-amber-600 text-sm">🔒</span>
          </div>
          <div>
            <p className="text-slate-800 font-semibold text-sm">Security</p>
            <p className="text-slate-400 text-xs">Authentication and data protection settings</p>
          </div>
        </div>
        <div className="space-y-3">
          {securityToggles.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-slate-600 text-sm">{label}</span>
              <ToggleSwitch on={secState[key]} onToggle={() => setSecState(p => ({ ...p, [key]: !p[key] }))} />
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          className="px-6 py-2.5 text-sm font-medium rounded-lg bg-teal-500 hover:bg-teal-600 text-white"
        >
          {saved ? '✓ Saved!' : 'Save Changes'}
        </button>
      </div>
    </PageWrapper>
  );
}
