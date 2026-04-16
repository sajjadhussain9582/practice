import type { Employee, AttendanceRecord, PayrollRecord, LeaveRequest, LeaveBalance, Document, AuditLog, AttritionRisk } from '../types';

export const employees: Employee[] = [
  {
    id: 'e1',
    name: 'Sarah Chen',
    email: 'sarah.chen@company.com',
    phone: '+1 555-0101',
    department: 'Engineering',
    role: 'Senior Developer',
    location: 'New York',
    status: 'Active',
    joinDate: '3/15/2023',
    avatar: 'SC',
    salary: 8500,
    managerId: undefined,
  },
  {
    id: 'e2',
    name: 'Mike Johnson',
    email: 'mike.jh@company.com',
    phone: '+1 555-0102',
    department: 'Design',
    role: 'UI/UX Lead',
    location: 'San Francisco',
    status: 'Active',
    joinDate: '8/20/2022',
    avatar: 'MJ',
    salary: 7800,
  },
  {
    id: 'e3',
    name: 'Emily Davis',
    email: 'emily.d@company.com',
    phone: '+1 555-0103',
    department: 'HR',
    role: 'HR Manager',
    location: 'Chicago',
    status: 'On Leave',
    joinDate: '1/10/2021',
    avatar: 'ED',
    salary: 7200,
  },
  {
    id: 'e4',
    name: 'David Park',
    email: 'david.p@company.com',
    phone: '+1 555-0104',
    department: 'Engineering',
    role: 'Backend Engineer',
    location: 'Austin',
    status: 'Active',
    joinDate: '6/1/2024',
    avatar: 'DP',
    salary: 8000,
  },
  {
    id: 'e5',
    name: 'Lisa Wang',
    email: 'lisa.w@company.com',
    phone: '+1 555-0105',
    department: 'Marketing',
    role: 'Marketing Director',
    location: 'Boston',
    status: 'Active',
    joinDate: '11/25/2020',
    avatar: 'LW',
    salary: 9200,
  },
  {
    id: 'e6',
    name: 'James Wilson',
    email: 'james.w@company.com',
    phone: '+1 555-0106',
    department: 'Finance',
    role: 'Financial Analyst',
    location: 'Denver',
    status: 'Inactive',
    joinDate: '9/5/2023',
    avatar: 'JW',
    salary: 7500,
  },
  {
    id: 'e7',
    name: 'Ana Rodriguez',
    email: 'ana.r@company.com',
    phone: '+1 555-0107',
    department: 'Engineering',
    role: 'QA Lead',
    location: 'Miami',
    status: 'Active',
    joinDate: '4/12/2022',
    avatar: 'AR',
    salary: 7800,
  },
  {
    id: 'e8',
    name: 'Tom Brown',
    email: 'tom.b@company.com',
    phone: '+1 555-0108',
    department: 'Sales',
    role: 'Account Executive',
    location: 'Seattle',
    status: 'Active',
    joinDate: '1/15/2024',
    avatar: 'TB',
    salary: 6800,
  },
];

export const attendanceRecords: AttendanceRecord[] = [
  {
    id: 'a1', employeeId: 'e1', employeeName: 'Sarah Chen', avatar: 'SC',
    date: '2026-04-09', clockIn: '09:08', clockOut: '18:08', hours: 9, status: 'Present', overtime: 1,
  },
  {
    id: 'a2', employeeId: 'e2', employeeName: 'Mike Johnson', avatar: 'MJ',
    date: '2026-04-09', clockIn: '09:32', clockOut: '18:15', hours: 8.7, status: 'Late', overtime: 0,
  },
  {
    id: 'a3', employeeId: 'e3', employeeName: 'Emily Davis', avatar: 'ED',
    date: '2026-04-09', clockIn: null, clockOut: null, hours: null, status: 'Absent', overtime: 0,
  },
  {
    id: 'a4', employeeId: 'e4', employeeName: 'David Park', avatar: 'DP',
    date: '2026-04-09', clockIn: '08:45', clockOut: '20:30', hours: 11.75, status: 'Present', overtime: 3.75,
  },
  {
    id: 'a5', employeeId: 'e5', employeeName: 'Lisa Wang', avatar: 'LW',
    date: '2026-04-09', clockIn: '09:05', clockOut: '17:30', hours: 8.4, status: 'Present', overtime: 0,
  },
  {
    id: 'a6', employeeId: 'e7', employeeName: 'Ana Rodriguez', avatar: 'AR',
    date: '2026-04-09', clockIn: '09:00', clockOut: '13:30', hours: 4.5, status: 'Half Day', overtime: 0,
  },
  {
    id: 'a7', employeeId: 'e8', employeeName: 'Tom Brown', avatar: 'TB',
    date: '2026-04-09', clockIn: '10:15', clockOut: '18:00', hours: 7.75, status: 'Late', overtime: 0,
  },
];

