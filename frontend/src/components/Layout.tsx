import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu, Building2 } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import Sidebar from './Sidebar';

export default function Layout() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const handler = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  const handleNavClose = () => {
    if (isMobile) setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {sidebarOpen && isMobile && (
        <div
          className="fixed inset-0 bg-black/40 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar open={sidebarOpen} onClose={handleNavClose} />

      <div
        className="flex-1 flex flex-col min-w-0"
        style={{ marginLeft: sidebarOpen && !isMobile ? '224px' : 0, transition: 'margin-left 0.3s ease' }}
      >
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 h-14 flex items-center gap-3 px-4 shadow-sm">
          <button
            onClick={() => setSidebarOpen(v => !v)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 flex-shrink-0"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2 md:hidden">
            <div className="w-6 h-6 rounded-md bg-teal-500 flex items-center justify-center">
              <Building2 size={13} className="text-white" />
            </div>
            <span className="font-semibold text-slate-800 text-sm">TeamOps</span>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 ml-auto">
            <span className="font-medium text-slate-700">
              {user?.role === 'SUPER_ADMIN' ? 'Scope:' : 'Active org:'}
            </span>
            <span className="px-2 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-100">
              {user?.role === 'SUPER_ADMIN'
                ? 'Platform-wide'
                : user?.org?.name ?? 'Select an organization'}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
