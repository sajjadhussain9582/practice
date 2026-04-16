import type { ReactNode } from 'react';
import { clsx } from 'clsx';


export function PageWrapper({ children }: { children: ReactNode }) {
  return <div className="page-enter p-4 sm:p-6 w-full">{children}</div>;
}


interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  subtitleColor?: string;
  icon: ReactNode;
  iconBg?: string;
  gradient?: boolean;
}

export function StatCard({
  title, value, subtitle, subtitleColor = 'text-slate-400',
  icon, iconBg = 'bg-teal-50', gradient = false,
}: StatCardProps) {
  if (gradient) {
    return (
      <div className="relative overflow-hidden rounded-xl p-5 flex items-start justify-between shadow-sm"
        style={{ background: 'linear-gradient(135deg, #0d9488 0%, #14b8a6 50%, #2dd4bf 100%)' }}>
        <div className="absolute -top-4 -right-4 w-24 h-24 rounded-full bg-white/10" />
        <div className="absolute -bottom-6 -right-2 w-16 h-16 rounded-full bg-white/10" />
        <div className="relative">
          <p className="text-teal-100 text-sm mb-1">{title}</p>
          <p className="text-white text-2xl font-bold">{value}</p>
          {subtitle && <p className="text-teal-100 text-xs mt-1">{subtitle}</p>}
        </div>
        <div className="relative w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center flex-shrink-0">
          <div className="[&>svg]:text-white">{icon}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between shadow-sm">
      <div>
        <p className="text-slate-500 text-sm mb-1">{title}</p>
        <p className="text-slate-900 text-2xl font-bold">{value}</p>
        {subtitle && <p className={clsx('text-xs mt-1', subtitleColor)}>{subtitle}</p>}
      </div>
      <div className={clsx('w-10 h-10 rounded-lg flex items-center justify-center', iconBg)}>
        {icon}
      </div>
    </div>
  );
}


const statusMap: Record<string, string> = {
  Active: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-500 border border-slate-200',
  'On Leave': 'bg-amber-50 text-amber-600 border border-amber-200',
  Present: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  Late: 'bg-amber-50 text-amber-600 border border-amber-200',
  Absent: 'bg-red-50 text-red-600 border border-red-200',
  'Half Day': 'bg-purple-50 text-purple-600 border border-purple-200',
  Processed: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  Pending: 'bg-amber-50 text-amber-600 border border-amber-200',
  Failed: 'bg-red-50 text-red-600 border border-red-200',
  Approved: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  Rejected: 'bg-red-50 text-red-600 border border-red-200',
  'High Risk': 'bg-red-50 text-red-600 border border-red-200',
  'Medium Risk': 'bg-amber-50 text-amber-600 border border-amber-200',
  'Low Risk': 'bg-emerald-50 text-emerald-600 border border-emerald-200',
};

export function Badge({ status }: { status: string }) {
  return (
    <span className={clsx('px-2.5 py-0.5 rounded-md text-xs font-medium', statusMap[status] ?? 'bg-slate-100 text-slate-500')}>
      {status}
    </span>
  );
}


const avatarColors = [
  'bg-teal-100 text-teal-700',
  'bg-purple-100 text-purple-700',
  'bg-blue-100 text-blue-700',
  'bg-amber-100 text-amber-700',
  'bg-pink-100 text-pink-700',
  'bg-indigo-100 text-indigo-700',
];

function colorForInitials(initials: string) {
  const idx = (initials.charCodeAt(0) + (initials.charCodeAt(1) || 0)) % avatarColors.length;
  return avatarColors[idx];
}

export function Avatar({ initials, name, subtitle, size = 'md' }: {
  initials: string; name?: string; subtitle?: string; size?: 'sm' | 'md';
}) {
  const sz = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';
  return (
    <div className="flex items-center gap-2.5">
      <div className={clsx('rounded-full flex items-center justify-center font-bold flex-shrink-0', sz, colorForInitials(initials))}>
        {initials}
      </div>
      {name && (
        <div>
          <p className="text-slate-800 text-sm font-medium">{name}</p>
          {subtitle && <p className="text-slate-400 text-xs">{subtitle}</p>}
        </div>
      )}
    </div>
  );
}


export function PageHeader({ title, subtitle, children, searchPlaceholder, searchValue, onSearch }: {
  title: string; subtitle?: string; children?: ReactNode;
  searchPlaceholder?: string; searchValue?: string; onSearch?: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
      <div>
        <h1 className="text-slate-900 text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-slate-500 text-sm mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {searchPlaceholder && onSearch && (
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={e => onSearch(e.target.value)}
            className="bg-white border border-slate-200 text-slate-700 placeholder-slate-400 text-sm rounded-lg px-4 py-2 w-52 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
          />
        )}
        {children}
      </div>
    </div>
  );
}


export function Modal({ isOpen, onClose, title, children }: {
  isOpen: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-[2px] animate-[fadeIn_0.2s_ease]" onClick={onClose} />
      <div className="relative z-10 flex min-h-[calc(100dvh-2rem)] items-start justify-center sm:items-center">
        <div className="relative flex w-full max-w-lg max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl animate-[fadeInUp_0.25s_ease]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-slate-900 font-semibold text-base">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">&times;</button>
        </div>
        <div className="min-h-0 overflow-y-auto px-6 py-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
