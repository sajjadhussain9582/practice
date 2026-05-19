import prisma from "../lib/prisma";
import { yearToDate } from "../lib/dateUtils";
import {
  deleteStorageObject,
  getDocumentsBucket,
} from "../lib/supabaseStorage";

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

export async function deleteOnboardingDoc(
  docId: string,
  requesterId: string,
): Promise<void> {
  const doc = await prisma.onboardingDocument.findUnique({
    where: { id: docId },
  });
  if (!doc) {
    const err = new Error("Document not found") as Error & { status: number };
    err.status = 404;
    throw err;
  }
  if (doc.uploadedBy !== requesterId) {
    const err = new Error(
      "You are not allowed to delete this document",
    ) as Error & { status: number };
    err.status = 403;
    throw err;
  }

  if (doc.filePath) {
    await deleteStorageObject(getDocumentsBucket(), doc.filePath);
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

const IMAGE_TYPES = ["JPG", "JPEG", "PNG", "GIF", "WEBP"];

export async function submitOnboarding(
  employeeId: string,
  orgId: string,
  tempSessionId: string,
  education: EducationInput[],
  employment: EmploymentInput[],
  phone?: string,
  location?: string,
  cnic?: string,
  dob?: string,
  age?: number,
  gender?: string,
  bloodGroup?: string,
  maritalStatus?: string,
  religion?: string,
  nationality?: string,
  fatherHusbandName?: string,
  parentOccupation?: string,
  emergencyContactName?: string,
  emergencyContactRelation?: string,
  emergencyContactNumber?: string,
  permanentAddress?: string,
  canContactEmployer?: string,
  hasRelativeAtCompany?: string,
  relativeDetails?: string,
  hasMedicalCondition?: string,
  medicalCondition?: string,
  hasCriminalRecord?: string,
  criminalDetails?: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.educationHistory.createMany({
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
    });

    await tx.employmentHistory.createMany({
      data: employment.map((e) => ({
        orgId,
        employeeId,
        organization: e.organization,
        position: e.position,
        from: yearToDate(e.from),
        to: yearToDate(e.to),
        duration: e.duration,
      })),
    });

    // Link all temp-session docs to this employee
    await tx.onboardingDocument.updateMany({
      where: { tempSessionId, employeeId: null },
      data: { employeeId, tempSessionId: null },
    });

    // Prefer explicitly named profile photo; only fall back to any image if none found
    let profilePhoto = await tx.onboardingDocument.findFirst({
      where: {
        employeeId,
        name: { contains: "Profile Photo", mode: "insensitive" },
      },
      select: { fileUrl: true, filePath: true },
      orderBy: { createdAt: "asc" },
    });

    if (!profilePhoto) {
      profilePhoto = await tx.onboardingDocument.findFirst({
        where: {
          employeeId,
          type: { in: IMAGE_TYPES },
        },
        select: { fileUrl: true, filePath: true },
        orderBy: { createdAt: "asc" },
      });
    }

    await tx.employee.update({
      where: { id: employeeId },
      data: {
        onboardingCompleted: true,
        ...(phone ? { phone } : {}),
        ...(location ? { location } : {}),
        ...(cnic ? { cnic } : {}),
        ...(dob ? { dob: new Date(dob) } : {}),
        ...(age != null ? { age } : {}),
        ...(gender ? { gender } : {}),
        ...(bloodGroup ? { bloodGroup } : {}),
        ...(maritalStatus ? { maritalStatus } : {}),
        ...(religion ? { religion } : {}),
        ...(nationality ? { nationality } : {}),
        ...(fatherHusbandName ? { fatherHusbandName } : {}),
        ...(parentOccupation ? { parentOccupation } : {}),
        ...(emergencyContactName ? { emergencyContactName } : {}),
        ...(emergencyContactRelation ? { emergencyContactRelation } : {}),
        ...(emergencyContactNumber ? { emergencyContactNumber } : {}),
        ...(permanentAddress ? { permanentAddress } : {}),
        ...(canContactEmployer ? { canContactEmployer } : {}),
        ...(hasRelativeAtCompany ? { hasRelativeAtCompany } : {}),
        ...(relativeDetails ? { relativeDetails } : {}),
        ...(hasMedicalCondition ? { hasMedicalCondition } : {}),
        ...(medicalCondition ? { medicalCondition } : {}),
        ...(hasCriminalRecord ? { hasCriminalRecord } : {}),
        ...(criminalDetails ? { criminalDetails } : {}),
        ...(profilePhoto?.fileUrl
          ? {
              avatarUrl: profilePhoto.fileUrl,
              avatarPath: profilePhoto.filePath ?? undefined,
            }
          : {}),
      },
    });
  });
}

export async function repairEmployeeAvatar(
  employeeId: string,
  orgId: string,
): Promise<string | null> {
  // Find the correct profile photo — name match first, then any image
  let profileDoc = await prisma.onboardingDocument.findFirst({
    where: {
      employeeId,
      orgId,
      name: { contains: "Profile Photo", mode: "insensitive" },
    },
    select: { fileUrl: true, filePath: true },
    orderBy: { createdAt: "asc" },
  });

  if (!profileDoc) {
    profileDoc = await prisma.onboardingDocument.findFirst({
      where: { employeeId, orgId, type: { in: IMAGE_TYPES } },
      select: { fileUrl: true, filePath: true },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!profileDoc?.fileUrl) return null;

  // Only update if the stored avatarUrl doesn't already match
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { avatarUrl: true },
  });

  if (employee?.avatarUrl === profileDoc.fileUrl) return profileDoc.fileUrl;

  await prisma.employee.update({
    where: { id: employeeId },
    data: {
      avatarUrl: profileDoc.fileUrl,
      avatarPath: profileDoc.filePath ?? undefined,
    },
  });

  return profileDoc.fileUrl;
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

  const bucket = getDocumentsBucket();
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
