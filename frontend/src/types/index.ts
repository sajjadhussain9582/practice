export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  role: string;
  location: string;
  status: 'Active' | 'Inactive' | 'On Leave';
  joinDate: string;
  avatar: string;
  salary: number;
  managerId?: string;
  deviceUserId?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  avatar: string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  hours: number | null;
  status: 'Present' | 'Absent' | 'Late' | 'Half Day';
  overtime: number;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  avatar: string;
  department: string;
  baseSalary: number;
  overtime: number;
  deductions: number;
  tax: number;
  netPay: number;
  status: 'Processed' | 'Pending' | 'Failed';
  month: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  avatar: string;
  type: 'Annual Leave' | 'Sick Leave' | 'Personal Leave' | 'Maternity/Paternity';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'Approved' | 'Pending' | 'Rejected';
}

export interface LeaveBalance {
  annualLeave: { used: number; total: number };
  sickLeave: { used: number; total: number };
  personalLeave: { used: number; total: number };
  maternityLeave: { used: number; total: number };
}

export interface Document {
  id: string;
  name: string;
  category: 'Contracts' | 'Tax Forms' | 'Identity' | 'Legal' | 'Reviews' | 'Policies';
  size: string;
  uploadedBy: string;
  date: string;
  type: 'PDF' | 'Image' | 'DOC';
}

export interface AuditLog {
  id: string;
  action: string;
  entity: string;
  details: string;
  performedBy: string;
  timestamp: string;
}

export interface AttritionRisk {
  employeeId: string;
  employeeName: string;
  avatar: string;
  department: string;
  role: string;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
  riskScore: number;
  reason: string;
}
