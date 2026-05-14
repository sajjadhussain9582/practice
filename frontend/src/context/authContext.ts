import { createContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { LoginResponse } from '../lib/api';

export type AuthUser = LoginResponse['user'];

export interface AuthContextType {
  user: AuthUser | null;
  session: Session | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  selectOrganization: (orgId: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
  /** False until first Supabase session check finishes */
  authReady: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);
