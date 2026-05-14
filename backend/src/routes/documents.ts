import { randomUUID } from "node:crypto";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { createAuditLog } from "../lib/audit";
import prisma from "../lib/prisma";
import {
  buildStoragePath,
  deleteStorageObject,
  getStorageBucket,
  parseStoragePathFromPublicUrl,
  replaceStorageObject,
  sanitizeObjectName,
  toCamelCaseSegment,
  uploadStorageObject,
} from "../lib/supabaseStorage";
import { authenticate } from "../middleware/authenticate";
import { uploadSingleFile } from "../middleware/upload";
import { requireOrgAccess, requireRole } from "../middleware/roleGuard";

const router = Router();
router.use(authenticate, requireOrgAccess);

const documentCategorySchema = z.enum([
  "CONTRACTS",
  "TAX_FORMS",
  "IDENTITY",
  "LEGAL",
  "REVIEWS",
  "POLICIES",
]);

const employeeAllowedUploadCategories = new Set<
  z.infer<typeof documentCategorySchema>
>(["IDENTITY", "TAX_FORMS", "LEGAL"]);

const optionalMultipartString = () =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().optional(),
  );

const nullableMultipartString = () =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? null : value,
    z.string().trim().nullable().optional(),
  );

const createDocumentSchema = z.object({
  name: z.string().trim().min(2),
  category: documentCategorySchema,
  employeeId: optionalMultipartString(),
});

const updateDocumentSchema = z.object({
  name: optionalMultipartString(),
  category: documentCategorySchema.optional(),
  employeeId: nullableMultipartString(),
});

function resolveDocumentType(fileName: string, mimeType?: string): string {
  const extension = path.extname(fileName).replace(".", "").trim();
  if (extension) {
    return extension.toUpperCase();
  }

  const subtype = mimeType?.split("/")[1]?.trim();
  return subtype ? subtype.toUpperCase() : "FILE";
}

function buildDocumentObjectPath(
  orgId: string,
  employee: { name: string; id: string } | null,
  documentId: string,
  fileName: string,
): string {
  const folder = employee
    ? `${toCamelCaseSegment(employee.name)}-${employee.id.slice(0, 8)}`
    : "sharedDocuments";
  return buildStoragePath([
    orgId,
    folder,
    "documents",
    documentId,
    `${Date.now()}-${sanitizeObjectName(fileName)}`,
  ]);
}

function getExistingDocumentPath(document: {
  filePath?: string | null;
  fileUrl: string | null;
}): string | null {
  return (
    document.filePath ??
    parseStoragePathFromPublicUrl(getStorageBucket(), document.fileUrl)
  );
}

function toDocumentResponse<T extends { fileUrl: string | null }>(document: T) {
  return {
    ...document,
    url: document.fileUrl,
  };
}

async function ensureEmployeeBelongsToOrg(orgId: string, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, orgId },
    select: { id: true, name: true },
  });

  return employee;
}

