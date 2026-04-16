import type { ReactNode } from 'react';
import { Building2, Users, ShieldCheck, BarChart3, Clock } from 'lucide-react';

const features = [
  { icon: Users, text: 'Smart Employee Directory' },
  { icon: Clock, text: 'Automated Attendance Tracking' },
  { icon: BarChart3, text: 'AI-Powered HR Analytics' },
  { icon: ShieldCheck, text: 'Compliance & Audit Trail' },
];

interface AuthLayoutProps {
  children: ReactNode;
  title: string;
  subtitle: string;
}

export default function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex bg-slate-50">
      <div
        className="hidden lg:flex lg:w-[46%] xl:w-[42%] flex-col justify-between p-10 relative overflow-hidden"
        style={{ background: 'linear-gradient(145deg, #0d9488 0%, #14b8a6 45%, #0891b2 100%)' }}
      >
        <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full bg-white/10" />
        <div className="absolute top-1/3 -right-16 w-56 h-56 rounded-full bg-white/10" />
        <div className="absolute -bottom-16 left-1/4 w-64 h-64 rounded-full bg-white/10" />

        <div className="relative flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">
            <Building2 size={20} className="text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-lg leading-tight">TeamOps</p>
            <p className="text-teal-100 text-xs">HR Management Platform</p>
          </div>
        </div>

        <div className="relative">
          <h1 className="text-white text-4xl font-bold leading-snug mb-4">
            Manage your team<br />smarter & faster
          </h1>
          <p className="text-teal-100 text-base mb-8 leading-relaxed">
            An agentic HR platform that automates payroll, attendance, leave, and compliance — so you can focus on your people.
          </p>
          <div className="space-y-3">
            {features.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center flex-shrink-0">
                  <Icon size={14} className="text-white" />
                </div>
                <span className="text-teal-50 text-sm">{text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-teal-200 text-xs">
          © 2026 TeamOps HR. All rights reserved.
        </p>
      </div>

      <div className="flex-1 flex flex-col">
        <div className="lg:hidden flex items-center gap-3 px-6 pt-6 pb-4"
          style={{ background: 'linear-gradient(135deg, #0d9488, #14b8a6)' }}>
          <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
            <Building2 size={16} className="text-white" />
          </div>
          <span className="text-white font-bold text-base">TeamOps HR</span>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-md">
            <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
              <div className="px-8 pt-8 pb-6"
                style={{ background: 'linear-gradient(135deg, #0d9488 0%, #14b8a6 60%, #2dd4bf 100%)' }}>
                <h2 className="text-white text-2xl font-bold">{title}</h2>
                <p className="text-teal-100 text-sm mt-1">{subtitle}</p>
              </div>

              <div className="px-8 py-7">
                {children}
              </div>
            </div>

         
          </div>
        </div>
      </div>
    </div>
  );
}
