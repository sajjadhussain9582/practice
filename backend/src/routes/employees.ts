import path from "node:path";
import { Router } from "express";
import * as argon2 from "argon2";
import { z } from "zod";
import prisma from "../lib/prisma";
import { authenticate } from "../middleware/authenticate";
import { requireRole, requireOrgAccess } from "../middleware/roleGuard";
import { createAuditLog } from "../lib/audit";
import { upsertSupabaseAuthUser } from "../lib/supabaseAdmin";
import { sendTemplate } from "../services/notifications";
import { uploadSingleFile } from "../middleware/upload";
import {
  buildStoragePath,
  deleteStorageObject,
  getStorageBucket,
  parseStoragePathFromPublicUrl,
  replaceStorageObject,
  sanitizeObjectName,
  toCamelCaseSegment,
} from "../lib/supabaseStorage";

const router = Router();
router.use(authenticate, requireOrgAccess);

const employeeInclude = {
  shiftPolicy: true,
  department: true,
  jobRole: true,
} as const;

function buildInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function buildAvatarObjectPath(
  orgId: string,
  employeeName: string,
  employeeId: string,
  fileName: string,
): string {
  return buildStoragePath([
    orgId,
    `${toCamelCaseSegment(employeeName)}-${employeeId.slice(0, 8)}`,
    "avatar",
    employeeId,
    `${Date.now()}-${sanitizeObjectName(fileName)}`,
  ]);
}

function getExistingAvatarPath(employee: {
  avatarPath: string | null;
  avatarUrl: string | null;
}): string | null {
  return (
    employee.avatarPath ??
    parseStoragePathFromPublicUrl(getStorageBucket(), employee.avatarUrl)
  );
}

function resolveAvatarType(fileName: string, mimeType?: string): string {
  const extension = path.extname(fileName).replace(".", "").trim();
  if (extension) {
    return extension.toUpperCase();
  }

  const subtype = mimeType?.split("/")[1]?.trim();
  return subtype ? subtype.toUpperCase() : "IMAGE";
}

// ─── List employees ───────────────────────────────────────────────────────────
router.get("/", requireRole("HR_ADMIN"), async (req, res) => {
  const { departmentId, status, search } = req.query as Record<string, string>;

  const employees = await prisma.employee.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(departmentId ? { departmentId } : {}),
      ...(status ? { status: status as any } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { department: { name: { contains: search, mode: "insensitive" } } },
              { jobRole: { name: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: employeeInclude,
    orderBy: { createdAt: "desc" },
  });

  res.json(employees);
});

// ─── Get single employee ──────────────────────────────────────────────────────
router.get("/:id", requireRole("HR_ADMIN", "EMPLOYEE"), async (req, res) => {
  const id =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];

  if (req.user.role === "EMPLOYEE" && req.user.employeeId !== id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const employee = await prisma.employee.findFirst({
    where: { id, orgId: req.user.orgId! },
    include: { leaveBalance: true, ...employeeInclude },
  });

  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  res.json(employee);
});

// ─── Create employee ──────────────────────────────────────────────────────────
router.post("/", requireRole("HR_ADMIN"), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    phone: z.string().optional(),
    departmentId: z.string().cuid().optional(),
    jobRoleId: z.string().cuid().optional(),
    location: z.string().optional(),
    salary: z.number().positive().optional(),
    joinDate: z.string().optional(),
    managerId: z.string().optional(),
    createLogin: z.boolean().optional().default(false),
    tempPassword: z.string().min(8).optional(),
    deviceUserId: z.string().min(1).optional(),
    shiftPolicyId: z.string().min(1).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { createLogin, tempPassword, ...empData } = parsed.data;

  let employee;
  try {
    employee = await prisma.employee.create({
      data: {
        ...empData,
        salary: empData.salary ?? 0,
        orgId: req.user.orgId!,
        avatar: buildInitials(empData.name),
        joinDate: empData.joinDate ? new Date(empData.joinDate) : new Date(),
      },
      include: employeeInclude,
    });
  } catch (e: any) {
    if (
      e.code === "P2002" &&
      Array.isArray(e.meta?.target) &&
      e.meta.target.includes("deviceUserId")
    ) {
      res.status(409).json({
        error: "That device UID is already paired to another employee.",
      });
      return;
    }
    throw e;
  }

  await prisma.leaveBalance.create({
    data: { orgId: req.user.orgId!, employeeId: employee.id },
  });

  if (createLogin && tempPassword) {
    const normalizedEmail = empData.email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingUser && existingUser.role !== "EMPLOYEE") {
      res.status(409).json({
        error: "A user with this email already exists under a different role",
      });
      return;
    }

    const passwordHash = await argon2.hash(tempPassword);
    await upsertSupabaseAuthUser({
      email: normalizedEmail,
      password: tempPassword,
      name: empData.name,
      role: "EMPLOYEE",
      orgId: req.user.orgId!,
    });

    if (existingUser) {
      await prisma.user.update({
        where: { email: normalizedEmail },
        data: {
          name: empData.name,
          passwordHash,
          role: "EMPLOYEE",
          orgId: req.user.orgId!,
          employeeId: employee.id,
          mustResetPassword: true,
          isActive: true,
        },
      });
    } else {
      await prisma.user.create({
        data: {
          name: empData.name,
          email: normalizedEmail,
          passwordHash,
          role: "EMPLOYEE",
          orgId: req.user.orgId!,
          employeeId: employee.id,
          mustResetPassword: true,
        },
      });
    }

    const frontendUrl =
      process.env.FRONTEND_URL?.trim().replace(/\/$/, "") ||
      "http://localhost:5173";
    const loginUrl = `${frontendUrl}/login`;

    const mailResult = await sendTemplate(
      "employee-credentials",
      {
        employeeName: empData.name,
        email: normalizedEmail,
        tempPassword,
        loginUrl,
      },
      { email: normalizedEmail, name: empData.name },
    );

    if (!mailResult.success) {
      console.warn(
        `[employees] employee created but credentials email failed for ${normalizedEmail}: ${mailResult.error ?? "unknown error"}`,
      );
    }
  }

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Employee onboarded",
    entity: employee.name,
    entityId: employee.id,
    details: employee.department
      ? `Added to ${employee.department.name} department`
      : undefined,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.status(201).json(employee);
});

