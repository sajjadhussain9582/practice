import prisma from '../lib/prisma';
import { yearToDate } from '../lib/dateUtils';
import { deleteStorageObject, getStorageBucket } from '../lib/supabaseStorage';

type FileData = {
  name: string;
  filePath: string;
  fileUrl: string;
  type: string;
  size?: string;
};

export async function uploadOnboardingDoc(
  orgId: string,
  uploadedBy: string,
  tempSessionId: string,
  fileData: FileData,
) {
  return prisma.onboardingDocument.create({
    data: {
      orgId,
      uploadedBy,
      tempSessionId,
      name: fileData.name,
      filePath: fileData.filePath,
      fileUrl: fileData.fileUrl,
      type: fileData.type,
      size: fileData.size,
    },
    select: { id: true, name: true, fileUrl: true, type: true, size: true },
  });
}

export async function deleteOnboardingDoc(docId: string, requesterId: string): Promise<void> {
  const doc = await prisma.onboardingDocument.findUnique({ where: { id: docId } });
  if (!doc) {
    const err = new Error('Document not found') as Error & { status: number };
    err.status = 404;
    throw err;
  }
  if (doc.uploadedBy !== requesterId) {
    const err = new Error('You are not allowed to delete this document') as Error & { status: number };
    err.status = 403;
    throw err;
  }

  if (doc.filePath) {
    await deleteStorageObject(getStorageBucket(), doc.filePath);
  }

  await prisma.onboardingDocument.delete({ where: { id: docId } });
}

type EducationInput = {
  degree: string;
  institution: string;
  specialization?: string;
  gpa?: number;
  from: string;
  to: string;
};

type EmploymentInput = {
  organization: string;
  position: string;
  from: string;
  to: string;
  duration?: string;
};

export async function submitOnboarding(
  employeeId: string,
  orgId: string,
  tempSessionId: string,
  education: EducationInput[],
  employment: EmploymentInput[],
): Promise<void> {
  await prisma.$transaction([
    prisma.educationHistory.createMany({
      data: education.map((e) => ({
        orgId,
        employeeId,
        degree: e.degree,
        institution: e.institution,
        specialization: e.specialization,
        gpa: e.gpa,
        from: yearToDate(e.from),
        to: yearToDate(e.to),
      })),
    }),
    prisma.employmentHistory.createMany({
      data: employment.map((e) => ({
        orgId,
        employeeId,
        organization: e.organization,
        position: e.position,
        from: yearToDate(e.from),
        to: yearToDate(e.to),
        duration: e.duration,
      })),
    }),
    prisma.onboardingDocument.updateMany({
      where: { tempSessionId, employeeId: null },
      data: { employeeId, tempSessionId: null },
    }),
    prisma.employee.update({
      where: { id: employeeId },
      data: { onboardingCompleted: true },
    }),
  ]);
}

export async function cleanupOrphanDocs(): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const orphans = await prisma.onboardingDocument.findMany({
    where: {
      tempSessionId: { not: null },
      employeeId: null,
      createdAt: { lt: cutoff },
    },
    select: { id: true, filePath: true },
  });

  if (orphans.length === 0) return 0;

  const bucket = getStorageBucket();
  await Promise.all(
    orphans
      .filter((d): d is typeof d & { filePath: string } => d.filePath !== null)
      .map((d) => deleteStorageObject(bucket, d.filePath)),
  );

  await prisma.onboardingDocument.deleteMany({
    where: { id: { in: orphans.map((d) => d.id) } },
  });

  return orphans.length;
}