export const payrollRecords: PayrollRecord[] = [
  { id: 'p1', employeeId: 'e1', employeeName: 'Sarah Chen', avatar: 'SC', department: 'Engineering', baseSalary: 8500, overtime: 450, deductions: 200, tax: 1850, netPay: 6900, status: 'Processed', month: 'April 2026' },
  { id: 'p2', employeeId: 'e2', employeeName: 'Mike Johnson', avatar: 'MJ', department: 'Design', baseSalary: 7800, overtime: 0, deductions: 150, tax: 1650, netPay: 6000, status: 'Processed', month: 'April 2026' },
  { id: 'p3', employeeId: 'e3', employeeName: 'Emily Davis', avatar: 'ED', department: 'HR', baseSalary: 7200, overtime: 0, deductions: 180, tax: 1480, netPay: 5540, status: 'Processed', month: 'April 2026' },
  { id: 'p4', employeeId: 'e4', employeeName: 'David Park', avatar: 'DP', department: 'Engineering', baseSalary: 8000, overtime: 850, deductions: 200, tax: 1930, netPay: 6720, status: 'Processed', month: 'April 2026' },
  { id: 'p5', employeeId: 'e5', employeeName: 'Lisa Wang', avatar: 'LW', department: 'Marketing', baseSalary: 9200, overtime: 0, deductions: 250, tax: 1990, netPay: 6960, status: 'Processed', month: 'April 2026' },
  { id: 'p6', employeeId: 'e6', employeeName: 'James Wilson', avatar: 'JW', department: 'Finance', baseSalary: 7500, overtime: 200, deductions: 170, tax: 1580, netPay: 5950, status: 'Processed', month: 'April 2026' },
  { id: 'p7', employeeId: 'e7', employeeName: 'Ana Rodriguez', avatar: 'AR', department: 'Engineering', baseSalary: 7800, overtime: 380, deductions: 190, tax: 1660, netPay: 6330, status: 'Processed', month: 'April 2026' },
  { id: 'p8', employeeId: 'e8', employeeName: 'Tom Brown', avatar: 'TB', department: 'Sales', baseSalary: 6800, overtime: 0, deductions: 160, tax: 1440, netPay: 5200, status: 'Processed', month: 'April 2026' },
];

export const leaveRequests: LeaveRequest[] = [
  { id: 'l1', employeeId: 'e1', employeeName: 'Sarah Chen', avatar: 'SC', type: 'Annual Leave', startDate: '4/14/2026', endDate: '4/18/2026', days: 5, reason: 'Family vacation', status: 'Approved' },
  { id: 'l2', employeeId: 'e2', employeeName: 'Mike Johnson', avatar: 'MJ', type: 'Sick Leave', startDate: '4/10/2026', endDate: '4/10/2026', days: 1, reason: 'Not feeling well.', status: 'Pending' },
  { id: 'l3', employeeId: 'e4', employeeName: 'David Park', avatar: 'DP', type: 'Personal Leave', startDate: '4/20/2026', endDate: '4/21/2026', days: 2, reason: 'Personal matters', status: 'Pending' },
  { id: 'l4', employeeId: 'e5', employeeName: 'Lisa Wang', avatar: 'LW', type: 'Annual Leave', startDate: '5/1/2026', endDate: '5/5/2026', days: 5, reason: 'Travel plans', status: 'Approved' },
  { id: 'l5', employeeId: 'e7', employeeName: 'Ana Rodriguez', avatar: 'AR', type: 'Maternity/Paternity', startDate: '6/1/2026', endDate: '8/31/2026', days: 90, reason: 'Maternity', status: 'Approved' },
];

export const leaveBalance: LeaveBalance = {
  annualLeave: { used: 8, total: 20 },
  sickLeave: { used: 3, total: 10 },
  personalLeave: { used: 2, total: 5 },
  maternityLeave: { used: 0, total: 90 },
};

