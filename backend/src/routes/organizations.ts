import { Prisma } from '@prisma/client';
import { Router } from 'express';
import * as argon2 from 'argon2';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/roleGuard';
import { createAuditLog } from '../lib/audit';
import { upsertSupabaseAuthUser } from '../lib/supabaseAdmin';

const router = Router();

function mapOrganizationSummary<T extends {
  users: Array<unknown>;
  _count: { employees: number };
}>(org: T) {
  return {
    ...org,
    _count: {
      employees: org._count.employees,
      users: org.users.length,
    },
  };
}

function handleOrganizationRouteError(
  error: unknown,
  res: {
    status: (code: number) => { json: (body: Record<string, unknown>) => void };
  },
  fallbackMessage: string
) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({ error: 'Organization already exists' });
      return;
    }

    if (error.code === 'P1001') {
      res.status(503).json({
        error: 'Database is temporarily unavailable. Please try again in a moment.',
      });
      return;
    }
  }

  if (error instanceof Error && /Can\'t reach database server|connect|timeout/i.test(error.message)) {
    res.status(503).json({
      error: 'Database is temporarily unavailable. Please try again in a moment.',
    });
    return;
  }

  console.error('[organizations route error]', error);
  res.status(500).json({ error: fallbackMessage });
}

// All routes require authentication
router.use(authenticate);

// ─── Get organizations for current user ───────────────────────────────────────
// SUPER_ADMIN: sees all organizations
// HR_ADMIN: sees only their assigned organization
router.get('/my', async (req, res) => {
  try {
    if (req.user.role === 'SUPER_ADMIN') {
      const orgs = await prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          users: {
            where: { role: 'HR_ADMIN', isActive: true },
            select: { id: true },
          },
          _count: { select: { employees: true } },
        },
      });
      res.json(orgs.map(mapOrganizationSummary));
    } else if (req.user.role === 'HR_ADMIN') {
      if (!req.user.orgId) {
        res.json([]);
        return;
      }
      const org = await prisma.organization.findUnique({
        where: { id: req.user.orgId },
        include: {
          users: {
            where: { role: 'HR_ADMIN', isActive: true },
            select: { id: true },
          },
          _count: { select: { employees: true } },
        },
      });
      res.json(org ? [mapOrganizationSummary(org)] : []);
    } else {
      res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
  } catch (error) {
    handleOrganizationRouteError(error, res, 'Failed to load organizations');
  }
});

// ─── List all organizations (SUPER_ADMIN only) ───────────────────────────────
router.get('/', requireRole('SUPER_ADMIN'), async (_req, res) => {
  try {
    const orgs = await prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        users: {
          where: { role: 'HR_ADMIN', isActive: true },
          select: { id: true },
        },
        _count: { select: { employees: true } },
      },
    });
    res.json(orgs.map(mapOrganizationSummary));
  } catch (error) {
    handleOrganizationRouteError(error, res, 'Failed to load organizations');
  }
});

// ─── Get single organization ──────────────────────────────────────────────────
router.get('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  const orgId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      users: {
        where: { role: 'HR_ADMIN' },
        select: { id: true, name: true, email: true, isActive: true, lastLoginAt: true },
      },
      _count: { select: { employees: true } },
    },
  });

  if (!org) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }

  res.json(org);
});

// ─── Create organization (SUPER_ADMIN only) ──────────────────────────────────
router.post('/', requireRole('SUPER_ADMIN'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, or hyphens'),
    industry: z.string().optional(),
    plan: z.enum(['FREE', 'PRO', 'ENTERPRISE']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    const existing = await prisma.organization.findUnique({ where: { slug: parsed.data.slug } });
    if (existing) {
      res.status(409).json({ error: 'Organization already exists' });
      return;
    }

    const org = await prisma.organization.create({ data: parsed.data });
    res.status(201).json(org);
  } catch (error) {
    handleOrganizationRouteError(error, res, 'Failed to create organization');
  }
});

// ─── Update organization (SUPER_ADMIN only) ──────────────────────────────────
router.patch('/:id', requireRole('SUPER_ADMIN'), async (req, res) => {
  const orgId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const schema = z.object({
    name: z.string().min(2).optional(),
    industry: z.string().optional(),
    plan: z.enum(['FREE', 'PRO', 'ENTERPRISE']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const org = await prisma.organization.update({
    where: { id: orgId },
    data: parsed.data,
  });

  res.json(org);
});

// ─── Assign HR Admin to organization (SUPER_ADMIN only) ─────────────────────
router.post('/:id/assign-hr-admin', requireRole('SUPER_ADMIN'), async (req, res) => {
  const orgId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(8),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  try {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      res.status(404).json({ error: 'Organization not found' });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser && existingUser.role !== 'HR_ADMIN') {
      res.status(409).json({ error: 'A user with this email already exists under a different role' });
      return;
    }

    const passwordHash = await argon2.hash(parsed.data.password);

    await upsertSupabaseAuthUser({
      email: normalizedEmail,
      password: parsed.data.password,
      name: parsed.data.name,
      role: 'HR_ADMIN',
      orgId: org.id,
    });
    const hrAdmin = existingUser
      ? await prisma.user.update({
          where: { email: normalizedEmail },
          data: {
            name: parsed.data.name,
            passwordHash,
            role: 'HR_ADMIN',
            orgId: org.id,
            mustResetPassword: true,
            isActive: true,
          },
        })
      : await prisma.user.create({
          data: {
            name: parsed.data.name,
            email: normalizedEmail,
            passwordHash,
            role: 'HR_ADMIN',
            orgId: org.id,
            mustResetPassword: true,
          },
        });

    await createAuditLog({
      orgId: org.id,
      action: 'HR Admin assigned',
      entity: org.name,
      entityId: org.id,
      details: `${parsed.data.name} (${parsed.data.email}) assigned as HR Admin`,
      performedBy: req.user.email,
    });

    res.status(201).json({
      message: 'HR Admin created successfully',
      user: { id: hrAdmin.id, name: hrAdmin.name, email: hrAdmin.email, role: hrAdmin.role },
    });
  } catch (error) {
    handleOrganizationRouteError(error, res, 'Failed to assign HR Admin');
  }
});

export default router;
