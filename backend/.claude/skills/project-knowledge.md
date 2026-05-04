# TeamOps HRMS Backend — Agent Knowledge Base

## Project Identity
- Name: TeamOps (multi-tenant HRMS REST API)
- Runtime: Node.js + TypeScript, Express 4, Prisma 6
- DB: PostgreSQL (local or Supabase)
- Auth: JWT + Argon2
- Validation: Zod
- Hardware: ZKTeco biometric devices (port 4370, PULL mode)

## Absolute Paths
- Root: /home/hp/Desktop/projects-sh/HRMS/Agentic-HR-Team-Operations/backend
- Schema: /home/hp/Desktop/projects-sh/HRMS/Agentic-HR-Team-Operations/backend/prisma/schema.prisma
- Entry: /home/hp/Desktop/projects-sh/HRMS/Agentic-HR-Team-Operations/backend/src/index.ts

## Folder Map
src/
  index.ts          → Express bootstrap, mounts all routes, auto-port fallback (4000+30)
  lib/
    prisma.ts       → Prisma singleton
    jwt.ts          → sign/verify helpers
    audit.ts        → AuditLog writer
    resolveAccessToken.ts
    supabaseAdmin.ts
  middleware/
    authenticate.ts → JWT auth middleware
    roleGuard.ts    → RBAC (SUPER_ADMIN > HR_ADMIN > EMPLOYEE)
  routes/
    auth.ts              → /api/auth
    organizations.ts     → /api/super/organizations
    employees.ts         → /api/employees
    attendance.ts        → /api/attendance
    payroll.ts           → /api/payroll
    leave.ts             → /api/leave
    documents.ts         → /api/documents
    dashboard.ts         → /api/dashboard
    device.routes.ts     → biometric device routes
  services/
    AttendanceEngine.ts                  → raw logs → AttendanceRecord
    jobs/sync-scheduler.service.ts       → scheduled device sync
    queue/attendance-queue.ts            → attendance event queue
    queue/attendance-worker.ts           → queue worker
    zkteco/zkteco.device-service.ts      → ZKTeco pull communication
  types/index.ts    → shared TS types

## Prisma Models
Organization, User, Employee, AttendanceRecord, PayrollRecord,
LeaveRequest, LeaveBalance, Document, AuditLog, Device, AttendanceLog

## Enums
Role: SUPER_ADMIN | HR_ADMIN | EMPLOYEE
EmployeeStatus, AttendanceStatus, PayrollStatus
LeaveType, LeaveStatus, DocCategory
OrgPlan, DeviceStatus, ConnectionMode

## Multi-Tenancy Rule
Every model has orgId. Organization has cascade-delete to all children.
Always scope DB queries by orgId from req.user.orgId.

## Biometric Pipeline
Device → zkteco.device-service.ts (PULL) → AttendanceLog (raw)
→ attendance-queue.ts → attendance-worker.ts → AttendanceEngine.ts → AttendanceRecord

## Role Guard Usage
import { roleGuard } from '../middleware/roleGuard'
router.post('/route', authenticate, roleGuard('HR_ADMIN'), handler)

## Audit Log Usage
import { writeAuditLog } from '../lib/audit'
await writeAuditLog({ userId, orgId, action: 'ACTION_NAME', details: {} })

## Scripts
npm run dev         → tsx watch src/index.ts
npm run build       → tsc
npm run db:migrate  → prisma migrate dev
npm run db:seed     → prisma db seed
