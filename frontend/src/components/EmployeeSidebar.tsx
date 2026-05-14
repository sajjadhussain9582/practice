import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Clock,
  CalendarDays,
  DollarSign,
  FolderOpen,
  UserCircle,
  Building2,
  X,
  LogOut,
} from "lucide-react";
import { useAuth } from "../context/useAuth";

const nav = [
  { to: "/employee", icon: LayoutDashboard, label: "My Dashboard" },
  { to: "/employee/attendance", icon: Clock, label: "My Attendance" },
  { to: "/employee/leave", icon: CalendarDays, label: "My Leave" },
  // { to: '/employee/payslips', icon: DollarSign, label: 'My Payslips' },
  { to: "/employee/documents", icon: FolderOpen, label: "My Documents" },
  { to: "/employee/profile", icon: UserCircle, label: "My Profile" },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
    isActive
      ? "bg-teal-500/20 text-teal-400 border border-teal-500/25"
      : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
  }`;

interface EmployeeSidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function EmployeeSidebar({
  open,
  onClose,
}: EmployeeSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const navDisabled = user?.onboardingCompleted === false;

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const initials =
    user?.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2) ?? "SC";

  return (
    <aside
      style={{ transition: "transform 0.3s ease" }}
      className={`fixed left-0 top-0 h-screen w-56 flex flex-col bg-[#0f1117] border-r border-[#1e2232] z-40
        ${open ? "translate-x-0" : "-translate-x-full"}`}
    >
      <div className="flex items-center justify-between px-4 py-5 border-b border-[#1e2232]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-teal-500 flex items-center justify-center flex-shrink-0">
            <Building2 size={16} className="text-white" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-tight">
              TeamOps
            </p>
            <p className="text-teal-400 text-[11px]">Employee Portal</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="md:hidden p-1 text-slate-500 hover:text-slate-300"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2">
          My Workspace
        </p>
        <div
          className={navDisabled ? "pointer-events-none opacity-35 select-none" : undefined}
          title={navDisabled ? "Complete onboarding to access the dashboard" : undefined}
        >
          {nav.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/employee"}
              className={linkClass}
              onClick={onClose}
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="px-4 py-4 border-t border-[#1e2232]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-teal-500/20 border border-teal-500/30 flex items-center justify-center flex-shrink-0">
            <span className="text-teal-400 text-xs font-bold">{initials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-200 text-sm font-medium truncate">
              {user?.name ?? "Employee"}
            </p>
            <p className="text-slate-500 text-[11px] truncate">Employee</p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="text-slate-500 hover:text-red-400 p-1 rounded cursor-pointer flex-shrink-0"
            style={{ transition: "color 0.15s" }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
