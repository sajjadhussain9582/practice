import { Router } from 'express';
import * as argon2 from 'argon2';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { signToken } from '../lib/jwt';
import { authenticate } from '../middleware/authenticate';
import { createAuditLog } from '../lib/audit';
import { upsertSupabaseAuthUser, verifySupabasePasswordLogin } from '../lib/supabaseAdmin';

const router = Router();

function serializeUser(
  user: {
    id: string;
    name: string;
    email: string;
    role: 'SUPER_ADMIN' | 'HR_ADMIN' | 'EMPLOYEE';
    orgId: string | null;
    employeeId: string | null;
    mustResetPassword: boolean;
    org: { id: string; name: string; slug: string } | null;
    employee?: { onboardingCompleted: boolean } | null;
  }
) {
  if (user.role === 'SUPER_ADMIN') {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      orgId: null,
      employeeId: null,
      mustResetPassword: user.mustResetPassword,
      onboardingCompleted: false,
      org: null,
    };
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    orgId: user.orgId,
    employeeId: user.employeeId,
    mustResetPassword: user.mustResetPassword,
    onboardingCompleted: user.employee?.onboardingCompleted ?? false,
    org: user.org,
  };
}

// ─── Login ────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password format' });
    return;
  }

  const { email, password } = parsed.data;

  const normalizedEmail = email.toLowerCase().trim();
  const userFromSupabase = await verifySupabasePasswordLogin({ email: normalizedEmail, password });

  let user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      org: { select: { id: true, name: true, slug: true } },
      employee: { select: { onboardingCompleted: true } },
    },
  });

  if (userFromSupabase) {
    const passwordHash = await argon2.hash(password);
    if (!user) {
      const orgId = userFromSupabase.orgId ?? null;
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: userFromSupabase.name ?? normalizedEmail.split('@')[0],
          role:
            (userFromSupabase.role as 'SUPER_ADMIN' | 'HR_ADMIN' | 'EMPLOYEE' | undefined) ??
            'EMPLOYEE',
          orgId,
          passwordHash,
          mustResetPassword: false,
          isActive: true,
        },
        include: { org: { select: { id: true, name: true, slug: true } }, employee: { select: { onboardingCompleted: true } } },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          isActive: true,
          lastLoginAt: new Date(),
        },
        include: { org: { select: { id: true, name: true, slug: true } }, employee: { select: { onboardingCompleted: true } } },
      });
    }
  } else if (user && user.isActive && (await argon2.verify(user.passwordHash, password))) {
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
  } else {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    orgId: user.role === 'SUPER_ADMIN' ? null : user.orgId,
    employeeId: user.role === 'SUPER_ADMIN' ? null : user.employeeId,
  });

  res.json({
    token,
    user: serializeUser(user),
  });
});

// ─── Me ───────────────────────────────────────────────────────────────────────
router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: {
      org: { select: { id: true, name: true, slug: true } },
      employee: { select: { onboardingCompleted: true } },
    },
  });

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json(serializeUser(user));
});

// ─── Select active organization for HR admins ─────────────────────────────────
router.post('/select-organization', authenticate, async (req, res) => {
  const schema = z.object({
    orgId: z.string().min(1),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Organization ID is required' });
    return;
  }

  if (req.user.role !== 'HR_ADMIN') {
    res.status(403).json({ error: 'Only HR admins can select an organization' });
    return;
  }

  if (req.user.orgId && req.user.orgId !== parsed.data.orgId) {
    res.status(403).json({ error: 'HR admins can only select their assigned organization' });
    return;
  }

  const org = await prisma.organization.findUnique({
    where: { id: parsed.data.orgId },
    select: { id: true, name: true, slug: true },
  });

  if (!org) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  const user = await prisma.user.update({
    where: { id: req.user.userId },
    data: { orgId: org.id },
    include: {
      org: { select: { id: true, name: true, slug: true } },
      employee: { select: { onboardingCompleted: true } },
    },
  });

  await createAuditLog({
    orgId: org.id,
    action: 'Organization selected',
    entity: org.name,
    entityId: org.id,
    details: `Selected organization context switched to ${org.name}`,
    performedBy: user.email,
  });

  res.json(serializeUser(user));
});

// ─── Change Password ──────────────────────────────────────────────────────────
router.post('/change-password', authenticate, async (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 8 characters' });
    return;
  }

  const { currentPassword, newPassword } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const valid = await argon2.verify(user.passwordHash, currentPassword);
  if (!valid) {
    res.status(400).json({ error: 'Current password is incorrect' });
    return;
  }

  const newHash = await argon2.hash(newPassword);

  await upsertSupabaseAuthUser({
    email: user.email,
    password: newPassword,
    name: user.name,
    role: user.role,
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash, mustResetPassword: false },
  });

  if (user.orgId) {
    await createAuditLog({
      orgId: user.orgId,
      action: 'Password changed',
      entity: user.name,
      entityId: user.id,
      performedBy: user.name,
      ipAddress: req.ip,
    });
  }

  res.json({ message: 'Password changed successfully' });
});

// ─── Reset Password (admin sets temp password for a user) ─────────────────────
router.post('/reset-password', authenticate, async (req, res) => {
  const schema = z.object({
    userId: z.string(),
    newPassword: z.string().min(8),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { userId, newPassword } = parsed.data;

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (req.user.role === 'HR_ADMIN' && target.orgId !== req.user.orgId) {
    res.status(403).json({ error: 'Cannot reset password for users outside your organization' });
    return;
  }

  const newHash = await argon2.hash(newPassword);

  await upsertSupabaseAuthUser({
    email: target.email,
    password: newPassword,
    name: target.name,
    role: target.role,
  });

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newHash, mustResetPassword: true },
  });

  res.json({ message: 'Password reset. User will be prompted to change it on next login.' });
});

export default router;
