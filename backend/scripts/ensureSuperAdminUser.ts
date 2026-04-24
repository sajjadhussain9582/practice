/// <reference types="node" />
import * as argon2 from 'argon2';
import type { PrismaClient } from '@prisma/client';
import { upsertSupabaseAuthUser } from '../src/lib/supabaseAdmin';

export const SUPER_ADMIN_DEFAULT_EMAIL = 'admin@gmail.com';
export const SUPER_ADMIN_DEFAULT_PASSWORD = 'superadmin12';

/**
 * Ensures a single SUPER_ADMIN exists (Prisma). Optional env overrides:
 * SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_NAME
 */
export async function ensureSuperAdminUser(prisma: PrismaClient): Promise<void> {
  const email = (process.env.SUPER_ADMIN_EMAIL || SUPER_ADMIN_DEFAULT_EMAIL).toLowerCase().trim();
  const password = process.env.SUPER_ADMIN_PASSWORD || SUPER_ADMIN_DEFAULT_PASSWORD;
  const name = process.env.SUPER_ADMIN_NAME || 'Super Admin';
  const passwordHash = await argon2.hash(password);

  await upsertSupabaseAuthUser({
    email,
    password,
    name,
    role: 'SUPER_ADMIN',
  });

  await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      name,
      role: 'SUPER_ADMIN',
      mustResetPassword: false,
    },
    update: {
      passwordHash,
      name,
      role: 'SUPER_ADMIN',
      orgId: null,
      employeeId: null,
      isActive: true,
      mustResetPassword: false,
    },
  });

  console.log(`✅ Super admin upserted: ${email}`);
  console.log(`   Password: ${password}`);
}
