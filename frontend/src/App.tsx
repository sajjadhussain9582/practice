import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider } from "./context/AuthProvider";
import { useAuth } from "./context/useAuth";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import EmployeeLayout from "./components/EmployeeLayout";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Attendance from "./pages/Attendance";
import OvertimeAdjustments from "./pages/OvertimeAdjustments";
import Payroll from "./pages/Payroll";
import Documents from "./pages/Documents";
import Leave from "./pages/Leave";
import Organizations from "./pages/Organizations";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Shifts from "./pages/Shifts";
import Configuration from "./pages/Configuration";
import HrProfile from "./pages/HrProfile";
import EmployeeHistory from "./pages/EmployeeHistory";
import HrDashboard from "./pages/HrDashboard";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import EmpDashboard from "./pages/employee/EmpDashboard";
import EmpAttendance from "./pages/employee/EmpAttendance";
import EmpLeave from "./pages/employee/EmpLeave";
import EmpPayslips from "./pages/employee/EmpPayslips";
import EmpDocuments from "./pages/employee/EmpDocuments";
import EmpProfile from "./pages/employee/EmpProfile";
import Onboarding from "./pages/employee/Onboarding";
import SelectOrganization from "./pages/SelectOrganization";
import type { AuthUser } from "./context/authContext";

function isStaffRole(role: AuthUser["role"] | undefined): boolean {
  return role === "SUPER_ADMIN" || role === "HR_ADMIN";
}

function RouteLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="flex items-center gap-3 text-slate-500">
        <div className="w-4 h-4 rounded-full border-2 border-teal-500 border-t-transparent animate-spin" />
        <span className="text-sm">Loading session...</span>
      </div>
    </div>
  );
}

function AdminGuard({ children }: { children: ReactNode }) {
  const { session, user, authReady } = useAuth();
  if (!authReady) return <RouteLoading />;
  if (!session?.access_token) return <Navigate to="/login" replace />;
  if (user?.role === "EMPLOYEE") return <Navigate to="/employee" replace />;
  return <>{children}</>;
}

function RoleGuard({
  roles,
  children,
}: {
  roles: Array<AuthUser["role"]>;
  children: ReactNode;
}) {
  const { session, user, authReady } = useAuth();
  if (!authReady) return <RouteLoading />;
  if (!session?.access_token) return <Navigate to="/login" replace />;
  if (!user?.role || !roles.includes(user.role)) {
    return (
      <Navigate to={user?.role === "EMPLOYEE" ? "/employee" : "/"} replace />
    );
  }
  return <>{children}</>;
}

function StaffDashboard() {
  const { user } = useAuth();
  return user?.role === "SUPER_ADMIN" ? <Dashboard /> : <HrDashboard />;
}

function EmployeeGuard({ children }: { children: ReactNode }) {
  const { session, user, authReady } = useAuth();
  const location = useLocation();
  if (!authReady) return <RouteLoading />;
  if (!session?.access_token) return <Navigate to="/login" replace />;
  if (isStaffRole(user?.role)) return <Navigate to="/" replace />;

  const isOnboardingPath = location.pathname.startsWith("/onboarding");

  if (user?.onboardingCompleted === false && !isOnboardingPath) {
    return <Navigate to="/onboarding" replace />;
  }
  if (user?.onboardingCompleted === true && isOnboardingPath) {
    return <Navigate to="/employee" replace />;
  }

  return <>{children}</>;
}

function getAuthenticatedHomePath(user: AuthUser | null): string {
  if (!user) return "/";
  if (user.role === "EMPLOYEE") return "/employee";
  if (user.role === "HR_ADMIN" && !user.orgId) return "/select-organization";
  return "/";
}

function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { session, user, authReady } = useAuth();
  if (!authReady) return <RouteLoading />;
  if (session?.access_token) {
    return <Navigate to={getAuthenticatedHomePath(user)} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnlyRoute>
                <Login />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <GuestOnlyRoute>
                <Signup />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <GuestOnlyRoute>
                <ForgotPassword />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <GuestOnlyRoute>
                <ResetPassword />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/select-organization"
            element={
              <RoleGuard roles={["HR_ADMIN"]}>
                <SelectOrganization />
              </RoleGuard>
            }
          />

          {/* HR Admin routes */}
          <Route
            path="/"
            element={
              <AdminGuard>
                <Layout />
              </AdminGuard>
            }
          >
            <Route index element={<StaffDashboard />} />
            <Route
              path="organizations"
              element={
                <RoleGuard roles={["SUPER_ADMIN"]}>
                  <Organizations />
                </RoleGuard>
              }
            />
            <Route
              path="employees"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Employees />
                </RoleGuard>
              }
            />
            <Route
              path="employees/:id/history"
              element={
                <RoleGuard roles={["HR_ADMIN", "SUPER_ADMIN"]}>
                  <EmployeeHistory />
                </RoleGuard>
              }
            />
            <Route
              path="attendance"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Attendance />
                </RoleGuard>
              }
            />
            <Route
              path="overtime-adjustments"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <OvertimeAdjustments />
                </RoleGuard>
              }
            />
            <Route
              path="payroll"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Payroll />
                </RoleGuard>
              }
            />
            <Route
              path="documents"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Documents />
                </RoleGuard>
              }
            />
            <Route
              path="leave"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Leave />
                </RoleGuard>
              }
            />
            <Route
              path="shifts"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Shifts />
                </RoleGuard>
              }
            />
            <Route
              path="configuration"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Configuration />
                </RoleGuard>
              }
            />
            <Route
              path="analytics"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <Analytics />
                </RoleGuard>
              }
            />
            <Route
              path="settings"
              element={
                <RoleGuard roles={["SUPER_ADMIN", "HR_ADMIN"]}>
                  <Settings />
                </RoleGuard>
              }
            />
            <Route
              path="profile"
              element={
                <RoleGuard roles={["HR_ADMIN"]}>
                  <HrProfile />
                </RoleGuard>
              }
            />
          </Route>

          {/* Employee Self-Service routes */}
          <Route
            path="employee"
            element={
              <EmployeeGuard>
                <EmployeeLayout />
              </EmployeeGuard>
            }
          >
            <Route index element={<EmpDashboard />} />
            <Route path="attendance" element={<EmpAttendance />} />
            <Route path="leave" element={<EmpLeave />} />
            <Route path="payslips" element={<EmpPayslips />} />
            <Route path="documents" element={<EmpDocuments />} />
            <Route path="profile" element={<EmpProfile />} />
          </Route>
          <Route
            path="onboarding"
            element={
              <EmployeeGuard>
                <EmployeeLayout />
              </EmployeeGuard>
            }
          >
            <Route index element={<Onboarding />} />
          </Route>

          <Route
            path="*"
            element={
              <ProtectedRoute>
                <Navigate to="/" replace />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
