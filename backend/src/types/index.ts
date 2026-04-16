export type Role = 'SUPER_ADMIN' | 'HR_ADMIN' | 'EMPLOYEE';

export interface JwtPayload {
  userId: string;
  email: string;
  role: Role;
  orgId: string | null;
  employeeId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user: JwtPayload;
    }
  }
}
