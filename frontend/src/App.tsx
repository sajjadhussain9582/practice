import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider } from './context/AuthProvider';
import { useAuth } from './context/useAuth';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import EmployeeLayout from './components/EmployeeLayout';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Attendance from './pages/Attendance';
import Payroll from './pages/Payroll';
import Leave from './pages/Leave';
import Documents from './pages/Documents';
import Organizations from './pages/Organizations';
import Analytics from './pages/Analytics';
import Compliance from './pages/Compliance';
import Settings from './pages/Settings';
import Login from './pages/auth/Login';
import Signup from './pages/auth/Signup';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';
import EmpDashboard from './pages/employee/EmpDashboard';
import EmpAttendance from './pages/employee/EmpAttendance';
import EmpLeave from './pages/employee/EmpLeave';
import EmpPayslips from './pages/employee/EmpPayslips';
import EmpDocuments from './pages/employee/EmpDocuments';
import EmpProfile from './pages/employee/EmpProfile';
import SelectOrganization from './pages/SelectOrganization';
import type { AuthUser } from './context/authContext';

function isStaffRole(role: AuthUser['role'] | undefined): boolean {
  return role === 'SUPER_ADMIN' || role === 'HR_ADMIN';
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
  const location = useLocation();
  const isOrgSelectionRoute = location.pathname === '/select-organization';
  const isOrganizationsRoute = location.pathname === '/organizations';
  if (!authReady) return <RouteLoading />;
  if (!session?.access_token) return <Navigate to="/login" replace />;
  if (user?.role === 'EMPLOYEE') return <Navigate to="/employee" replace />;
  
  // SUPER_ADMINs without an org should be sent to the picker,
  // but the picker and organizations routes themselves must be allowed to render.
  if (user?.role === 'SUPER_ADMIN' && !user?.orgId && !isOrgSelectionRoute && !isOrganizationsRoute) {
    return <Navigate to="/select-organization" replace />;
  }
  
  return <>{children}</>;
}

function EmployeeGuard({ children }: { children: ReactNode }) {
  const { session, user, authReady } = useAuth();
  if (!authReady) return <RouteLoading />;
  if (!session?.access_token) return <Navigate to="/login" replace />;
  if (isStaffRole(user?.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/select-organization" element={
            <AdminGuard>
              <SelectOrganization />
            </AdminGuard>
          } />

          {/* HR Admin routes */}
          <Route path="/" element={
            <AdminGuard>
              <Layout />
            </AdminGuard>
          }>
            <Route index element={<Dashboard />} />
            <Route path="organizations" element={<Organizations />} />
            <Route path="employees" element={<Employees />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="payroll" element={<Payroll />} />
            <Route path="leave" element={<Leave />} />
            <Route path="documents" element={<Documents />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="compliance" element={<Compliance />} />
            <Route path="settings" element={<Settings />} />
          </Route>

          {/* Employee Self-Service routes */}
          <Route path="/employee" element={
            <EmployeeGuard>
              <EmployeeLayout />
            </EmployeeGuard>
          }>
            <Route index element={<EmpDashboard />} />
            <Route path="attendance" element={<EmpAttendance />} />
            <Route path="leave" element={<EmpLeave />} />
            <Route path="payslips" element={<EmpPayslips />} />
            <Route path="documents" element={<EmpDocuments />} />
            <Route path="profile" element={<EmpProfile />} />
          </Route>

          <Route path="*" element={
            <ProtectedRoute>
              <Navigate to="/" replace />
            </ProtectedRoute>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
