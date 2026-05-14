import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { auth as apiAuth } from '../lib/api';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { AuthContext, type AuthUser } from './authContext';

const USER_CACHE_KEY = 'teamops.auth.user';
const ACCESS_TOKEN_KEY = 'teamops.auth.access_token';

function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: AuthUser | null) {
  try {
    if (user) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage failures; auth still works from memory.
  }
}

function readCachedAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeCachedAccessToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Ignore storage failures; auth still works from memory.
  }
}

async function fetchAppUser(): Promise<AuthUser | null> {
  try {
    console.log('Calling /api/auth/me...');
    const user = await apiAuth.me();
    console.log('Got user from /api/auth/me:', user);
    return user;
  } catch (err) {
    console.error('fetchAppUser error:', err);
    return null;
  }
}

function createSession(accessToken: string): Session {
  return { access_token: accessToken } as unknown as Session;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const t = readCachedAccessToken();
    return t ? createSession(t) : null;
  });
  const [user, setUser] = useState<AuthUser | null>(() => readCachedUser());
  const [authReady, setAuthReady] = useState(() => !isSupabaseConfigured());

  useEffect(() => {
    // When Supabase is off, `authReady` is already true from initial state — no setState here (avoids sync setState in effect).
    if (!isSupabaseConfigured()) {
      return;
    }

    const sb = getSupabase();
    let authReadySet = false;
    const readyTimeout = window.setTimeout(() => {
      setAuthReadyOnce();
    }, 1200);

    const setAuthReadyOnce = () => {
      if (!authReadySet) {
        authReadySet = true;
        setAuthReady(true);
      }
    };

    const hydrateFromToken = async (token: string | null) => {
      const nextSession = token ? createSession(token) : null;
      setSession(nextSession);
      writeCachedAccessToken(token);

      if (!token) {
        setUser(null);
        writeCachedUser(null);
        return;
      }

      const cachedUser = readCachedUser();
      if (cachedUser) {
        setUser(cachedUser);
      }

      const appUser = await fetchAppUser();
      if (appUser) {
        setUser(appUser);
        writeCachedUser(appUser);
        return;
      }

      setUser(cachedUser);
    };

    sb.auth
      .getSession()
      .then(({ data: { session: initialSession } }) => {
        const cachedToken = readCachedAccessToken();
        setAuthReadyOnce();
        void hydrateFromToken(initialSession?.access_token ?? cachedToken);
      })
      .catch(() => {
        const cachedToken = readCachedAccessToken();
        if (cachedToken) {
          void hydrateFromToken(cachedToken);
        } else {
          setUser(null);
        }
        setAuthReadyOnce();
      });

    const { data: sub } = sb.auth.onAuthStateChange(async (_event, nextSession) => {
      const cachedToken = readCachedAccessToken();
      await hydrateFromToken(nextSession?.access_token ?? cachedToken);
      setAuthReadyOnce();
    });

    return () => {
      window.clearTimeout(readyTimeout);
      sub.subscription.unsubscribe();
    };
  }, []);

  async function login(email: string, password: string): Promise<AuthUser> {
    if (!email?.trim() || !password) {
      throw new Error('Email and password are required');
    }
    console.log('Starting backend login for:', email);
    const backendLogin = await apiAuth.login(email.trim(), password);

    setSession(createSession(backendLogin.token));
    writeCachedAccessToken(backendLogin.token);
    setUser(backendLogin.user);
    writeCachedUser(backendLogin.user);
    setAuthReady(true);
    console.log('Login complete, returning user:', backendLogin.user);
    return backendLogin.user;
  }

  async function selectOrganization(orgId: string): Promise<AuthUser> {
    if (!orgId?.trim()) {
      throw new Error('Organization is required');
    }
    const updatedUser = await apiAuth.selectOrganization(orgId);
    setUser(updatedUser);
    writeCachedUser(updatedUser);
    return updatedUser;
  }

  async function refreshUser(): Promise<void> {
    const appUser = await apiAuth.me();
    if (appUser) {
      setUser(appUser);
      writeCachedUser(appUser);
    }
  }

  const logout = useCallback(async () => {
    if (isSupabaseConfigured()) {
      await getSupabase().auth.signOut();
    }
    setSession(null);
    setUser(null);
    writeCachedUser(null);
    writeCachedAccessToken(null);
  }, []);

  const isAuthenticated = Boolean(session?.access_token && user);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        login,
        selectOrganization,
        logout,
        refreshUser,
        isAuthenticated,
        authReady,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
