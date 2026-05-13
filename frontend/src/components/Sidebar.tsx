import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Clock,
  DollarSign,
  CalendarDays,
  BarChart3,
  Settings,
  Building2,
  X,
  LogOut,
  UserCircle,
  Briefcase,
  Timer,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import { useAuth } from "../context/useAuth";

const superAdminMainNav = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/organizations", icon: Briefcase, label: "Organizations" },
];

const hrAdminMainNav = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/employees", icon: Users, label: "Employees" },
  { to: "/attendance", icon: Clock, label: "Attendance" },
  { to: "/overtime-adjustments", icon: Timer, label: "OT & Adjustments" },
  { to: "/configuration", icon: SlidersHorizontal, label: "Configuration" },
  // { to: "/payroll", icon: DollarSign, label: "Payroll" },
  { to: "/documents", icon: FileText, label: "Documents" },
  { to: "/leave", icon: CalendarDays, label: "Leave Management" },
];

const hrAdminMgmtNav = [
  { to: "/analytics", icon: BarChart3, label: "Analytics" },
];

const sysNav = [
  { to: "/profile", icon: UserCircle, label: "My Profile" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
    isActive
      ? "bg-teal-500/20 text-teal-400 border border-teal-500/25"
      : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
  }`;

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const mainNav =
    user?.role === "SUPER_ADMIN" ? superAdminMainNav : hrAdminMainNav;
  const mgmtNav = user?.role === "SUPER_ADMIN" ? [] : hrAdminMgmtNav;

  return (
    <aside
      style={{ transition: "transform 0.3s ease" }}
      className={`fixed left-0 top-0 h-screen w-56 flex flex-col bg-[#0f1117] border-r border-[#1e2232] z-40
        ${open ? "translate-x-0" : "-translate-x-full"}`}
    >
      <div className="flex items-center justify-between px-4 py-5 border-b border-[#1e2232]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-teal-500 flex items-center justify-center shrink-0">
            <Building2 size={16} className="text-white" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm leading-tight">
              TeamOps
            </p>
            <p className="text-slate-500 text-[11px]">HR Management</p>
            <p className="text-teal-300 text-[11px] mt-1 truncate">
              {user?.role === "SUPER_ADMIN"
                ? "Platform-wide"
                : (user?.org?.name ?? "No active organization")}
            </p>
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
          Main
        </p>
        {mainNav.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={linkClass}
            onClick={onClose}
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}

        {mgmtNav.length > 0 && (
          <>
            <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2 mt-5">
              Management
            </p>
            {mgmtNav.map(({ to, icon: Icon, label }) => (
              <NavLink key={to} to={to} className={linkClass} onClick={onClose}>
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </>
        )}

        <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2 mt-5">
          System
        </p>
        {sysNav.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} className={linkClass} onClick={onClose}>
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-[#1e2232]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-teal-500/20 border border-teal-500/30 flex items-center justify-center shrink-0">
            <span className="text-teal-400 text-xs font-bold">
              {user?.name
                ?.split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2) ?? "JD"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-200 text-sm font-medium truncate">
              {user?.name ?? "John Doe"}
            </p>
            <p className="text-slate-500 text-[11px] truncate">
              {user?.role ?? "HR Admin"}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="text-slate-500 hover:text-red-400 p-1 rounded cursor-pointer shrink-0"
            style={{ transition: "color 0.15s" }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