// ─── List documents (HR Admin sees all, Employee sees own + policies) ─────────
router.get("/", requireRole("HR_ADMIN", "EMPLOYEE"), async (req, res) => {
  const { category, employeeId } = req.query as Record<string, string>;

  const isEmployee = req.user.role === "EMPLOYEE";

  const hrDocs = await prisma.document.findMany({
    where: {
      orgId: req.user.orgId!,
      ...(isEmployee
        ? {
            OR: [
              { employeeId: req.user.employeeId! },
              { category: "POLICIES" },
              { category: "REVIEWS", employeeId: req.user.employeeId! },
            ],
          }
        : {}),
      ...(category ? { category: category as any } : {}),
      ...(employeeId && !isEmployee ? { employeeId } : {}),
    },
    include: {
      employee: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  // Include onboarding documents:
  //   HR viewing a specific employee → use the employeeId query param
  //   Employee viewing own docs     → use req.user.employeeId
  let onboardingDocs: Array<{
    id: string; orgId: string; employeeId: string | null;
    name: string; fileUrl: string | null; filePath: string | null;
    type: string; size: string | null; createdAt: Date;
    uploader: { email: string } | null;
  }> = [];

  const onboardingEmployeeId = isEmployee ? req.user.employeeId : (employeeId ?? null);

  if (onboardingEmployeeId && !category) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = prisma as any;
      onboardingDocs = await db.onboardingDocument.findMany({
        where: { orgId: req.user.orgId!, employeeId: onboardingEmployeeId },
        include: { uploader: { select: { email: true } } },
        orderBy: { createdAt: 'asc' },
      });
    } catch {
      // Table may not exist yet (migration pending) — return HR docs only
    }
  }

  const mapped = [
    ...hrDocs.map(toDocumentResponse),
    ...onboardingDocs.map((d) => ({
      id: d.id,
      orgId: d.orgId,
      employeeId: d.employeeId,
      name: d.name,
      category: "IDENTITY" as const,
      url: d.fileUrl,
      fileUrl: d.fileUrl,
      filePath: d.filePath,
      size: d.size,
      type: d.type,
      uploadedBy: d.uploader?.email ?? null,
      createdAt: d.createdAt.toISOString(),
    })),
  ];

  res.json(mapped);
});

// ─── Upload document (HR Admin / Employee self-upload) ───────────────────────
router.post(
  "/",
  requireRole("HR_ADMIN", "EMPLOYEE"),
  uploadSingleFile({ fieldName: "file" }),
  async (req, res) => {
    const parsed = createDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: "A file is required" });
      return;
    }

    let assignedEmployee: Awaited<
      ReturnType<typeof ensureEmployeeBelongsToOrg>
    > | null = null;
    const effectiveEmployeeId =
      req.user.role === "EMPLOYEE"
        ? req.user.employeeId
        : parsed.data.employeeId;

    if (req.user.role === "EMPLOYEE") {
      if (!effectiveEmployeeId) {
        res
          .status(403)
          .json({ error: "Employee account is not linked to a profile" });
        return;
      }

      if (!employeeAllowedUploadCategories.has(parsed.data.category)) {
        res.status(403).json({
          error:
            "Employees can only upload Identity, Tax Forms, or Legal documents.",
        });
        return;
      }
    }

    if (effectiveEmployeeId) {
      assignedEmployee = await ensureEmployeeBelongsToOrg(
        req.user.orgId!,
        effectiveEmployeeId,
      );
      if (!assignedEmployee) {
        res.status(404).json({ error: "Employee not found" });
        return;
      }
    }

    const documentId = randomUUID();
    const bucket = getStorageBucket();
    const objectPath = buildDocumentObjectPath(
      req.user.orgId!,
      assignedEmployee ?? null,
      documentId,
      req.file.originalname,
    );
    const uploaded = await uploadStorageObject({
      bucket,
      path: objectPath,
      body: req.file.buffer,
      contentType: req.file.mimetype,
    });

    let document;
    try {
      document = await prisma.document.create({
        data: {
          id: documentId,
          name: parsed.data.name,
          category: parsed.data.category,
          employeeId: effectiveEmployeeId,
          orgId: req.user.orgId!,
          uploadedBy: req.user.email,
          fileUrl: uploaded.publicUrl,
          filePath: uploaded.path,
          size: String(req.file.size),
          type: resolveDocumentType(req.file.originalname, req.file.mimetype),
        },
      });
    } catch (error) {
      await deleteStorageObject(bucket, uploaded.path).catch(() => undefined);
      throw error;
    }

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Document uploaded",
      entity: parsed.data.name,
      entityId: document.id,
      details: `Category: ${parsed.data.category} | Path: ${uploaded.path}`,
      performedBy: req.user.email,
      ipAddress: req.ip,
    });

    res.status(201).json(toDocumentResponse(document));
  },
);

