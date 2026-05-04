# Claude Agent Instructions — TeamOps HRMS Backend

## Read First
Always read `.claude/skills/project-knowledge.md` before touching any file.
Always read `prisma/schema.prisma` before writing any DB query or migration.

## Coding Rules

### TypeScript
- All files in strict TypeScript, no `any` unless absolutely unavoidable
- Use Zod for all request body validation
- Export types from `src/types/index.ts`

### Routes
- Follow existing pattern: `Router`, `authenticate` middleware, `roleGuard` for protected routes
- Always return `{ success: true, data: ... }` on success
- Always return `{ success: false, error: 'message' }` on error with correct HTTP status

### Database
- Always use the Prisma singleton from `src/lib/prisma.ts` — never create a new PrismaClient
- Always scope queries with `orgId` from `req.user.orgId`
- Use `prisma.$transaction` for multi-step writes

### Auth & Roles
- Protected routes must use `authenticate` then `roleGuard('ROLE')`
- SUPER_ADMIN = platform owner, HR_ADMIN = org admin, EMPLOYEE = self-service only

### Audit Logging
- Call `writeAuditLog` for every CREATE / UPDATE / DELETE action

### Error Handling
- Wrap all async route handlers in try/catch
- Log errors with `console.error` before sending response
- Never leak stack traces to client

## File Naming
- Routes: `src/routes/feature.ts`
- Services: `src/services/FeatureName.ts` (PascalCase)
- Types: add to `src/types/index.ts`

## When Adding a New Feature
1. Add Prisma model/field to schema.prisma
2. Run migration mentally (remind user: `npm run db:migrate`)
3. Add types to src/types/index.ts
4. Create service in src/services/
5. Create route in src/routes/
6. Mount route in src/index.ts
7. Add audit log calls in route handler

## Never Do
- Never delete migrations
- Never hardcode secrets or connection strings
- Never skip orgId scoping on any query
- Never create a second PrismaClient instance
- Never run any Prisma-related command (prisma migrate, db:push, db:seed, db:generate, prisma studio, etc.) without explicit user permission. Always remind the user to run it themselves.
