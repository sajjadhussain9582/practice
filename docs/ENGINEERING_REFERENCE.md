# TeamOps HRMS — Engineering Reference

A complete technical reference for engineers joining the project. Covers architecture, data model, every API route, the biometric attendance pipeline, the leave engine, and the rules that govern how they work.

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Tech Stack](#2-tech-stack)
3. [Repository Structure](#3-repository-structure)
4. [Database Schema](#4-database-schema)
5. [Authentication & Authorization](#5-authentication--authorization)
6. [API Reference](#6-api-reference)
7. [Frontend Architecture](#7-frontend-architecture)
8. [Biometric Attendance Pipeline](#8-biometric-attendance-pipeline)
9. [Leave Engine](#9-leave-engine)
10. [Adding a New Feature — Checklist](#10-adding-a-new-feature--checklist)
11. [Environment Variables](#11-environment-variables)
12. [Known Gotchas & Decisions](#12-known-gotchas--decisions)

---

## 1. System Overview

TeamOps is a **multi-tenant HR Management System**. Every piece of data (employees, attendance, leave, payroll, documents) is scoped to an `orgId`. There is no cross-tenant data leakage — queries that don't scope to `orgId` are a bug.

**Three roles:**

| Role | Description | orgId | employeeId |
|---|---|---|---|
| `SUPER_ADMIN` | Platform owner. Manages orgs and HR admins. | `null` | `null` |
| `HR_ADMIN` | Admin for one organization. Full CRUD on their org. | set | `null` |
| `EMPLOYEE` | Self-service access to own attendance, leave, payroll, docs. | set | set |

**Core modules:**
- **Attendance** — biometric ZKTeco device polling + employee clock-in/out, shift policies, overtime
- **Leave** — policy-based waterfall leave consumption, unpaid leave support
- **Payroll** — payroll records and payslips
- **Documents** — file upload/download via Supabase Storage
- **Onboarding** — employee profile completion before portal access
- **Organizations** — SUPER_ADMIN management of tenants and HR admins

---

## 2. Tech Stack

### Backend (`backend/`)

| Layer | Technology |
|---|---|
| Runtime | Node.js 22, TypeScript 5 |
| Framework | Express 4 |
| ORM | Prisma 6 + PostgreSQL (hosted on Supabase) |
| Auth | Custom JWT (`jsonwebtoken`) + argon2 password hashing |
| Validation | Zod |
| Queue | BullMQ + ioredis (Redis) |
| Scheduling | node-cron |
| Biometric devices | zkteco-js |
| File upload | multer (memory storage) |
| File storage | Supabase Storage |
| Notifications | nodemailer (SMTP) or console fallback |
| Date/timezone | date-fns, date-fns-tz |
| Dev server | tsx watch |

### Frontend (`frontend/`)

| Layer | Technology |
|---|---|
| Runtime | Vite 8, TypeScript 6 |
| Framework | React 19 |
| Routing | React Router DOM v7 |
| Styling | Tailwind CSS v4 (inline config in `index.css`, no `tailwind.config.js`) |
| Charts | Recharts |
| Icons | Lucide React |
| Supabase client | @supabase/supabase-js (optional, for auth SSO) |
| API client | Custom `request<T>()` function in `src/lib/api.ts` |

---

## 3. Repository Structure

```
/ (repo root)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          ← single source of truth for the DB
│   │   └── seed.ts                ← seed script (creates SUPER_ADMIN + demo data)
│   ├── scripts/
│   │   └── create-super-admin.ts  ← npm run create-super-admin
│   └── src/
│       ├── index.ts               ← Express app entry: middleware, route mounting, startup
│       ├── lib/
│       │   ├── prisma.ts          ← Prisma singleton (never create a second instance)
│       │   ├── audit.ts           ← createAuditLog() helper
│       │   ├── datetime.ts        ← logicalDateKey(), localDayStart() — timezone-aware date math
│       │   ├── resolveAccessToken.ts ← 3-strategy token resolution (custom JWT → Supabase JWT → Supabase REST)
│       │   ├── supabaseAdmin.ts   ← service-role client, upsertSupabaseAuthUser()
│       │   └── supabaseStorage.ts ← uploadStorageObject(), replaceStorageObject(), buildStoragePath(), etc.
│       ├── middleware/
│       │   ├── authenticate.ts    ← verifies token, attaches req.user: JwtPayload
│       │   ├── roleGuard.ts       ← requireRole(...roles), requireOrgAccess()
│       │   └── upload.ts          ← multer memory-storage, uploadSingleFile()
│       ├── routes/
│       │   ├── auth.ts            ← /api/auth/*
│       │   ├── organizations.ts   ← /api/super/organizations/*
│       │   ├── employees.ts       ← /api/employees/*
│       │   ├── attendance.ts      ← /api/attendance/*
│       │   ├── payroll.ts         ← /api/payroll/*
│       │   ├── leave.ts           ← /api/leave/*
│       │   ├── documents.ts       ← /api/documents/*
│       │   ├── dashboard.ts       ← /api/dashboard/*
│       │   ├── device.routes.ts   ← /api/devices/*
│       │   ├── shifts.ts          ← /api/shifts/*
│       │   ├── departments.ts     ← /api/departments/*
│       │   ├── job-roles.ts       ← /api/job-roles/*
│       │   ├── leave-policies.ts  ← /api/leave-policies/*
│       │   └── onboarding.routes.ts ← /api/onboarding/*
│       ├── services/
│       │   ├── AttendanceEngine.ts   ← core attendance record creation logic
│       │   ├── LeaveEngine.ts        ← consumeLeave(), reverseLeave()
│       │   ├── onboarding.service.ts ← onboarding submission, avatar repair
│       │   ├── jobs/
│       │   │   └── sync-scheduler.service.ts ← node-cron: device polling + reconciliation
│       │   ├── queue/
│       │   │   ├── attendance-queue.ts  ← BullMQ queue definition
│       │   │   └── attendance-worker.ts ← BullMQ worker
│       │   ├── zkteco/
│       │   │   └── zkteco.device-service.ts ← ZKTeco device communication
│       │   └── notifications/
│       │       ├── index.ts           ← NotificationService
│       │       ├── config.ts          ← SMTP vs console provider selection
│       │       └── providers/         ← consoleProvider.ts, smtpProvider.ts
│       ├── types/
│       │   └── index.ts              ← Role, JwtPayload, Express namespace augment
│       └── validators/
│           └── onboarding.validators.ts
│
├── frontend/
│   └── src/
│       ├── main.tsx               ← React entry: <AuthProvider><RouterProvider>
│       ├── App.tsx                ← full route tree + guard components
│       ├── lib/
│       │   ├── api.ts             ← ALL API calls + DTO types (single source of truth)
│       │   └── employeeAdapters.ts ← display helpers (leaveTypeLabel, formatTimeFull, etc.)
│       ├── context/
│       │   ├── AuthProvider.tsx   ← manages token, localStorage, login/logout
│       │   └── useAuth.ts         ← exports useAuth() hook
│       ├── components/
│       │   ├── Layout.tsx         ← admin shell (Sidebar + topbar)
│       │   ├── EmployeeLayout.tsx ← employee shell (EmployeeSidebar + content)
│       │   ├── Sidebar.tsx        ← admin nav (role-aware: SUPER_ADMIN vs HR_ADMIN)
│       │   ├── EmployeeSidebar.tsx ← employee nav (locked when onboarding incomplete)
│       │   ├── Toast.tsx          ← toast notification system
│       │   ├── ProtectedRoute.tsx ← simple redirect guard
│       │   ├── ErrorBoundary.tsx
│       │   └── ui.tsx             ← shared primitives: StatCard, PageWrapper, etc.
│       └── pages/
│           ├── auth/              ← Login, Signup, ForgotPassword, ResetPassword
│           ├── Dashboard.tsx      ← routes to HrDashboard or SuperAdmin view by role
│           ├── HrDashboard.tsx    ← HR Admin home page
│           ├── Employees.tsx
│           ├── Attendance.tsx
│           ├── Leave.tsx          ← HR leave management (approve/reject)
│           ├── Payroll.tsx
│           ├── Documents.tsx
│           ├── Analytics.tsx
│           ├── Shifts.tsx
│           ├── Configuration.tsx
│           ├── Organizations.tsx  ← SUPER_ADMIN org management
│           ├── OvertimeAdjustments.tsx
│           ├── HrProfile.tsx
│           ├── SelectOrganization.tsx
│           ├── Compliance.tsx
│           ├── EmployeeHistory.tsx
│           └── employee/
│               ├── EmpDashboard.tsx
│               ├── EmpAttendance.tsx
│               ├── EmpLeave.tsx    ← leave request form + balance display
│               ├── EmpDocuments.tsx
│               ├── EmpPayslips.tsx
│               ├── EmpProfile.tsx
│               └── Onboarding.tsx ← multi-step onboarding form
│
└── docs/
    └── ENGINEERING_REFERENCE.md  ← this file
```

---

## 4. Database Schema

Read `backend/prisma/schema.prisma` before writing any query. Below is a model-by-model summary.

### Organization
```
id        String  PK
name      String
slug      String  UNIQUE  (URL-safe lowercase, e.g. "acme-corp")
industry  String?
plan      Enum    FREE | PRO | ENTERPRISE
```

### User
```
id                String  PK
email             String  UNIQUE
passwordHash      String
name              String
role              Enum    SUPER_ADMIN | HR_ADMIN | EMPLOYEE
orgId             String? FK → Organization (null for SUPER_ADMIN)
employeeId        String? FK → Employee (set for EMPLOYEE users)
isActive          Boolean
mustResetPassword Boolean  (true after SUPER_ADMIN creates HR admin)
lastLoginAt       DateTime?
```

### Employee
```
id              String   PK
orgId           String   FK → Organization
name, email, phone, location
status          Enum     ACTIVE | INACTIVE | TERMINATED
departmentId    String?  FK → Department
jobRoleId       String?  FK → JobRole
shiftPolicyId   String?  FK → ShiftPolicy
joinDate        DateTime?
avatarUrl       String?

-- Onboarding fields (filled via /api/onboarding/submit):
cnic, dob, age, gender, bloodGroup, maritalStatus, religion,
nationality, fatherHusbandName, parentOccupation,
emergencyContactName/Relation/Number, permanentAddress,
canContactEmployer, hasRelativeAtCompany, relativeDetails,
hasMedicalCondition, medicalCondition,
hasCriminalRecord, criminalDetails,
onboardingCompleted Boolean
```

### Department / JobRole
```
id    String PK
orgId String FK
name  String UNIQUE per org
_count.employees (virtual, included in GET responses)
```

### ShiftPolicy
```
id                       String  PK
orgId                    String  FK
name                     String
startTime                String  "HH:MM"
endTime                  String  "HH:MM"
timezone                 String  default "UTC"
graceMinutes             Int     default 0
halfDayThresholdMinutes  Int     default 240
isDefault                Boolean (only one per org)
breakPolicy              Enum    NONE | FIXED_MINUTES | FIXED_WINDOW | FLEXIBLE
breakMinutes             Int?    (FIXED_MINUTES / FLEXIBLE)
breakStartTime           String? (FIXED_WINDOW)
breakEndTime             String? (FIXED_WINDOW)
```

### AttendanceRecord
```
id            String   PK
orgId, employeeId
date          DateTime UTC midnight of the logical shift date
clockIn       DateTime?
clockOut      DateTime?
status        Enum     PRESENT | ABSENT | LATE | HALF_DAY | ON_LEAVE
grossHours    Float?
netHours      Float?
overtimeHours Float?
isHalfDay     Boolean
editedByHr    Boolean  (when true, reconciliation skips this record)
```

### AttendanceLog (raw device events)
```
id           String  PK
orgId        String
deviceId     String  FK → Device
deviceUserId String  (raw user ID from the biometric device)
timestamp    DateTime
rawPayload   Json
processed    Boolean default false
```

### Device
```
id             String  PK
orgId          String  FK
name           String
ipAddress      String
port           Int     default 4370
status         Enum    ONLINE | OFFLINE
connectionMode Enum    PULL | PUSH
```

### LeaveRequest
```
id           String  PK
orgId, employeeId
type         Enum    ANNUAL_LEAVE | SICK_LEAVE | PERSONAL_LEAVE | MATERNITY_PATERNITY
policyId     String? FK → OrgLeavePolicy (null for legacy type-based requests)
startDate, endDate DateTime
days         Int
status       Enum    PENDING | APPROVED | REJECTED
reason       String?
isUnpaid     Boolean  (true when days > remaining balance)
attachmentUrl, attachmentPath String?
reviewedBy   String?  (email of HR admin who actioned it)
reviewNote   String?
```

### OrgLeavePolicy  ⚠️ accessed via `prisma as any`
```
id               String  PK
orgId            String  FK
name             String  (e.g. "Annual Leave", "Sick Leave", "Casual Leave")
totalDays        Int
isCasualFallback Boolean (only one per org — the overflow bucket)
sortOrder        Int     (consumption order in waterfall; lower = consumed first)
```

### EmployeeLeaveBalance  ⚠️ accessed via `prisma as any`
```
id         String  PK
orgId, employeeId
policyId   String  FK → OrgLeavePolicy
total      Int     (may differ from policy.totalDays if customized per employee)
used       Int
```

### LeaveBalance (legacy — do not use for new code)
Fixed-category columns (annualLeaveTotal/Used, sickLeaveTotal/Used, etc.). Still in the schema; the leave engine and all balance endpoints now use OrgLeavePolicy + EmployeeLeaveBalance instead.

### PayrollRecord
```
id         String  PK
orgId, employeeId
month      String  "YYYY-MM"
grossPay, deductions, netPay Float
status     Enum    DRAFT | PROCESSED
```

### Document
```
id          String  PK
orgId       String  FK
employeeId  String? FK (null = org-wide / POLICIES category)
name        String
category    Enum    CONTRACTS | TAX_FORMS | IDENTITY | LEGAL | REVIEWS | POLICIES
fileUrl     String
filePath    String  (Supabase Storage object path)
size        String
type        String  (file extension, uppercase)
uploadedBy  String  (email)
```

### AuditLog
```
id          String  PK
orgId       String  FK
action      String  (human-readable: "Leave approved", "Document uploaded", ...)
entity      String  (name of the affected record)
entityId    String
details     String?
performedBy String  (email)
ipAddress   String?
createdAt   DateTime
```

### EmployeeEducation / EmployeeEmploymentHistory
Onboarding sub-records linked to employeeId.

---

## 5. Authentication & Authorization

### Token resolution (`resolveAccessToken.ts`)

Three strategies tried in order:

1. **Custom JWT** — verify with `JWT_SECRET`. This is the primary path for all API calls made by the frontend.
2. **Supabase HS256 JWT** — verify with `SUPABASE_JWT_SECRET`. Used when users authenticate via Supabase Auth.
3. **Supabase REST API** — POST to `/auth/v1/user` with the token, then look up the returned email in Prisma. Slowest; only used if strategies 1 and 2 fail (e.g. wrong JWT secret config).

The resolved payload (`JwtPayload`) is:
```typescript
{ userId, email, role, orgId, employeeId }
```

It is attached to every request as `req.user`.

### Middleware chain

All protected routes use:
```
authenticate → requireOrgAccess? → requireRole(...)
```

- `authenticate` — calls `resolveAccessToken`, attaches `req.user`, returns 401 on failure.
- `requireOrgAccess` — returns 403 if `req.user.orgId` is null (SUPER_ADMIN bypasses by convention when they're accessing cross-org endpoints).
- `requireRole(...roles)` — returns 403 if `req.user.role` not in allowed set.

### Login flow (`/api/auth/login`)

1. Look up `User` by email.
2. If Supabase configured, optionally try Supabase sign-in (for SSO).
3. Verify argon2 password hash.
4. Call `serializeUser()` — normalizes the payload (SUPER_ADMIN gets `orgId = null`, `employeeId = null`).
5. Sign and return custom JWT + user object.

### Frontend auth state

- Token stored in `localStorage` under key `teamops.auth.access_token`.
- User object stored under `teamops.auth.user`.
- `AuthProvider.tsx` manages read/write to localStorage; pages never read localStorage directly.
- `useAuth()` returns `{ user, isAuthenticated, authReady, login, logout }`.
- `authReady` prevents route guards from redirecting before the auth check completes. It is `true` immediately when Supabase is not configured; otherwise resolves after the Supabase session check.

---

## 6. API Reference

All endpoints except `GET /health` and `POST /api/auth/login` require:
```
Authorization: Bearer <token>
```

### Health

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | None | Returns `{ status: "ok", timestamp }` |

### Auth (`/api/auth`)

| Method | Path | Auth | Roles | Description |
|---|---|---|---|---|
| POST | `/api/auth/login` | None | — | Login. Body: `{ email, password }`. Returns `{ token, user }`. |
| POST | `/api/auth/register` | JWT | — | Self-register or HR-created employee account |
| POST | `/api/auth/forgot-password` | None | — | Send password reset email |
| POST | `/api/auth/reset-password` | None | — | Reset password using token from email |

### Organizations (`/api/super/organizations`)

All routes require `SUPER_ADMIN` except `GET /my` which also allows `HR_ADMIN`.

| Method | Path | Description |
|---|---|---|
| GET | `/my` | SUPER_ADMIN: all orgs. HR_ADMIN: their org only. |
| GET | `/` | All orgs (SUPER_ADMIN only). |
| GET | `/:id` | Single org with HR admins (SUPER_ADMIN only). |
| POST | `/` | Create org. Body: `{ name, slug, industry?, plan? }`. |
| PATCH | `/:id` | Update org. Body: `{ name?, industry?, plan? }`. |
| POST | `/:id/assign-hr-admin` | Create or update HR admin for org. Body: `{ name, email, password }`. Sets `mustResetPassword: true`. |

### Employees (`/api/employees`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN | List employees with department, jobRole. Supports query: `?status=`, `?departmentId=` |
| GET | `/:id` | HR_ADMIN, EMPLOYEE | Single employee. EMPLOYEE can only read their own. |
| POST | `/` | HR_ADMIN | Create employee. Also creates linked User account. |
| PATCH | `/:id` | HR_ADMIN | Update employee fields. |
| DELETE | `/:id` | HR_ADMIN | Soft-delete (sets status = INACTIVE or TERMINATED). |

### Attendance (`/api/attendance`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN | List attendance records. Supports `?employeeId=`, `?from=`, `?to=`. |
| GET | `/my` | EMPLOYEE | Own attendance records. |
| GET | `/my/today` | EMPLOYEE | Today's attendance record. |
| POST | `/clock-in` | EMPLOYEE | Clock in. Creates open AttendanceRecord (clockOut = null). |
| POST | `/clock-out` | EMPLOYEE | Clock out. Closes open session, calculates hours via ShiftCalculator. |
| PATCH | `/:id` | HR_ADMIN | Manual edit (sets `editedByHr: true`, skips future reconciliation). |
| POST | `/:id/recalculate` | HR_ADMIN | Re-run ShiftCalculator on an existing record. |

### Leave (`/api/leave`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN | All leave requests. Supports `?status=`, `?employeeId=`. |
| GET | `/my` | EMPLOYEE | Own leave requests. |
| GET | `/balance/my` | EMPLOYEE | Policy-based balance: `{ pooled, totalPool, separate, unpaidDays }` |
| GET | `/balances` | HR_ADMIN | Legacy LeaveBalance table. |
| POST | `/` | EMPLOYEE, HR_ADMIN | Submit request. Calls `consumeLeave()` immediately. Body: `{ policyId?, type?, startDate, endDate, reason?, employeeId? }`. Supports file attachment (multipart/form-data). |
| PATCH | `/:id/approve` | HR_ADMIN | Approve pending request. Optional body: `{ note }`. |
| PATCH | `/:id/reject` | HR_ADMIN | Reject + calls `reverseLeave()` if `policyId` is set. Optional body: `{ note }`. |

### Leave Policies (`/api/leave-policies`)

All routes require `HR_ADMIN`.

| Method | Path | Description |
|---|---|---|
| GET | `/` | List policies with `totalAnnualDays` sum. |
| POST | `/` | Create. Body: `{ name, totalDays, isCasualFallback?, sortOrder? }`. Setting `isCasualFallback: true` clears the flag from any existing fallback. |
| PUT | `/:id` | Update. Same body fields, all optional. |
| DELETE | `/:id` | Delete. Blocked (409) if any LeaveRequest references this policy. |

### Shifts (`/api/shifts`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN, SUPER_ADMIN | List shift policies (default first, then alpha). |
| POST | `/` | HR_ADMIN | Create. FIXED_WINDOW requires both `breakStartTime` and `breakEndTime`. Setting `isDefault: true` clears the flag from the existing default. |
| PATCH | `/:id` | HR_ADMIN | Update. Same validation. |
| DELETE | `/:id` | HR_ADMIN | Blocked (409) if the shift is currently the default. |

### Departments (`/api/departments`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN, SUPER_ADMIN | List with employee count. |
| POST | `/` | HR_ADMIN | Create. Body: `{ name }`. |
| PATCH | `/:id` | HR_ADMIN | Rename. |
| DELETE | `/:id` | HR_ADMIN | Delete. Fails with 409 if employees exist in this department. |

### Job Roles (`/api/job-roles`)

Same pattern as departments.

### Dashboard (`/api/dashboard`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/stats` | HR_ADMIN, SUPER_ADMIN | Org stats (attendance rate, pending leaves, etc.). SUPER_ADMIN gets platform-wide metrics. |
| GET | `/my-stats` | EMPLOYEE | `{ todayRecord, leaveBalance: EmployeeBalanceResponse, pendingLeaves, latestPayroll }`. Uses timezone-aware date lookup from employee's shift policy. |
| GET | `/audit-logs` | HR_ADMIN, SUPER_ADMIN | Last 50 audit log entries. |

### Documents (`/api/documents`)

All routes require auth + org access.

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN, EMPLOYEE | HR sees all. EMPLOYEE sees own docs + all POLICIES category + own REVIEWS. Supports `?category=`, `?employeeId=` (HR only). |
| POST | `/` | HR_ADMIN | Upload. Multipart: `file` field + body `{ name, category, employeeId? }`. File stored at `orgs/{orgId}/{employeeCamelCase}/documents/{id}/{timestamp}-{filename}`. |
| PATCH | `/:id` | HR_ADMIN | Update metadata and/or replace file. Old file deleted from storage on replacement. |
| DELETE | `/:id` | HR_ADMIN | Delete record + storage object. |

### Devices (`/api/devices`)

All routes require `HR_ADMIN`.

| Method | Path | Description |
|---|---|---|
| GET | `/` | List devices. |
| POST | `/` | Register device. Body: `{ name, ipAddress, port?, connectionMode? }`. |
| PATCH | `/:id` | Update device. |
| DELETE | `/:id` | Remove device. |
| POST | `/:id/sync` | Trigger a manual pull sync (same as the cron job, runs `SyncSchedulerService.syncDevice()`). |

### Onboarding (`/api/onboarding`)

All routes require EMPLOYEE role.

| Method | Path | Description |
|---|---|---|
| POST | `/documents` | Upload onboarding document (multipart). Stored under `{orgId}/onboarding/{tempSessionId}/{docId}/`. |
| DELETE | `/documents/:id` | Delete onboarding document (employee can only delete their own). |
| POST | `/submit` | Submit completed onboarding form. Writes education + employment history, phone, personal details, sets `onboardingCompleted = true`. |
| POST | `/repair-avatar` | Re-scan uploaded docs to detect and set avatarUrl if the detection failed on initial submit. |

### Payroll (`/api/payroll`)

| Method | Path | Roles | Description |
|---|---|---|---|
| GET | `/` | HR_ADMIN | List payroll records. Supports date/employee filters. |
| POST | `/` | HR_ADMIN | Create/calculate payroll record. |
| PATCH | `/:id` | HR_ADMIN | Update record. |
| GET | `/my` | EMPLOYEE | Own payslips. |

---

## 7. Frontend Architecture

### Route tree and guards (`App.tsx`)

```
/login, /signup, /forgot-password, /reset-password → GuestOnlyRoute (redirects if already logged in)

/select-organization → ProtectedRoute

/ (AdminGuard → Layout)
├── /                    → Dashboard (routes to HrDashboard or SuperAdmin view by role)
├── /employees           → Employees
├── /attendance          → Attendance
├── /overtime-adjustments → OvertimeAdjustments
├── /documents           → Documents
├── /leave               → Leave (HR leave management)
├── /analytics           → Analytics
├── /configuration       → Configuration
├── /organizations       → Organizations (SUPER_ADMIN via RoleGuard)
└── /profile             → HrProfile

/employee (EmployeeGuard → EmployeeLayout)
├── /employee            → EmpDashboard
├── /employee/attendance → EmpAttendance
├── /employee/leave      → EmpLeave
├── /employee/documents  → EmpDocuments
├── /employee/payslips   → EmpPayslips
├── /employee/profile    → EmpProfile
└── /employee/onboarding → Onboarding
```

**Guards:**
- `AdminGuard` — requires `HR_ADMIN` or `SUPER_ADMIN`; renders `<Layout>`
- `EmployeeGuard` — requires `EMPLOYEE`; renders `<EmployeeLayout>`
- `RoleGuard` — fine-grained check inside admin shell (e.g. restricts `/organizations` to `SUPER_ADMIN`)
- `GuestOnlyRoute` — redirects to `/` if already authenticated
- `ProtectedRoute` — redirects to `/login` if not authenticated

### Admin sidebar nav (role-aware)

| SUPER_ADMIN | HR_ADMIN |
|---|---|
| Dashboard | Dashboard |
| Organizations | Employees |
| | Attendance |
| | OT & Adjustments |
| | Documents |
| | Leave Management |
| | *(Management section)* Analytics |
| *(System)* Settings | *(System)* Settings |

### Employee sidebar nav

Routes: My Dashboard, My Attendance, My Leave, My Documents, My Profile.

All links are `pointer-events-none opacity-35` when `user.onboardingCompleted === false`. The only accessible page before onboarding is `/employee/onboarding`.

### API client (`src/lib/api.ts`)

Single `request<T>(path, options)` function that:
- Prepends `import.meta.env.VITE_API_URL`
- Attaches `Authorization: Bearer <token>` from localStorage
- Throws on non-2xx responses with the backend's `error` field as the message

All API namespaces are exported:
```typescript
attendance, dashboard, employees, leave, payroll, documents,
shifts, departments, jobRoles, leavePolicies, devices,
organizations, onboarding
```

All DTO types (`LeaveRequestSummary`, `EmployeeBalanceResponse`, `AttendanceRecord`, etc.) are also exported from this file. **Do not import DTO types from anywhere else.**

### Toast system

`Toast.tsx` exports a `useToast()` hook:
```typescript
const { toast } = useToast();
toast("Message text", "success" | "error" | "info");
```

---

## 8. Biometric Attendance Pipeline

```
ZKTeco Device → AttendanceLog (raw) → BullMQ Queue → AttendanceEngine → AttendanceRecord
```

### Step-by-step

**1. Device polling** (`SyncSchedulerService`, `sync-scheduler.service.ts`)

- Cron runs every 10 minutes (env: `ATTENDANCE_SYNC_INTERVAL`, default `*/10 * * * *`).
- Queries `Device` where `status = 'ONLINE'` AND `connectionMode = 'PULL'`.
- Per device: calls `ZKTecoDeviceService.connect()` → `getRecentAttendanceLogs()` → `disconnect()`.

**2. Log normalization** (`zkteco.device-service.ts`)

- Fetches last 48 hours of logs from the device.
- Normalizes inconsistent field names from the zkteco-js library.
- Filters out: invalid UIDs, NaN timestamps, years outside 2020–2030.

**3. Raw log ingestion**

- Inserts logs into `AttendanceLog` with `skipDuplicates: true` (unique key: `deviceId + deviceUserId + timestamp`).
- If new inserts OR existing unprocessed rows → enqueues job on `AttendanceSync` BullMQ queue.

**4. Worker** (`attendance-worker.ts`)

- Fetches all unprocessed `AttendanceLog` rows for the device.
- Deduplicates by `(deviceUserId, timestamp)` within a 60-second window.
- **Groups by `deviceUserId` only** — not by UTC date. This prevents night-shift fragmentation where a single logical session spans midnight UTC.
- Resolves `deviceUserId` → `Employee` via the `DeviceUser` mapping table.
- If no employee mapping: logs remain with `processed = false` for retry on next sync.
- Calls `AttendanceEngine.processUserLogs(employee, logs)` per employee.
- Marks processed logs as `processed = true`.

**5. AttendanceEngine rules** (`AttendanceEngine.ts`)

**Date key assignment** (`shiftEpochDateKey()`):
- For non-overnight shifts: if a scan arrives within 3 hours after shift end, it still belongs to that shift's logical date.
- For overnight shifts: a scan after midnight is attributed to the previous calendar day.

**Rule 1 — Never block a clock-in:**
If an open session exists (clockIn != null, clockOut = null) when a new clock-in arrives, the old session is auto-closed at `min(now, shiftEnd)` before the new session opens.

**Rule 2 — Duplicate scan = implicit clock-out:**
If a scan arrives within 60 seconds of an existing clock-in on the same record, treat it as a clock-out (the employee double-scanned at the same terminal).

**Rule 4 — Cross-midnight detection:**
`shiftEndForDateKey()` checks if `endTime < startTime` (string compare, e.g. "02:00" < "22:00") to identify overnight shifts. The window is extended across midnight accordingly.

**editedByHr flag:**
Records with `editedByHr = true` are skipped during reconciliation — the HR edit is treated as final.

**6. Reconciliation cron** (`SyncSchedulerService`)

- Runs every 30 minutes (`ATTENDANCE_RECONCILE_INTERVAL`, default `*/30 * * * *`).
- Calls `AttendanceEngine.reconcileOpenSessions()`.
- Finds sessions where the shift window has passed but `clockOut` is still null.
- Auto-closes them at `min(now, shiftEnd)`.

---

## 9. Leave Engine

### `consumeLeave()` (`LeaveEngine.ts`)

Called when a leave request is submitted (POST /api/leave). Balance is deducted at submission, not at approval.

```typescript
consumeLeave({
  orgId, employeeId, policyId,
  days,             // calculated from startDate/endDate
  performedBy,      // email, for audit
})
// Returns: { isUnpaid: boolean, warnings: string[] }
```

**Logic:**

1. Load the requested `OrgLeavePolicy`.
2. Load or create `EmployeeLeaveBalance` for that policy.
3. **Separate policies** (name contains "maternity" or "paternity"):
   - Deduct strictly from the requested policy only.
   - If `days > remaining`: `isUnpaid = true`, no overflow to other policies.
4. **Pooled policies** (everything else — waterfall):
   - Start at the requested policy (by its `sortOrder`).
   - Deduct as much as possible from the primary policy.
   - Overflow to the policy with `isCasualFallback = true`.
   - If all pooled policies exhausted: `isUnpaid = true`.
5. All DB writes in `db.$transaction()`.

### `reverseLeave()` (`LeaveEngine.ts`)

Called when a leave request is rejected.

```typescript
reverseLeave({
  orgId, employeeId, policyId, days, isUnpaid,
  performedBy,
})
```

Restores balances in reverse sortOrder — casual fallback first, then primary policy. Symmetric with `consumeLeave()`.

### `isCasualFallback` constraint

Only **one** policy per org may have `isCasualFallback = true`. Creating or updating a policy with `isCasualFallback: true` automatically clears the flag from all other policies (enforced in `leave-policies.ts`).

### Leave balance endpoint (`GET /api/leave/balance/my`)

Returns:
```typescript
{
  pooled: Array<{ policyId, name, total, used, remaining }>,
  totalPool: number,   // sum of max(0, remaining) across all pooled policies
  separate: Array<{ policyId, name, total, used, remaining }>,
  unpaidDays: number,  // approved unpaid leave days this period
}
```

This same shape (`EmployeeBalanceResponse` in `api.ts`) is used by:
- `EmpLeave.tsx` (balance display + unpaid-days warning in form)
- `EmpDashboard.tsx` ("Leave Pool" stat card + amber warning banner)
- `GET /api/dashboard/my-stats` (which computes the same shape server-side)

---

## 10. Adding a New Feature — Checklist

### Backend

1. **Schema** — add the Prisma model or field in `backend/prisma/schema.prisma`.
2. **Migration** — remind the user to run `npm run db:migrate`. Never run Prisma commands yourself.
3. **Types** — add DTOs/interfaces to `backend/src/types/index.ts`.
4. **Service** — create `backend/src/services/FeatureName.ts` for non-trivial logic.
5. **Route** — create `backend/src/routes/feature.ts`. Always:
   - Use the Prisma singleton from `src/lib/prisma.ts`.
   - Scope every query with `orgId: req.user.orgId!`.
   - Validate request bodies with Zod.
   - Call `createAuditLog()` for every CREATE / UPDATE / DELETE.
   - Wrap multi-step writes in `prisma.$transaction()`.
6. **Mount** — add `app.use('/api/feature', featureRoutes)` in `src/index.ts`.

### Frontend

1. **API client** — add DTO type + endpoint function to `src/lib/api.ts`. Import from here everywhere.
2. **Page component** — `src/pages/FeatureName.tsx` (admin) or `src/pages/employee/EmpFeatureName.tsx`.
3. **Route** — mount in `src/App.tsx` inside the correct guard (`AdminGuard` or `EmployeeGuard`).
4. **Nav link** — add to `Sidebar.tsx` (admin) or `EmployeeSidebar.tsx` (employee).
5. **Auth** — use `useAuth()` for role checks; never read localStorage directly.

### Style rules (enforced)

- Tailwind v4 utility classes only. No new CSS files, no inline `style={}` objects.
- Accent color: `teal`. Neutrals: `slate`.
- No Redux, React Query, or Zustand. Local state is `useState`/`useReducer`. Shared auth state is `useAuth()` only.
- No second API client (no axios imports, no second fetch wrapper).

---

## 11. Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Supabase Transaction pooler (port 6543). Used by Prisma at runtime. |
| `DIRECT_URL` | Yes | Supabase Direct connection (port 5432). Used by Prisma for migrations. |
| `JWT_SECRET` | Yes | Signs/verifies custom JWTs. Use `openssl rand -hex 64` to generate. |
| `JWT_EXPIRES_IN` | No | Token TTL. Default: `"7d"`. |
| `SUPABASE_JWT_SECRET` | No | Verifies Supabase tokens in-process. Find in Supabase → Project Settings → API → JWT Secret. Preferred over REST fallback. |
| `SUPABASE_URL` | No | Supabase project URL. Used as REST fallback token verifier + storage client. |
| `SUPABASE_ANON_KEY` | No | Supabase anon public key. Used with `SUPABASE_URL` for REST token verify. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Used by `supabaseAdmin.ts` for storage operations and `upsertSupabaseAuthUser`. |
| `SUPABASE_STORAGE_BUCKET` | No | Storage bucket name. Default: `"TeamOps"`. |
| `PORT` | No | Preferred TCP port. Default: `4000`. Auto-increments up to 30 times on EADDRINUSE. |
| `NODE_ENV` | No | `"development"` or `"production"`. |
| `FRONTEND_URL` | No | CORS allowed origin. Default: `"http://localhost:5173"`. |
| `SUPER_ADMIN_EMAIL` | No | Used by seed + `create-super-admin` script. Default: `admin@gmail.com`. |
| `SUPER_ADMIN_PASSWORD` | No | Same. Default: `superadmin12`. Change this. |
| `SUPER_ADMIN_NAME` | No | Same. |
| `SMTP_HOST` | No | SMTP server. Omit all SMTP_* vars to use console (log-only) provider in dev. |
| `SMTP_PORT` | No | Default: `587`. |
| `SMTP_USER` | No | SMTP username. |
| `SMTP_PASS` | No | SMTP password. |
| `SMTP_FROM` | No | From address for notification emails. |
| `SMTP_FROM_NAME` | No | Display name. Default: `"TeamOps"`. |
| `ATTENDANCE_SYNC_INTERVAL` | No | cron expression for device polling. Default: `*/10 * * * *` (every 10 min). |
| `ATTENDANCE_RECONCILE_INTERVAL` | No | cron expression for open session auto-close. Default: `*/30 * * * *`. |
| `AUTO_START_SCHEDULER` | No | Set to `"true"` to start `SyncSchedulerService` on server startup. |
| `REDIS_URL` or `REDIS_HOST`/`REDIS_PORT` | Yes (if using queue) | BullMQ Redis connection. |

### Frontend (`frontend/.env`)

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes | Backend base URL, e.g. `http://localhost:4000`. No trailing slash. |
| `VITE_SUPABASE_URL` | No | Supabase project URL (for Supabase Auth SSO). |
| `VITE_SUPABASE_ANON_KEY` | No | Supabase anon key (for Supabase Auth SSO). |

---

## 12. Known Gotchas & Decisions

### `prisma as any` for OrgLeavePolicy and EmployeeLeaveBalance

These models exist in `schema.prisma` but are not reflected in the generated Prisma client types (Prisma client generation was run against an older schema version). Any code that touches these tables must use:
```typescript
const db = prisma as any;
await db.orgLeavePolicy.findMany(...);
await db.employeeLeaveBalance.findMany(...);
```
This pattern is established in `leave.ts`, `leave-policies.ts`, and `dashboard.ts`. When Prisma types are regenerated (`npm run db:generate`), these casts can be removed.

### Port auto-increment

`listenOnAvailablePort()` tries up to 30 ports starting from `PORT`. If the backend binds to a port other than 4000, you must also update `VITE_API_URL` on the frontend, otherwise API calls will fail silently.

### SUPER_ADMIN has null orgId

`serializeUser()` explicitly sets `orgId = null` and `employeeId = null` for SUPER_ADMIN. Route handlers that do `req.user.orgId!` will throw if called by a SUPER_ADMIN without an org-scoped guard. Always check role before assuming orgId is present.

### Leave balance is deducted at submission, not at approval

`consumeLeave()` runs when `POST /api/leave` is called (status = PENDING). The balance is already consumed before the HR admin approves. Rejection calls `reverseLeave()` to restore it. This means a PENDING leave request holds the balance.

### Tailwind v4 — no config file

`tailwind.config.js` does not exist and must not be created. All theme customization lives in `frontend/src/index.css` using Tailwind v4 CSS custom properties and `@theme` blocks.

### Employee nav locks on incomplete onboarding

`EmployeeSidebar.tsx` wraps all nav links in `pointer-events-none opacity-35` when `user.onboardingCompleted === false`. The employee sees the nav but cannot click it. The only functional route is `/employee/onboarding`. Once `submitOnboarding()` succeeds, the backend sets `onboardingCompleted = true` on the Employee row and re-issues the JWT with the updated value.

### Duplicate scan threshold = auto-close threshold = 60 seconds

The same 60-second window governs two different rules in AttendanceEngine:
- **Rule 2**: scan within 60s of a clock-in → treat as implicit clock-out (the employee double-scanned).
- **Auto-close on new session**: if a new clock-in arrives and there's an open session, the old session is closed before the new one opens.
These are distinct behaviors sharing the same constant.

### Legacy LeaveBalance table

The `LeaveBalance` Prisma model (with fixed columns for annual/sick/casual) still exists in the schema and may still have rows. It is **no longer used** by any active leave logic. The `GET /api/leave/balances` HR Admin endpoint still reads it for legacy display. Do not write to it from new code.

### Document storage path convention

```
orgs/{orgId}/{employeeNameCamelCase}/documents/{documentId}/{timestamp}-{filename}
```

For org-wide documents (no employee): `orgs/{orgId}/sharedDocuments/documents/...`

Onboarding uploads use a different path: `{orgId}/onboarding/{tempSessionId}/{docId}/{timestamp}-{filename}`

The `filePath` column stores the Supabase Storage object path for deletion. If `filePath` is null (older records), `parseStoragePathFromPublicUrl()` extracts the path from `fileUrl`.

### `findFirst` instead of `findUnique` for AttendanceRecord lookups

Several AttendanceEngine and route queries use `findFirst` even for logically unique lookups (e.g. "today's record for employee"). This is because:
1. The composite key `(orgId, employeeId, date)` doesn't have a guaranteed unique constraint in all query contexts.
2. Cross-midnight open sessions mean an employee can have a record for the previous logical date that is still "open" — `findFirst` ordered by `clockIn desc` returns the most recent.

### isCasualFallback is a singleton per org

There can be at most one policy with `isCasualFallback = true` per org. Setting a new policy as fallback clears all others (`updateMany`). The waterfall in LeaveEngine depends on exactly one fallback bucket existing — if none exists, overflow days are marked unpaid immediately.
