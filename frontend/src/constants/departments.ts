export const ALL_DEPARTMENTS_OPTION = "All Departments" as const;

export const DEPARTMENT_OPTIONS = [
  ALL_DEPARTMENTS_OPTION,
  "Engineering",
  "Design",
  "HR",
  "Marketing",
  "Finance",
  "Sales",
] as const;

export const EMPLOYEE_DEPARTMENT_OPTIONS = DEPARTMENT_OPTIONS.filter(
  (department) => department !== ALL_DEPARTMENTS_OPTION,
);

export type DepartmentOption = (typeof DEPARTMENT_OPTIONS)[number];
