import jwt from 'jsonwebtoken';
import prisma from './prisma';
import type { JwtPayload } from '../types';

function isAppJwtPayload(decoded: jwt.JwtPayload): decoded is jwt.JwtPayload & JwtPayload {
  return (
    typeof decoded.userId === 'string' &&
    typeof decoded.email === 'string' &&
    typeof decoded.role === 'string'
  );
}

function normalizeUserScope(payload: JwtPayload): JwtPayload {
  if (payload.role === 'SUPER_ADMIN') {
    return {
      ...payload,
      orgId: null,
      employeeId: null,
    };
  }

  return payload;
}

async function prismaUserFromEmail(emailRaw: string | null | undefined): Promise<JwtPayload | null> {
  const email = typeof emailRaw === 'string' ? emailRaw.toLowerCase().trim() : null;
  if (!email) return null;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.isActive) return null;

  return normalizeUserScope({
    userId: user.id,
    email: user.email,
    role: user.role,
    orgId: user.orgId,
    employeeId: user.employeeId,
  });
}

/**
 * Validates a Supabase access token via GoTrue (no local JWT secret required).
 * Uses the same URL + anon key as the frontend.
 */
async function resolveFromSupabaseAuthApi(token: string): Promise<JwtPayload | null> {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '').trim();
  const apikey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || !apikey) return null;

  try {
    const res = await fetch(`${base}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey,
      },
    });
    if (!res.ok) return null;

    const body = (await res.json()) as { email?: string };
    return prismaUserFromEmail(body.email);
  } catch {
    return null;
  }
}

/**
 * Resolves a Bearer token to the app `JwtPayload`.
 * 1) Custom TeamOps JWT (`JWT_SECRET`) — issued by POST /api/auth/login
 * 2) Supabase access token via HS256 (`SUPABASE_JWT_SECRET`) + Prisma user by email
 * 3) Supabase access token via Auth API (`SUPABASE_URL` + anon/service key) — use if JWT secret is unset/wrong
 */
export async function resolveAccessToken(token: string): Promise<JwtPayload | null> {
  const appSecret = process.env.JWT_SECRET;
  if (appSecret) {
    try {
      const decoded = jwt.verify(token, appSecret) as jwt.JwtPayload;
      if (isAppJwtPayload(decoded)) {
        const user = await prisma.user.findUnique({
          where: { id: decoded.userId },
          select: {
            id: true,
            email: true,
            role: true,
            orgId: true,
            employeeId: true,
            isActive: true,
          },
        });

        if (user?.isActive) {
          return normalizeUserScope({
            userId: user.id,
            email: user.email,
            role: user.role,
            orgId: user.orgId,
            employeeId: user.employeeId,
          });
        }
      }
    } catch {
      /* try Supabase */
    }
  }

  const supabaseSecret = process.env.SUPABASE_JWT_SECRET?.trim();
  if (supabaseSecret) {
    try {
      const decoded = jwt.verify(token, supabaseSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      const resolved = await prismaUserFromEmail(
        typeof decoded.email === 'string' ? decoded.email : null
      );
      if (resolved) return resolved;
    } catch {
      /* fall through to Auth API */
    }
  }

  const fromApi = await resolveFromSupabaseAuthApi(token);
  if (fromApi) return fromApi;

  return null;
}
