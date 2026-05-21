import { isSupabaseConfigured, getSupabase } from "./supabase";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const ACCESS_TOKEN_KEY = "teamops.auth.access_token";
type QueryParams = Record<string, string | undefined>;

function toQueryString(params?: QueryParams): string {
  if (!params) return "";
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value);
    }
  });

  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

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
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Request failed" }));
    if (body.error) {
      if (typeof body.error === 'string') {
        throw new Error(body.error);
      } else {
        // Handle validation errors
        const errors: string[] = [];
        if (body.error.fieldErrors) {
          Object.values(body.error.fieldErrors).forEach((fieldErrors: any) => {
            if (Array.isArray(fieldErrors)) {
              errors.push(...fieldErrors);
            }
          });
        }
        if (body.error.formErrors && Array.isArray(body.error.formErrors)) {
          errors.push(...body.error.formErrors);
        }
        if (errors.length > 0) {
          throw new Error(errors.join(', '));
        }
        throw new Error(JSON.stringify(body.error));
      }
    }
    throw new Error(`HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

async function requestFormData<T>(
  path: string,
  formData: FormData,
  options: RequestInit = {},
): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Request failed" }));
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
    role: "SUPER_ADMIN" | "HR_ADMIN" | "EMPLOYEE";
    orgId: string | null;
    employeeId: string | null;
    mustResetPassword: boolean;
    onboardingCompleted: boolean;
    org: { id: string; name: string; slug: string } | null;
  };
}

export type OnboardingDocRecord = {
  id: string;
  name: string;
  fileUrl: string | null;
  type: string;
  size: string | null;
};

export type OnboardingSubmitPayload = {
  tempSessionId: string;
  phone?: string;
  location?: string;
  cnic?: string;
  dob?: string;
  age?: number;
  gender?: string;
  bloodGroup?: string;
  maritalStatus?: string;
  religion?: string;
  nationality?: string;
  fatherHusbandName?: string;
  parentOccupation?: string;
  emergencyContactName?: string;
  emergencyContactRelation?: string;
  emergencyContactNumber?: string;
  permanentAddress?: string;
  canContactEmployer?: string;
  hasRelativeAtCompany?: string;
  relativeDetails?: string;
  hasMedicalCondition?: string;
  medicalCondition?: string;
  hasCriminalRecord?: string;
  criminalDetails?: string;
  education: Array<{
    degree: string;
    institution: string;
    specialization?: string;
    gpa?: number;
    from: string;
    to: string;
  }>;
  employment: Array<{
    organization: string;
    position: string;
    from: string;
    to: string;
    duration?: string;
  }>;
};

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  plan: "FREE" | "PRO" | "ENTERPRISE";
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
    plan: "FREE" | "PRO" | "ENTERPRISE";
    count: number;
  }>;
  recentOrganizations: Array<{
    id: string;
    name: string;
    slug: string;
    plan: "FREE" | "PRO" | "ENTERPRISE";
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
  todayAttendance: AttendanceRecordSummary[];
  recentActivity: AuditLogEntry[];
  departmentCounts: Array<{
    dept: string;
    count: number;
  }>;
}

export interface OrganizationDetails extends OrganizationSummary {
  employees?: EmployeeRecord[];
  users?: Array<{
    id: string;
    name: string;
    email: string;
    role: "SUPER_ADMIN" | "HR_ADMIN" | "EMPLOYEE";
  }>;
}

export interface DepartmentRecord {
  id: string;
  orgId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  _count?: { employees: number };
}

export interface JobRoleRecord {
  id: string;
  orgId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  _count?: { employees: number };
}

export type BreakPolicy =
  | "NONE"
  | "FIXED_MINUTES"
  | "FIXED_WINDOW"
  | "FLEXIBLE";

export interface ShiftPolicyRecord {
  id: string;
  orgId: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayThresholdMinutes: number;
  timezone: string;
  isDefault: boolean;
  breakMinutes: number;
  breakPolicy: BreakPolicy;
  breakStartTime: string | null;
  breakEndTime: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftPolicyPayload {
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes?: number;
  halfDayThresholdMinutes?: number;
  timezone?: string;
  isDefault?: boolean;
  breakMinutes?: number;
  breakPolicy?: BreakPolicy;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
}

export interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  departmentId?: string | null;
  department?: DepartmentRecord | null;
  jobRoleId?: string | null;
  jobRole?: JobRoleRecord | null;
  location?: string | null;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
  joinDate: string;
  avatar?: string | null;
  avatarUrl?: string | null;
  avatarPath?: string | null;
  salary: number;
  managerId?: string | null;
  deviceUserId?: string | null;
  shiftPolicyId?: string | null;
  shiftPolicy?: ShiftPolicyRecord | null;
  leaveBalance?: LeaveBalanceRecord | null;
}

export interface EmployeeHistoryResponse {
  employee: {
    id: string;
    name: string;
    email: string;
    department: string | null;
    role: string | null;
    status: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
    joinDate: string;
    avatarUrl: string | null;
  };
  attendance: Array<{
    id: string;
    date: string;
    clockIn: string | null;
    clockOut: string | null;
    grossHours: number | null;
    breakHours: number;
    hours: number | null; // net hours
    status: "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY";
    overtime: number;
    notes: string | null;
    editedByHr: boolean;
    overtimeStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
    overtimeApprovedBy?: string | null;
    overtimeNote?: string | null;
  }>;
  leave: Array<{
    id: string;
    type:
      | "ANNUAL_LEAVE"
      | "SICK_LEAVE"
      | "PERSONAL_LEAVE"
      | "MATERNITY_PATERNITY";
    startDate: string;
    endDate: string;
    days: number;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reason: string | null;
    reviewNote: string | null;
    attachmentUrl: string | null;
    createdAt: string;
  }>;
  payroll: Array<{
    id: string;
    month: string;
    baseSalary: number;
    netPay: number;
    status: "PENDING" | "PROCESSED" | "FAILED";
    createdAt: string;
  }>;
  leaveBalance: LeaveBalanceRecord | null;
  policyLeaveBalances: Array<{
    policyId: string;
    name: string;
    used: number;
    total: number;
    remaining: number;
  }>;
}

export interface EmployeeProfileData {
  employee: EmployeeRecord & {
    department?: { id: string; name: string } | null;
    jobRole?: { id: string; name: string } | null;
    cnic?: string | null;
    dob?: string | null;
    age?: number | null;
    gender?: string | null;
    bloodGroup?: string | null;
    maritalStatus?: string | null;
    religion?: string | null;
    nationality?: string | null;
    fatherHusbandName?: string | null;
    parentOccupation?: string | null;
    emergencyContactName?: string | null;
    emergencyContactRelation?: string | null;
    emergencyContactNumber?: string | null;
    permanentAddress?: string | null;
    canContactEmployer?: string | null;
    hasRelativeAtCompany?: string | null;
    relativeDetails?: string | null;
    hasMedicalCondition?: string | null;
    medicalCondition?: string | null;
    hasCriminalRecord?: string | null;
    criminalDetails?: string | null;
  };
  education: Array<{
    id: string;
    degree: string;
    institution: string;
    specialization: string | null;
    gpa: number | null;
    from: string;
    to: string;
  }>;
  employment: Array<{
    id: string;
    organization: string;
    position: string;
    from: string;
    to: string;
    duration: string | null;
  }>;
  onboardingDocs: Array<{
    id: string;
    name: string;
    fileUrl: string | null;
    type: string;
    size: string | null;
    createdAt: string;
  }>;
}

export interface EmployeePayload {
  name: string;
  email: string;
  phone?: string;
  departmentId?: string | null;
  jobRoleId?: string | null;
  location?: string;
  salary?: number;
  joinDate?: string;
  managerId?: string;
  createLogin?: boolean;
  tempPassword?: string;
  status?: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
  deviceUserId?: string | null;
  shiftPolicyId?: string | null;
  password?: string;
}

export interface DeviceRecord {
  id: string;
  orgId: string;
  name: string;
  ipAddress: string;
  port: number;
  status: "ONLINE" | "OFFLINE" | "ERROR";
  connectionMode: "PULL";
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceUser {
  uid: string;
  name: string;
}

export interface AttendanceRecordSummary {
  id: string;
  orgId: string;
  employeeId: string;
  shiftPolicyId?: string | null;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  grossHours: number | null;
  breakHours: number;
  hours: number | null; // net hours (grossHours - breakHours)
  overtime: number;
  status: "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY";
  notes?: string | null;
  editedByHr?: boolean;
  overtimeStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
  overtimeApprovedBy?: string | null;
  overtimeApprovedAt?: string | null;
  overtimeNote?: string | null;
  employee?: {
    id: string;
    name: string;
    avatar?: string | null;
    department?: string | null;
  };
}

export interface AttendanceUpdatePayload {
  clockIn?: string | null;
  clockOut?: string | null;
  status?: AttendanceRecordSummary["status"];
  notes?: string | null;
  overtimeStatus?: "APPROVED" | "REJECTED";
  overtimeNote?: string;
}

export interface AttendanceManualCreatePayload {
  employeeId: string;
  date: string;
  clockIn: string;
  clockOut: string;
  status?: AttendanceRecordSummary["status"];
  notes?: string | null;
  overtimeStatus?: "APPROVED" | "REJECTED";
  overtimeNote?: string;
}

export interface PayrollRecordSummary {
  id: string;
  orgId: string;
  employeeId: string;
  baseSalary: number;
  overtime: number;
  deductions: number;
  tax: number;
  netPay: number;
  status: "PENDING" | "PROCESSED" | "FAILED";
  month: string;
  createdAt?: string;
  employee?: {
    id: string;
    name: string;
    avatar?: string | null;
    department?: string | null;
  };
}

export interface LeaveRequestSummary {
  id: string;
  orgId: string;
  employeeId: string;
  type:
    | "ANNUAL_LEAVE"
    | "SICK_LEAVE"
    | "PERSONAL_LEAVE"
    | "MATERNITY_PATERNITY";
  policyId?: string | null;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string | null;
  attachmentUrl?: string | null;
  attachmentPath?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  isUnpaid?: boolean;
  reviewedBy?: string | null;
  reviewNote?: string | null;
  createdAt?: string;
  employee?: {
    id?: string;
    name: string;
    avatar?: string | null;
    department?: string | null;
  };
}

export interface LeaveBalanceRecord {
  id: string;
  orgId: string;
  employeeId: string;
  annualLeaveTotal: number;
  annualLeaveUsed: number;
  sickLeaveTotal: number;
  sickLeaveUsed: number;
  personalLeaveTotal: number;
  personalLeaveUsed: number;
  maternityLeaveTotal: number;
  maternityLeaveUsed: number;
  employee?: {
    id: string;
    name: string;
    avatar?: string | null;
    department?: string | null;
  };
}

export interface LeaveRequestPayload {
  type?: LeaveRequestSummary["type"];
  policyId?: string;
  startDate: string;
  endDate: string;
  reason?: string;
  employeeId?: string;
  file?: File;
}

export interface EmployeeBalanceEntry {
  policyId: string;
  name: string;
  total: number;
  used: number;
  remaining: number | null;
}

export interface EmployeeBalanceResponse {
  pooled: EmployeeBalanceEntry[];
  totalPool: number;
  separate: EmployeeBalanceEntry[];
  unpaidDays: number;
}

export interface DocumentRecord {
  id: string;
  orgId: string;
  employeeId?: string | null;
  name: string;
  category:
    | "CONTRACTS"
    | "TAX_FORMS"
    | "IDENTITY"
    | "LEGAL"
    | "REVIEWS"
    | "POLICIES";
  url?: string | null;
  fileUrl?: string | null;
  filePath?: string | null;
  size?: string | null;
  type?: string | null;
  uploadedBy?: string | null;
  createdAt?: string;
}

export interface DocumentPayload {
  employeeId?: string;
  name: string;
  category: DocumentRecord["category"];
  file: File;
}

export interface DocumentUpdatePayload {
  employeeId?: string | null;
  name?: string;
  category?: DocumentRecord["category"];
  file?: File;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entity: string;
  details: string | null;
  performedBy: string;
  createdAt: string;
  org?: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

export interface PayrollRunResponse {
  message: string;
  records: PayrollRecordSummary[];
}

export const auth = {
  login: (email: string, password: string) =>
    request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<LoginResponse["user"]>("/api/auth/me"),

  selectOrganization: (orgId: string) =>
    request<LoginResponse["user"]>("/api/auth/select-organization", {
      method: "POST",
      body: JSON.stringify({ orgId }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};

// ─── Organizations (Super Admin) ──────────────────────────────────────────────
export const organizations = {
  my: () => request<OrganizationSummary[]>("/api/super/organizations/my"),
  list: () => request<OrganizationSummary[]>("/api/super/organizations"),
  get: (id: string) =>
    request<OrganizationDetails>(`/api/super/organizations/${id}`),
  create: (data: {
    name: string;
    slug: string;
    industry?: string;
    plan?: string;
  }) =>
    request<OrganizationDetails>("/api/super/organizations", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  assignHrAdmin: (
    orgId: string,
    data: { name: string; email: string; password: string },
  ) =>
    request<{ message?: string; user?: LoginResponse["user"] }>(
      `/api/super/organizations/${orgId}/assign-hr-admin`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    ),
};

// ─── Employees ────────────────────────────────────────────────────────────────
export const employees = {
  list: (params?: {
    departmentId?: string;
    status?: string;
    search?: string;
  }) => {
    const qs = toQueryString(params);
    return request<EmployeeRecord[]>(`/api/employees${qs}`);
  },
  get: (id: string) => request<EmployeeRecord>(`/api/employees/${id}`),
  create: (data: EmployeePayload) =>
    request<EmployeeRecord>("/api/employees", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (id: string, data: Partial<EmployeePayload>) =>
    request<EmployeeRecord>(`/api/employees/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  uploadAvatar: (id: string, file: File) => {
    const formData = new FormData();
    formData.set("file", file);
    return requestFormData<EmployeeRecord>(
      `/api/employees/${id}/avatar`,
      formData,
      { method: "POST" },
    );
  },
  deactivate: (id: string) =>
    request<EmployeeRecord>(`/api/employees/${id}`, { method: "DELETE" }),
  history: (id: string) =>
    request<EmployeeHistoryResponse>(`/api/employees/${id}/history`),
  getProfile: (id: string) =>
    request<EmployeeProfileData>(`/api/employees/${id}/profile`),
};

