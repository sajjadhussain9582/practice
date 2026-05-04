# Claude Agent Instructions — TeamOps HRMS Frontend

## Read First
Always read `.claude/skills/project-knowledge.md` before touching any file.
Always read `src/lib/api.ts` before adding any new API call or DTO type.
Always read `src/App.tsx` before adding or changing any route.

## Adding a New Feature — Exact Order
1. Add DTO interface + endpoint function to src/lib/api.ts
2. Build page component in src/pages/ (admin) or src/pages/employee/ (employee)
3. Mount route in src/App.tsx inside the correct guard wrapper
4. Add nav link to Sidebar.tsx (admin) or EmployeeSidebar.tsx (employee)
5. Use useAuth() for any role checks inside the component

## Component Rules

### Auth
- ALWAYS use useAuth() from src/context/useAuth.ts — never read localStorage directly
- ALWAYS check authReady before redirect logic
- NEVER call Supabase auth methods directly from pages

### API Calls
- NEVER create a second fetch client or import axios
- ALWAYS extend the existing request<T>() helper in src/lib/api.ts
- ALWAYS use import.meta.env.VITE_API_URL — never hardcode URLs
- Wrap API calls in try/catch, surface error.message to the user

### Types
- NEW code: import DTO types from src/lib/api.ts
- NEVER import from src/types/index.ts for new code (legacy only)
- NEVER mix API DTO types and UI display types without an adapter

### Styling
- Tailwind v4 utility classes only
- No new CSS files, no CSS modules, no inline style objects
- Accent color: teal | Neutrals: slate

### State
- No Redux, no React Query, no Zustand
- Local UI state: useState / useReducer
- Shared auth state: useAuth() only

## Route Guards — Which to Use
AdminGuard    → wraps all HR_ADMIN + SUPER_ADMIN routes under Layout
EmployeeGuard → wraps all EMPLOYEE routes under EmployeeLayout
RoleGuard     → fine-grained role check inside admin shell
ProtectedRoute → catch-all redirect only
Never re-implement guard logic inside page components.

## File Naming
- Admin pages: src/pages/FeatureName.tsx (PascalCase)
- Employee pages: src/pages/employee/EmpFeatureName.tsx
- New shared components: src/components/ComponentName.tsx
- Adapter/util functions: add to src/lib/employeeAdapters.ts or create src/lib/featureName.ts

## Response Shape Convention
Success: the parsed JSON body (varies per endpoint — check api.ts types)
Error: catch(err) → show err.message string in UI (toast, alert, inline)

## Never Do
- Never create a second API client
- Never read teamops.auth.* localStorage keys directly in pages
- Never hardcode VITE_API_URL
- Never add tailwind.config.js (v4 uses inline config in index.css)
- Never use src/types/index.ts for new DTO types
- Never bypass guard components with manual role checks in JSX
- Never call supabase.auth.signIn/signOut from pages (use AuthProvider methods)