export const documents: Document[] = [
  { id: 'd1', name: 'Employment Contract - Sarah Chen', category: 'Contracts', size: '245 KB', uploadedBy: 'HR Admin', date: '3/15/2023', type: 'PDF' },
  { id: 'd2', name: 'Tax Form W-4 - Mike Johnson', category: 'Tax Forms', size: '120 KB', uploadedBy: 'HR Admin', date: '8/20/2022', type: 'PDF' },
  { id: 'd3', name: 'ID Verification - Emily Davis', category: 'Identity', size: '1.2 MB', uploadedBy: 'System', date: '1/10/2021', type: 'Image' },
  { id: 'd4', name: 'NDA Agreement - David Park', category: 'Legal', size: '189 KB', uploadedBy: 'Legal Team', date: '6/1/2024', type: 'PDF' },
  { id: 'd5', name: 'Performance Review Q1 2026', category: 'Reviews', size: '340 KB', uploadedBy: 'HR Admin', date: '4/1/2026', type: 'PDF' },
  { id: 'd6', name: 'Company Handbook v3.2', category: 'Policies', size: '2.1 MB', uploadedBy: 'HR Director', date: '1/15/2026', type: 'PDF' },
];

export const documentCounts = {
  Contracts: 45,
  'Tax Forms': 120,
  Identity: 85,
  Legal: 32,
  Reviews: 67,
  Policies: 12,
};

export const auditLogs: AuditLog[] = [
  { id: 'au1', action: 'Salary updated', entity: 'David Park', details: 'Base Salary: $7,500 → $8,000', performedBy: 'HR Admin', timestamp: '2026-04-09 14:32:06' },
  { id: 'au2', action: 'Role changed', entity: 'Sarah Chen', details: 'Developer → Senior Developer', performedBy: 'HR Director', timestamp: '2026-04-09 11:15:06' },
  { id: 'au3', action: 'Clock-in anomaly', entity: 'Mike Johnson', details: 'Late clock in: 09:37 (threshold: 09:00)', performedBy: 'System', timestamp: '2026-04-09 09:32:00' },
  { id: 'au4', action: 'Leave approved', entity: 'Sarah Chen', details: 'Annual Leave: 4/14 – 4/18 (5 days)', performedBy: 'Emily Davis', timestamp: '2026-04-08 16:45:00' },
  { id: 'au5', action: 'Document uploaded', entity: 'Company Handbook', details: 'v3.2 uploaded to Policies vault', performedBy: 'HR Director', timestamp: '2026-04-08 10:20:00' },
  { id: 'au6', action: 'Employee onboarded', entity: 'Tom Brown', details: 'New employee added to Sales dept.', performedBy: 'HR Admin', timestamp: '2026-04-07 09:00:00' },
];

export const attritionRisks: AttritionRisk[] = [
  { employeeId: 'e8', employeeName: 'Tom Brown', avatar: 'TB', department: 'Sales', role: 'Account Executive', riskLevel: 'High Risk', riskScore: 85, reason: 'Low engagement, frequent absences' },
  { employeeId: 'e6', employeeName: 'James Wilson', avatar: 'JW', department: 'Finance', role: 'Financial Analyst', riskLevel: 'Medium Risk', riskScore: 62, reason: 'Stagnant role, no promotion in 2 years' },
  { employeeId: 'e2', employeeName: 'Mike Johnson', avatar: 'MJ', department: 'Design', role: 'UI/UX Lead', riskLevel: 'Medium Risk', riskScore: 58, reason: 'Late pattern detected, overtime stress' },
];

export const payrollTrend = [
  { month: 'Jan', amount: 245000 },
  { month: 'Feb', amount: 248000 },
  { month: 'Mar', amount: 251000 },
  { month: 'Apr', amount: 249000 },
  { month: 'May', amount: 253000 },
  { month: 'Jun', amount: 268000 },
];

export const weeklyAttendance = [
  { day: 'Mon', present: 140, absent: 10 },
  { day: 'Tue', present: 135, absent: 15 },
  { day: 'Wed', present: 138, absent: 12 },
  { day: 'Thu', present: 142, absent: 8 },
  { day: 'Fri', present: 128, absent: 22 },
];

export const departmentHeadcount = [
  { dept: 'Engineering', count: 42 },
  { dept: 'Design', count: 18 },
  { dept: 'Marketing', count: 22 },
  { dept: 'HR', count: 12 },
  { dept: 'Sales', count: 28 },
  { dept: 'Finance', count: 15 },
];

export const turnoverTrend = [
  { month: 'Jan', rate: 3.2 },
  { month: 'Feb', rate: 3.8 },
  { month: 'Mar', rate: 4.1 },
  { month: 'Apr', rate: 3.9 },
  { month: 'May', rate: 4.5 },
  { month: 'Jun', rate: 4.8 },
];

export const sentimentData = [
  { name: 'Positive', value: 62, color: '#22c55e' },
  { name: 'Neutral',  value: 25, color: '#f59e0b' },
  { name: 'Negative', value: 13, color: '#ef4444' },
];