// ─── Attendance ────────────────────────────────────────────────────────────────
export const attendance = {
  list: (params?: { date?: string; employeeId?: string }) => {
    const qs = toQueryString(params);
    return request<AttendanceRecordSummary[]>(`/api/attendance${qs}`, {
      cache: "no-store",
    });
  },
  my: () =>
    request<AttendanceRecordSummary[]>("/api/attendance/my", {
      cache: "no-store",
    }),
  today: () =>
    request<AttendanceRecordSummary | null>("/api/attendance/today", {
      cache: "no-store",
    }),
  clockIn: () =>
    request<AttendanceRecordSummary>("/api/attendance/clock-in", {
      method: "POST",
      cache: "no-store",
    }),
  clockOut: () =>
    request<AttendanceRecordSummary>("/api/attendance/clock-out", {
      method: "POST",
      cache: "no-store",
    }),
  createManual: (data: AttendanceManualCreatePayload) =>
    request<AttendanceRecordSummary>("/api/attendance/manual", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (id: string, data: AttendanceUpdatePayload) =>
    request<AttendanceRecordSummary>(`/api/attendance/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

// ─── Shift Policies ──────────────────────────────────────────────────────────
export const shifts = {
  list: () => request<ShiftPolicyRecord[]>("/api/shifts"),
  create: (data: ShiftPolicyPayload) =>
    request<ShiftPolicyRecord>("/api/shifts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (id: string, data: Partial<ShiftPolicyPayload>) =>
    request<ShiftPolicyRecord>(`/api/shifts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  remove: (id: string) =>
    request<{ message: string }>(`/api/shifts/${id}`, { method: "DELETE" }),
};

// ─── Payroll ──────────────────────────────────────────────────────────────────
export const payroll = {
  list: (month?: string) => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return request<PayrollRecordSummary[]>(`/api/payroll${qs}`);
  },
  my: () => request<PayrollRecordSummary[]>("/api/payroll/my"),
  run: (month: string) =>
    request<PayrollRunResponse>("/api/payroll/run", {
      method: "POST",
      body: JSON.stringify({ month }),
    }),
};

// ─── Leave ─────────────────────────────────────────────────────────────────────
export const leave = {
  list: (params?: { status?: string; employeeId?: string }) => {
    const qs = toQueryString(params);
    return request<LeaveRequestSummary[]>(`/api/leave${qs}`);
  },
  balances: () => request<LeaveBalanceRecord[]>("/api/leave/balances"),
  my: () => request<LeaveRequestSummary[]>("/api/leave/my"),
  myBalance: () => request<EmployeeBalanceResponse | null>("/api/leave/balance/my"),
  request: (data: LeaveRequestPayload) => {
    if (data.file) {
      const fd = new FormData();
      if (data.type) fd.set("type", data.type);
      if (data.policyId) fd.set("policyId", data.policyId);
      fd.set("startDate", data.startDate);
      fd.set("endDate", data.endDate);
      if (data.reason) fd.set("reason", data.reason);
      if (data.employeeId) fd.set("employeeId", data.employeeId);
      fd.set("file", data.file);
      return requestFormData<LeaveRequestSummary & { warnings?: string[] }>(
        "/api/leave",
        fd,
        { method: "POST" },
      );
    }
    return request<LeaveRequestSummary & { warnings?: string[] }>("/api/leave", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  approve: (id: string, note?: string) =>
    request<LeaveRequestSummary>(`/api/leave/${id}/approve`, {
      method: "PATCH",
      ...(note?.trim()
        ? { body: JSON.stringify({ note: note.trim() }) }
        : {}),
    }),
  reject: (id: string, note?: string) =>
    request<LeaveRequestSummary>(`/api/leave/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ note }),
    }),
};

// ─── Documents ────────────────────────────────────────────────────────────────
export const documents = {
  list: (params?: { category?: string; employeeId?: string }) => {
    const qs = toQueryString(params);
    return request<DocumentRecord[]>(`/api/documents${qs}`);
  },
  upload: (data: DocumentPayload) => {
    const formData = new FormData();
    formData.set("file", data.file);
    formData.set("name", data.name);
    formData.set("category", data.category);
    if (data.employeeId) {
      formData.set("employeeId", data.employeeId);
    }

    return requestFormData<DocumentRecord>("/api/documents", formData, {
      method: "POST",
    });
  },
  update: (id: string, data: DocumentUpdatePayload) => {
    const formData = new FormData();
    if (data.file) {
      formData.set("file", data.file);
    }
    if (data.name !== undefined) {
      formData.set("name", data.name);
    }
    if (data.category !== undefined) {
      formData.set("category", data.category);
    }
    if (data.employeeId !== undefined) {
      formData.set("employeeId", data.employeeId ?? "");
    }

    return requestFormData<DocumentRecord>(`/api/documents/${id}`, formData, {
      method: "PATCH",
    });
  },
  delete: (id: string) =>
    request<{ message?: string }>(`/api/documents/${id}`, { method: "DELETE" }),
};

// ─── Devices ──────────────────────────────────────────────────────────────────
export const devices = {
  list: () => request<DeviceRecord[]>("/api/devices"),
  getUsers: (id: string) =>
    request<{ users: DeviceUser[] }>(`/api/devices/${id}/users`),
  sync: (id: string) =>
    request<{ message: string }>(`/api/devices/${id}/sync`, { method: "POST" }),
};

// ─── Departments ──────────────────────────────────────────────────────────────
export const departments = {
  list: () => request<DepartmentRecord[]>("/api/departments"),
  create: (name: string) =>
    request<DepartmentRecord>("/api/departments", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  update: (id: string, name: string) =>
    request<DepartmentRecord>(`/api/departments/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),
  remove: (id: string) =>
    request<{ message: string }>(`/api/departments/${id}`, {
      method: "DELETE",
    }),
};

// ─── Job Roles ────────────────────────────────────────────────────────────────
export const jobRoles = {
  list: () => request<JobRoleRecord[]>("/api/job-roles"),
  create: (name: string) =>
    request<JobRoleRecord>("/api/job-roles", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  update: (id: string, name: string) =>
    request<JobRoleRecord>(`/api/job-roles/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),
  remove: (id: string) =>
    request<{ message: string }>(`/api/job-roles/${id}`, {
      method: "DELETE",
    }),
};

// ─── Leave Policies ───────────────────────────────────────────────────────────

export interface OrgLeavePolicyRecord {
  id: string;
  orgId: string;
  name: string;
  totalDays: number;
  isCasualFallback: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeavePoliciesResponse {
  policies: OrgLeavePolicyRecord[];
  totalAnnualDays: number;
}

export interface LeavePolicyPayload {
  name: string;
  totalDays: number;
  isCasualFallback?: boolean;
  sortOrder?: number;
}

export const leavePolicies = {
  list: () => request<LeavePoliciesResponse>("/api/leave-policies"),
  create: (data: LeavePolicyPayload) =>
    request<OrgLeavePolicyRecord>("/api/leave-policies", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  update: (id: string, data: Partial<LeavePolicyPayload>) =>
    request<OrgLeavePolicyRecord>(`/api/leave-policies/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  remove: (id: string) =>
    request<{ message: string }>(`/api/leave-policies/${id}`, {
      method: "DELETE",
    }),
};

// ─── Onboarding ───────────────────────────────────────────────────────────────
export const onboarding = {
  uploadDoc: async (tempSessionId: string, file: File, label?: string) => {
    const formData = new FormData();
    formData.set("file", file);
    formData.set("tempSessionId", tempSessionId);
    formData.set("name", label ?? file.name);
    formData.set("type", file.name.split(".").pop()?.toUpperCase() ?? "FILE");
    formData.set("size", String(file.size));
    const res = await requestFormData<{ success: boolean; data: OnboardingDocRecord }>(
      "/api/onboarding/documents",
      formData,
      { method: "POST" },
    );
    return res.data;
  },
  deleteDoc: (id: string) =>
    request<{ success: boolean }>(`/api/onboarding/documents/${id}`, {
      method: "DELETE",
    }),
  submit: (payload: OnboardingSubmitPayload) =>
    request<{ success: boolean }>("/api/onboarding/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  repairAvatar: () =>
    request<{ success: boolean; avatarUrl: string | null }>(
      "/api/onboarding/repair-avatar",
      { method: "POST" },
    ),
};

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboard = {
  stats: () =>
    request<SuperAdminDashboardStats | HrAdminDashboardStats>(
      "/api/dashboard/stats",
      {
        cache: "no-store",
      },
    ),
  myStats: () => request<Record<string, unknown>>("/api/dashboard/my-stats"),
  auditLogs: () => request<AuditLogEntry[]>("/api/dashboard/audit-logs"),
};
