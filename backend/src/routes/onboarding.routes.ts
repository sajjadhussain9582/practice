import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import type { z } from 'zod';
import { createAuditLog } from '../lib/audit';
import {
  buildStoragePath,
  getDocumentsBucket,
  sanitizeObjectName,
  uploadStorageObject,
} from '../lib/supabaseStorage';
import { authenticate } from '../middleware/authenticate';
import { requireOrgAccess } from '../middleware/roleGuard';
import { uploadSingleFile } from '../middleware/upload';
import {
  uploadOnboardingDocSchema,
  submitOnboardingSchema,
} from '../validators/onboarding.validators';
import * as onboardingService from '../services/onboarding.service';

const router = Router();

function validate<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse({ body: req.body });
    if (!result.success) {
      res.status(400).json({ error: result.error.flatten() });
      return;
    }
    next();
  };
}

function resolveDocType(fileName: string, mimeType?: string): string {
  const ext = path.extname(fileName).replace('.', '').trim();
  if (ext) return ext.toUpperCase();
  const subtype = mimeType?.split('/')[1]?.trim();
  return subtype ? subtype.toUpperCase() : 'FILE';
}

// ─── POST /api/onboarding/documents ───────────────────────────────────────────
router.post(
  '/documents',
  uploadSingleFile({ fieldName: 'file' }),
  authenticate,
  requireOrgAccess,
  validate(uploadOnboardingDocSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'File is required' });
        return;
      }
      if (!req.user.employeeId) {
        res.status(403).json({ error: 'Only employees can upload onboarding documents' });
        return;
      }

      const { tempSessionId, name, size } = req.body as {
        tempSessionId: string;
        name: string;
        size?: string;
      };

      const docId = randomUUID();
      const timestamp = Date.now();
      const safeFileName = sanitizeObjectName(req.file.originalname);
      const filePath = buildStoragePath([
        req.user.orgId!,
        'onboarding',
        tempSessionId,
        docId,
        `${timestamp}-${safeFileName}`,
      ]);
      const fileType = resolveDocType(req.file.originalname, req.file.mimetype);
      const bucket = getDocumentsBucket();

      const uploaded = await uploadStorageObject({
        bucket,
        path: filePath,
        body: req.file.buffer,
        contentType: req.file.mimetype,
      });

      const doc = await onboardingService.uploadOnboardingDoc(
        req.user.orgId!,
        req.user.employeeId,
        tempSessionId,
        {
          name,
          filePath: uploaded.path,
          fileUrl: uploaded.publicUrl,
          type: fileType,
          size,
        },
      );

      await createAuditLog({
        orgId: req.user.orgId!,
        action: 'Onboarding document uploaded',
        entity: name,
        entityId: doc.id,
        details: `Type: ${fileType} | Session: ${tempSessionId}`,
        performedBy: req.user.email,
        ipAddress: req.ip,
      });

      res.status(201).json({ success: true, data: doc });
    } catch (err) {
      console.error('[onboarding] uploadDoc error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── DELETE /api/onboarding/documents/:id ─────────────────────────────────────
router.delete(
  '/documents/:id',
  authenticate,
  requireOrgAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.user.employeeId) {
        res.status(403).json({ error: 'Only employees can delete onboarding documents' });
        return;
      }

      const docId = String(req.params['id']);

      await onboardingService.deleteOnboardingDoc(docId, req.user.employeeId);

      await createAuditLog({
        orgId: req.user.orgId!,
        action: 'Onboarding document deleted',
        entity: docId,
        entityId: docId,
        performedBy: req.user.email,
        ipAddress: req.ip,
      });

      res.json({ success: true });
    } catch (err) {
      const typed = err as Error & { status?: number };
      if (typed.status === 404) {
        res.status(404).json({ error: typed.message });
        return;
      }
      if (typed.status === 403) {
        res.status(403).json({ error: typed.message });
        return;
      }
      console.error('[onboarding] deleteDoc error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── POST /api/onboarding/submit ──────────────────────────────────────────────
router.post(
  '/submit',
  authenticate,
  requireOrgAccess,
  validate(submitOnboardingSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.user.employeeId) {
        res.status(403).json({ error: 'Only employees can submit onboarding' });
        return;
      }

      const {
        tempSessionId,
        phone,
        location,
        education,
        employment,
        cnic,
        dob,
        age,
        gender,
        bloodGroup,
        maritalStatus,
        religion,
        nationality,
        fatherHusbandName,
        parentOccupation,
        emergencyContactName,
        emergencyContactRelation,
        emergencyContactNumber,
        permanentAddress,
        canContactEmployer,
        hasRelativeAtCompany,
        relativeDetails,
        hasMedicalCondition,
        medicalCondition,
        hasCriminalRecord,
        criminalDetails,
      } = req.body as {
        tempSessionId: string;
        phone?: string;
        location?: string;
        cnic?: string;
        dob?: string;
        age?: number;
        gender?: string;
        bloodGroup?: string;
        maritalStatus?: string;
        religion?: string;
        nationality?: string;
        fatherHusbandName?: string;
        parentOccupation?: string;
        emergencyContactName?: string;
        emergencyContactRelation?: string;
        emergencyContactNumber?: string;
        permanentAddress?: string;
        canContactEmployer?: string;
        hasRelativeAtCompany?: string;
        relativeDetails?: string;
        hasMedicalCondition?: string;
        medicalCondition?: string;
        hasCriminalRecord?: string;
        criminalDetails?: string;
        education: Array<{
          degree: string;
          institution: string;
          specialization?: string;
          gpa?: number;
          from: string;
          to: string;
        }>;
        employment: Array<{
          organization: string;
          position: string;
          from: string;
          to: string;
          duration?: string;
        }>;
      };

      await onboardingService.submitOnboarding(
        req.user.employeeId,
        req.user.orgId!,
        tempSessionId,
        education,
        employment,
        phone,
        location,
        cnic,
        dob,
        age,
        gender,
        bloodGroup,
        maritalStatus,
        religion,
        nationality,
        fatherHusbandName,
        parentOccupation,
        emergencyContactName,
        emergencyContactRelation,
        emergencyContactNumber,
        permanentAddress,
        canContactEmployer,
        hasRelativeAtCompany,
        relativeDetails,
        hasMedicalCondition,
        medicalCondition,
        hasCriminalRecord,
        criminalDetails,
      );

      await createAuditLog({
        orgId: req.user.orgId!,
        action: 'Onboarding form submitted',
        entity: req.user.email,
        entityId: req.user.employeeId,
        details: `Education records: ${education.length} | Employment records: ${employment.length}`,
        performedBy: req.user.email,
        ipAddress: req.ip,
      });

      res.json({ success: true });
    } catch (err) {
      console.error('[onboarding] submit error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// ─── POST /api/onboarding/repair-avatar ──────────────────────────────────────
// Silently re-runs profile-photo detection and patches avatarUrl if wrong.
router.post(
  '/repair-avatar',
  authenticate,
  requireOrgAccess,
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.user.employeeId) {
        res.status(403).json({ error: 'Only employees can repair their avatar' });
        return;
      }

      const avatarUrl = await onboardingService.repairEmployeeAvatar(
        req.user.employeeId,
        req.user.orgId!,
      );

      res.json({ success: true, avatarUrl });
    } catch (err) {
      console.error('[onboarding] repairAvatar error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
