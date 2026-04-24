import { isSupabaseConfigured, getSupabase } from './supabase';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
const ACCESS_TOKEN_KEY = 'teamops.auth.access_token';

function readCachedAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function getAccessToken(): Promise<string | null> {
  const cachedToken = readCachedAccessToken();
  if (cachedToken) return cachedToken;

  if (!isSupabaseConfigured()) return null;
  try {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: 'SUPER_ADMIN' | 'HR_ADMIN' | 'EMPLOYEE';
    orgId: string | null;
    employeeId: string | null;
    mustResetPassword: boolean;
    org: { id: string; name: string; slug: string } | null;
  };
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
  createdAt: string;
  _count: {
    employees: number;
    users: number;
  };
}

export interface SuperAdminDashboardStats {
  isSuperAdminOverview: true;
  totalOrganizations: number;
  totalEmployees: number;
  totalHRAdmins: number;
  averageEmployeesPerOrg: number;
  organizationsByPlan: Array<{
    plan: 'FREE' | 'PRO' | 'ENTERPRISE';
    count: number;
  }>;
  recentOrganizations: Array<{
    id: string;
    name: string;
    slug: string;
    plan: 'FREE' | 'PRO' | 'ENTERPRISE';
    createdAt: string;
    employeeCount: number;
    hrAdminCount: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entity: string;
    details: string | null;
    performedBy: string;
    createdAt: string;
    org: { id: string; name: string; slug: string } | null;
  }>;
}

export interface HrAdminDashboardStats {
  totalEmployees: number;
  activeEmployees: number;
  presentToday: number;
  absentToday: number;
  pendingLeaves: number;
  attendanceRate: number;
  todayAttendance: any[];
  recentActivity: any[];
  departmentCounts: Array<{
    dept: string;
    count: number;
  }>;
}

export const auth = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<LoginResponse['user']>('/api/auth/me'),

  selectOrganization: (orgId: string) =>
    request<LoginResponse['user']>('/api/auth/select-organization', {
      method: 'POST',
      body: JSON.stringify({ orgId }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};

// ─── Organizations (Super Admin) ──────────────────────────────────────────────
export const organizations = {
  my: () => request<OrganizationSummary[]>('/api/super/organizations/my'),
  list: () => request<OrganizationSummary[]>('/api/super/organizations'),
  get: (id: string) => request<any>(`/api/super/organizations/${id}`),
  create: (data: { name: string; slug: string; industry?: string; plan?: string }) =>
    request<any>('/api/super/organizations', { method: 'POST', body: JSON.stringify(data) }),
  assignHrAdmin: (orgId: string, data: { name: string; email: string; password: string }) =>
    request<any>(`/api/super/organizations/${orgId}/assign-hr-admin`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ─── Employees ────────────────────────────────────────────────────────────────
export const employees = {
  list: (params?: { department?: string; status?: string; search?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/api/employees${qs}`);
  },
  get: (id: string) => request<any>(`/api/employees/${id}`),
  create: (data: any) =>
    request<any>('/api/employees', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/api/employees/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deactivate: (id: string) =>
    request<any>(`/api/employees/${id}`, { method: 'DELETE' }),
};

// ─── Attendance ────────────────────────────────────────────────────────────────
export const attendance = {
  list: (params?: { date?: string; employeeId?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/api/attendance${qs}`);
  },
  my: () => request<any[]>('/api/attendance/my'),
  today: () => request<any>('/api/attendance/today'),
  clockIn: () => request<any>('/api/attendance/clock-in', { method: 'POST' }),
  clockOut: () => request<any>('/api/attendance/clock-out', { method: 'POST' }),
};

// ─── Payroll ──────────────────────────────────────────────────────────────────
export const payroll = {
  list: (month?: string) => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : '';
    return request<any[]>(`/api/payroll${qs}`);
  },
  my: () => request<any[]>('/api/payroll/my'),
  run: (month: string) =>
    request<any>('/api/payroll/run', { method: 'POST', body: JSON.stringify({ month }) }),
};

// ─── Leave ─────────────────────────────────────────────────────────────────────
export const leave = {
  list: (params?: { status?: string; employeeId?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/api/leave${qs}`);
  },
  my: () => request<any[]>('/api/leave/my'),
  myBalance: () => request<any>('/api/leave/balance/my'),
  request: (data: { type: string; startDate: string; endDate: string; reason?: string }) =>
    request<any>('/api/leave', { method: 'POST', body: JSON.stringify(data) }),
  approve: (id: string) => request<any>(`/api/leave/${id}/approve`, { method: 'PATCH' }),
  reject: (id: string, note?: string) =>
    request<any>(`/api/leave/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ note }) }),
};

// ─── Documents ────────────────────────────────────────────────────────────────
export const documents = {
  list: (params?: { category?: string; employeeId?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/api/documents${qs}`);
  },
  upload: (data: any) =>
    request<any>('/api/documents', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => request<any>(`/api/documents/${id}`, { method: 'DELETE' }),
};

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboard = {
  stats: () =>
    request<SuperAdminDashboardStats | HrAdminDashboardStats>('/api/dashboard/stats', {
      cache: 'no-store',
    }),
  myStats: () => request<any>('/api/dashboard/my-stats'),
  auditLogs: () => request<any[]>('/api/dashboard/audit-logs'),
};
