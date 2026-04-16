import prisma from './prisma';

interface AuditParams {
  orgId: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  performedBy: string;
  ipAddress?: string;
}

export async function createAuditLog(params: AuditParams) {
  await prisma.auditLog.create({ data: params });
}