// ─── Update document (HR Admin) ───────────────────────────────────────────────
router.patch(
  "/:id",
  requireRole("HR_ADMIN"),
  uploadSingleFile({ fieldName: "file" }),
  async (req, res) => {
    const documentId =
      typeof req.params.id === "string" ? req.params.id : req.params.id[0];
    const parsed = updateDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const document = await prisma.document.findFirst({
      where: { id: documentId, orgId: req.user.orgId! },
    });

    if (!document) {
      res.status(404).json({ error: "Document not found" });
      return;
    }

    const hasBodyUpdates = Object.keys(parsed.data).length > 0;
    if (!hasBodyUpdates && !req.file) {
      res.status(400).json({ error: "Nothing to update" });
      return;
    }

    let assignedEmployee: Awaited<
      ReturnType<typeof ensureEmployeeBelongsToOrg>
    > | null = null;

    if (typeof parsed.data.employeeId === "string") {
      assignedEmployee = await ensureEmployeeBelongsToOrg(
        req.user.orgId!,
        parsed.data.employeeId,
      );
      if (!assignedEmployee) {
        res.status(404).json({ error: "Employee not found" });
        return;
      }
    }

    if (!assignedEmployee && req.file && document.employeeId) {
      assignedEmployee = await ensureEmployeeBelongsToOrg(
        req.user.orgId!,
        document.employeeId,
      );
    }

    const bucket = getStorageBucket();
    let nextFileUrl = document.fileUrl;
    let nextFilePath =
      (document as typeof document & { filePath?: string | null }).filePath ??
      null;
    let nextSize = document.size;
    let nextType = document.type;
    let uploadedPathForRollback: string | null = null;

    if (req.file) {
      const uploaded = await replaceStorageObject({
        bucket,
        previousPath: getExistingDocumentPath(document),
        nextPath: buildDocumentObjectPath(
          req.user.orgId!,
          parsed.data.employeeId === null ? null : assignedEmployee,
          document.id,
          req.file.originalname,
        ),
        body: req.file.buffer,
        contentType: req.file.mimetype,
      });

      nextFileUrl = uploaded.publicUrl;
      nextFilePath = uploaded.path;
      nextSize = String(req.file.size);
      nextType = resolveDocumentType(req.file.originalname, req.file.mimetype);
      uploadedPathForRollback = uploaded.path;
    }

    let updated;
    try {
      updated = await prisma.document.update({
        where: { id: document.id },
        data: {
          name: parsed.data.name,
          category: parsed.data.category,
          employeeId: parsed.data.employeeId,
          uploadedBy: req.user.email,
          fileUrl: nextFileUrl,
          filePath: nextFilePath,
          size: nextSize,
          type: nextType,
        },
      });
    } catch (error) {
      if (uploadedPathForRollback) {
        await deleteStorageObject(bucket, uploadedPathForRollback).catch(
          () => undefined,
        );
      }
      throw error;
    }

    const changeSummary: string[] = [];
    if (parsed.data.name && parsed.data.name !== document.name) {
      changeSummary.push(`Name: ${document.name} -> ${parsed.data.name}`);
    }
    if (parsed.data.category && parsed.data.category !== document.category) {
      changeSummary.push(
        `Category: ${document.category} -> ${parsed.data.category}`,
      );
    }
    if (
      parsed.data.employeeId !== undefined &&
      parsed.data.employeeId !== document.employeeId
    ) {
      changeSummary.push(
        `Employee: ${document.employeeId ?? "unassigned"} -> ${parsed.data.employeeId ?? "unassigned"}`,
      );
    }
    if (req.file) {
      changeSummary.push("File replaced");
    }

    await createAuditLog({
      orgId: req.user.orgId!,
      action: "Document updated",
      entity: updated.name,
      entityId: updated.id,
      details: changeSummary.join(" | "),
      performedBy: req.user.email,
      ipAddress: req.ip,
    });

    res.json(toDocumentResponse(updated));
  },
);

// ─── Delete document ──────────────────────────────────────────────────────────
router.delete("/:id", requireRole("HR_ADMIN"), async (req, res) => {
  const documentId =
    typeof req.params.id === "string" ? req.params.id : req.params.id[0];
  const document = await prisma.document.findFirst({
    where: { id: documentId, orgId: req.user.orgId! },
  });

  if (!document) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const existingPath = getExistingDocumentPath(document);
  if (existingPath) {
    await deleteStorageObject(getStorageBucket(), existingPath);
  }

  await prisma.document.delete({ where: { id: documentId } });

  await createAuditLog({
    orgId: req.user.orgId!,
    action: "Document deleted",
    entity: document.name,
    entityId: document.id,
    details: existingPath ? `Path: ${existingPath}` : undefined,
    performedBy: req.user.email,
    ipAddress: req.ip,
  });

  res.json({ message: "Document deleted" });
});

export default router;