// ─── Upload or replace employee avatar ───────────────────────────────────────
router.post(
  "/:id/avatar",
  requireRole("HR_ADMIN", "EMPLOYEE"),
  uploadSingleFile({ fieldName: "file" }),
  async (req, res) => {
    const employeeId =
      typeof req.params.id === "string" ? req.params.id : req.params.id[0];

    if (req.user.role === "EMPLOYEE" && req.user.employeeId !== employeeId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: "A file is required" });
      return;
    }

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, orgId: req.user.orgId! },
    });

    if (!employee) {
      res.status(404).json({ error: "Employee not found" });
      return;
    }

    const avatarBucket = getStorageBucket();
    const uploaded = await replaceStorageObject({
      bucket: avatarBucket,
      previousPath: getExistingAvatarPath(employee),
      nextPath: buildAvatarObjectPath(
        req.user.orgId!,
        employee.name,
        employee.id,
        req.file.originalname,
      ),
      body: req.file.buffer,
      contentType: req.file.mimetype,
    });

    let updated;
    try {
      updated = await prisma.employee.update({
        where: { id: employee.id },
        data: {
          avatar: employee.avatar ?? buildInitials(employee.name),
          avatarUrl: uploaded.publicUrl,
          avatarPath: uploaded.path,
        },
        include: employeeInclude,
      });
    } catch (error) {
      await deleteStorageObject(avatarBucket, uploaded.path).catch(
        () => undefined,
      );
      throw error;
    }

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Employee avatar updated",
      entity: employee.name,
      entityId: employee.id,
      details: `Type: ${resolveAvatarType(req.file.originalname, req.file.mimetype)} | Path: ${uploaded.path}`,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });

    res.json(updated);
  },
);

