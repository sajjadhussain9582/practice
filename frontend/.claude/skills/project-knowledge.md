# TeamOps HRMS Frontend — Agent Knowledge Base

## Project Identity
- Name: TeamOps Frontend (multi-tenant HRMS SPA)
- Framework: React 19 + TypeScript (strict, ESM)
- Build: Vite 8 + @tailwindcss/vite (Tailwind v4)
- Routing: react-router-dom v7
- State: React Context API only (no Redux, no React Query)
- Auth: Supabase JS client + custom backend JWT
- Charts: recharts | Icons: lucide-react | Utilities: clsx, date-fns

## Absolute Paths
- Root: /home/hp/Desktop/projects-sh/HRMS/Agentic-HR-Team-Operations/frontend
- API client: src/lib/api.ts
- Auth context: src/context/AuthProvider.tsx
- App routes: src/App.tsx
- Types (API DTOs): src/lib/api.ts
- Types (UI/legacy): src/types/index.ts

## Folder Map
src/
  main.tsx                  → createRoot + ErrorBoundary wrap
  App.tsx                   → ALL routes, role guards, BrowserRouter
  lib/
    api.ts                  → single fetch wrapper + ALL endpoint groups + DTO types
    supabase.ts             → getSupabase() singleton + isSupabaseConfigured()
    employeeAdapters.ts     → date/time formatters (formatTime12h, formatYmd, etc.)
  context/
    authContext.ts          → createContext + AuthUser type
    AuthProvider.tsx        → session hydration, login, logout, selectOrg
    useAuth.ts              → hook wrapper (ALWAYS use this in components)
  components/
    Layout.tsx              → HR/Super shell (sidebar + header)
    Sidebar.tsx             → HR/Super nav links
    EmployeeLayout.tsx      → Employee shell
    EmployeeSidebar.tsx     → Employee nav links
    AuthLayout.tsx          → Login/signup shell
    ProtectedRoute.tsx      → generic auth gate
    ErrorBoundary.tsx       → top-level error boundary
    ui.tsx                  → shared primitives (Badge, Card, etc.)
    ui/dialog.tsx
    ui/sheet.tsx
  pages/
    Dashboard.tsx           → SUPER_ADMIN dashboard
    HrDashboard.tsx         → HR_ADMIN dashboard
    Employees.tsx
    Attendance.tsx
    Payroll.tsx
    Leave.tsx
    Organizations.tsx       → SUPER_ADMIN only
    Analytics.tsx
    Documents.tsx
    Settings.tsx
    SelectOrganization.tsx  → HR_ADMIN org picker
    auth/
      Login.tsx
      Signup.tsx
      ForgotPassword.tsx
      ResetPassword.tsx
    employee/
      EmpDashboard.tsx
      EmpAttendance.tsx
      EmpLeave.tsx
      EmpPayslips.tsx
      EmpDocuments.tsx
      EmpProfile.tsx
  types/index.ts            → UI display types (LEGACY — prefer api.ts DTOs)
  data/mockData.ts          → legacy mock data

## Route Map
Public:          /login | /signup | /forgot-password | /reset-password
HR org picker:   /select-organization  (RoleGuard)
Admin shell:     /          → Layout (AdminGuard — bounces EMPLOYEE → /employee)
  /             → StaffDashboard (Dashboard if SUPER_ADMIN, HrDashboard if HR_ADMIN)
  /organizations → SUPER_ADMIN only
  /employees | /attendance | /payroll | /leave | /analytics → HR_ADMIN only
  /settings     → SUPER_ADMIN + HR_ADMIN
Employee shell: /employee  → EmployeeLayout (EmployeeGuard — bounces staff → /)
  /employee             → EmpDashboard
  /employee/attendance | /leave | /payslips | /documents | /profile

## Auth Rules
- Always consume auth via useAuth() from src/context/useAuth.ts
- Check authReady before any redirect logic (prevents flash redirects)
- user.role is the ONLY source of truth for RBAC
- LocalStorage keys (defined as constants — never hardcode strings):
    teamops.auth.access_token
    teamops.auth.user

## Two Type Systems — Critical
API DTO types  → live in src/lib/api.ts, use Prisma enum casing ('PRESENT' | 'ABSENT')
UI display types → live in src/types/index.ts, use human strings ('Present' | 'Absent')
Rule: NEW code always uses API DTO types from lib/api.ts.
      src/types/index.ts is legacy — only used by mockData.ts and old pages.
      Never mix both in the same component without an adapter function.

## API Client Contract
- Single request<T>() helper in src/lib/api.ts using native fetch (no axios)
- Token resolution: localStorage ACCESS_TOKEN_KEY first → Supabase session fallback
- Success shape: parsed JSON body
- Error shape: throws Error(body.error ?? 'HTTP <status>') — catch in component
- No-cache endpoints: attendance.list, attendance.my, attendance.today, clockIn, clockOut, dashboard.stats
- Query strings: toQueryString(params) helper — drops undefined values
- API URL: always import.meta.env.VITE_API_URL (never hardcode)

## Endpoint Groups in api.ts
auth           → login, me, selectOrganization, changePassword
organizations  → super-admin org CRUD + assignHrAdmin
employees      → list, get, create, update, deactivate
attendance     → list, my, today, clockIn, clockOut
payroll        → list, my, run
leave          → list, balances, my, myBalance, request, approve, reject
documents      → list, upload, delete
dashboard      → stats, myStats, auditLogs

## Styling Rules
- Tailwind v4 utility classes ONLY
- No CSS modules, no styled-components, no inline style objects
- No tailwind.config.js — config is inline in index.css
- Color palette: teal (accents, spinners), slate (neutrals)

## Scripts
npm run dev      → Vite dev server (port 5173)
npm run build    → tsc -b && vite build
npm run lint     → ESLint
npm run preview  → preview built bundle

## Environment Variables
VITE_API_URL           → backend base URL (default http://localhost:4000)
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