// ─── Employee history (HR_ADMIN + SUPER_ADMIN) ────────────────────────────────
router.get(
  "/:id/history",
  requireRole("HR_ADMIN", "SUPER_ADMIN"),
  async (req, res) => {
    try {
      const employeeId =
        typeof req.params.id === "string" ? req.params.id : req.params.id[0];

      const employee = await prisma.employee.findFirst({
        where: { id: employeeId, orgId: req.user.orgId! },
        include: { department: true, jobRole: true },
      });

      if (!employee) {
        res.status(404).json({ error: "Employee not found" });
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = prisma as any;

      const [attendance, leave, payroll, leaveBalance, policyBalancesRaw] = await Promise.all([
        prisma.attendanceRecord.findMany({
          where: { orgId: req.user.orgId!, employeeId },
          orderBy: { date: "desc" },
        }),
        db.leaveRequest.findMany({
          where: { orgId: req.user.orgId!, employeeId },
          orderBy: { createdAt: "desc" },
        }),
        prisma.payrollRecord.findMany({
          where: { orgId: req.user.orgId!, employeeId },
          orderBy: { createdAt: "desc" },
        }),
        prisma.leaveBalance.findUnique({ where: { employeeId } }),
        db.employeeLeaveBalance.findMany({
          where: { employeeId, orgId: req.user.orgId! },
          include: { policy: { select: { id: true, name: true } } },
          orderBy: { policy: { sortOrder: "asc" } },
        }),
      ]);

      const policyLeaveBalances = (policyBalancesRaw as Array<{
        policyId: string;
        policy: { id: string; name: string };
        used: number;
        total: number;
      }>).map((b) => ({
        policyId: b.policyId,
        name: b.policy.name,
        used: b.used,
        total: b.total,
        remaining: b.total - b.used,
      }));

      res.json({
        employee: {
          id: employee.id,
          name: employee.name,
          email: employee.email,
          department: employee.department?.name ?? null,
          role: employee.jobRole?.name ?? null,
          status: employee.status,
          joinDate: employee.joinDate,
          avatarUrl: employee.avatarUrl ?? null,
        },
        attendance,
        leave,
        payroll,
        leaveBalance,
        policyLeaveBalances,
      });
    } catch (err) {
      console.error("[Employee history]", err);
      res.status(500).json({ error: "Failed to fetch employee history" });
    }
  },
);

// ─── Update employee ──────────────────────────────────────────────────────────
router.patch("/:id", requireRole("HR_ADMIN"), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).optional(),
    phone: z.string().optional(),
    departmentId: z.string().cuid().nullable().optional(),
    jobRoleId: z.string().cuid().nullable().optional(),
    location: z.string().optional(),
    salary: z.number().positive().optional(),
    status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE"]).optional(),
    managerId: z.string().optional(),
    deviceUserId: z.string().min(1).nullable().optional(),
    shiftPolicyId: z.string().min(1).nullable().optional(),
    password: z.string().min(8).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const employeeId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const existing = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: req.user.orgId! },
  });

  if (!existing) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  const { password, ...employeeFields } = parsed.data;

  let updated;
  try {
    updated = await prisma.employee.update({
      where: { id: employeeId },
      data: employeeFields,
      include: employeeInclude,
    });
  } catch (e: any) {
    if (
      e.code === "P2002" &&
      Array.isArray(e.meta?.target) &&
      e.meta.target.includes("deviceUserId")
    ) {
      res.status(409).json({
        error: "That device UID is already paired to another employee.",
      });
      return;
    }
    throw e;
  }

  if (password) {
    const normalizedEmail = existing.email.toLowerCase().trim();
    const passwordHash = await argon2.hash(password);
    await upsertSupabaseAuthUser({
      email: normalizedEmail,
      password,
      name: updated.name,
      role: "EMPLOYEE",
      orgId: req.user.orgId!,
    });

    const userRow = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (userRow) {
      await prisma.user.update({
        where: { email: normalizedEmail },
        data: { passwordHash, mustResetPassword: true, isActive: true },
      });
    } else {
      await prisma.user.create({
        data: {
          name: updated.name,
          email: normalizedEmail,
          passwordHash,
          role: "EMPLOYEE",
          orgId: req.user.orgId!,
          employeeId: updated.id,
          mustResetPassword: true,
        },
      });
    }
  }

  const changes: string[] = [];
  if (parsed.data.salary && parsed.data.salary !== existing.salary) {
    changes.push(`Salary: $${existing.salary} → $${parsed.data.salary}`);
  }
  if (
    parsed.data.jobRoleId !== undefined &&
    parsed.data.jobRoleId !== existing.jobRoleId
  ) {
    changes.push(
      `Job Role: ${existing.jobRoleId ?? "∅"} → ${parsed.data.jobRoleId ?? "∅"}`,
    );
  }
  if (
    parsed.data.departmentId !== undefined &&
    parsed.data.departmentId !== existing.departmentId
  ) {
    changes.push(
      `Department: ${existing.departmentId ?? "∅"} → ${parsed.data.departmentId ?? "∅"}`,
    );
  }
  if (
    parsed.data.deviceUserId !== undefined &&
    parsed.data.deviceUserId !== existing.deviceUserId
  ) {
    changes.push(
      `Device UID: ${existing.deviceUserId ?? "∅"} → ${parsed.data.deviceUserId ?? "∅"}`,
    );
  }

  if (changes.length > 0) {
    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Employee updated",
      entity: existing.name,
      entityId: existing.id,
      details: changes.join(" | "),
      performedBy: req.user.email,
      ipAddress: req.ip,
    });
  }

  res.json(updated);
});

// ─── Delete employee ──────────────────────────────────────────────────────────
router.delete("/:id", requireRole("HR_ADMIN"), async (req, res) => {
  const employeeId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, orgId: req.user.orgId! },
  });

  if (!employee) {
    res.status(404).json({ error: "Employee not found" });
    return;
  }

  await prisma.user.updateMany({
    where: { employeeId },
    data: { isActive: false },
  });

  await prisma.employee.update({
    where: { id: employeeId },
    data: { status: "INACTIVE" },
  });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Employee deactivated",
    entity: employee.name,
    entityId: employee.id,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json({ message: "Employee deactivated" });
});

export default router;
