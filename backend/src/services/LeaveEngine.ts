import prisma from "../lib/prisma";
import { createAuditLog } from "../lib/audit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

export interface ConsumeLeaveParams {
  orgId: string;
  employeeId: string;
  policyId: string;
  days: number;
  performedBy: string;
}

export interface ConsumeLeaveResult {
  isUnpaid: boolean;
  unpaidDays: number;
  warnings: string[];
}

export interface ReverseLeaveParams {
  orgId: string;
  employeeId: string;
  policyId: string;
  days: number;
  isUnpaid: boolean;
  performedBy: string;
}

function isSeparateType(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes("maternity") || lower.includes("paternity");
}

async function findOrCreateBalance(
  tx: typeof db,
  orgId: string,
  employeeId: string,
  policyId: string,
  totalDays: number,
) {
  let balance = await tx.employeeLeaveBalance.findUnique({
    where: { employeeId_policyId: { employeeId, policyId } },
  });
  if (!balance) {
    balance = await tx.employeeLeaveBalance.create({
      data: { orgId, employeeId, policyId, total: totalDays, used: 0 },
    });
  }
  return balance as { id: string; used: number; total: number };
}

export async function consumeLeave(params: ConsumeLeaveParams): Promise<ConsumeLeaveResult> {
  const { orgId, employeeId, policyId, days, performedBy } = params;

  const policy = await db.orgLeavePolicy.findFirst({
    where: { id: policyId, orgId },
  });
  if (!policy) throw new Error("Leave policy not found.");

  const warnings: string[] = [];
  let isUnpaid = false;
  let unpaidDays = 0;

  if (isSeparateType(policy.name as string)) {
    // Separate type: only deduct from its own balance, no overflow
    await db.$transaction(async (tx: typeof db) => {
      const balance = await findOrCreateBalance(tx, orgId, employeeId, policyId, policy.totalDays as number);
      const remaining = Math.max(0, (balance.total as number) - (balance.used as number));

      if (remaining <= 0) {
        throw new Error(`No ${policy.name} balance remaining.`);
      }
      if (remaining < days) {
        throw new Error(`Only ${remaining} day(s) available in ${policy.name}.`);
      }

      await tx.employeeLeaveBalance.update({
        where: { employeeId_policyId: { employeeId, policyId } },
        data: { used: { increment: days } },
      });
    });

    await createAuditLog({
      orgId,
      action: "Leave balance consumed",
      entity: employeeId,
      details: `${days} day(s) from ${policy.name}`,
      performedBy,
    });

    return { isUnpaid: false, unpaidDays: 0, warnings: [] };
  }

  // Pooled waterfall consumption
  const allPolicies: Array<{ id: string; name: string; totalDays: number; isCasualFallback: boolean; sortOrder: number }> =
    await db.orgLeavePolicy.findMany({
      where: { orgId },
      orderBy: { sortOrder: "asc" },
    });

  const pooledPolicies = allPolicies.filter((p) => !isSeparateType(p.name));

  await db.$transaction(async (tx: typeof db) => {
    // Lazy-init all pooled balances
    const balances: Array<{ policyId: string; name: string; used: number; total: number; isCasualFallback: boolean }> = [];
    for (const p of pooledPolicies) {
      const b = await findOrCreateBalance(tx, orgId, employeeId, p.id, p.totalDays);
      balances.push({ policyId: p.id, name: p.name, used: b.used, total: b.total, isCasualFallback: p.isCasualFallback });
    }

    const totalPool = balances.reduce((sum, b) => sum + Math.max(0, b.total - b.used), 0);

    let remaining = days;

    if (days > totalPool) {
      // Exhaust all pooled balances and mark unpaid
      for (const b of balances) {
        const avail = Math.max(0, b.total - b.used);
        if (avail > 0) {
          await tx.employeeLeaveBalance.update({
            where: { employeeId_policyId: { employeeId, policyId: b.policyId } },
            data: { used: b.total },
          });
        }
      }
      unpaidDays = days - totalPool;
      isUnpaid = true;
      warnings.push(`No leave balance remaining. ${unpaidDays} day(s) will be unpaid.`);
      return;
    }

    // Waterfall: consume in sortOrder order, primary policy first
    // Re-order: requested policy comes first, then the rest in sortOrder
    const primary = balances.find((b) => b.policyId === policyId);
    const others = balances.filter((b) => b.policyId !== policyId);
    const ordered = primary ? [primary, ...others] : balances;

    for (const b of ordered) {
      if (remaining <= 0) break;
      const avail = Math.max(0, b.total - b.used);
      if (avail <= 0) continue;

      const deduct = Math.min(remaining, avail);
      await tx.employeeLeaveBalance.update({
        where: { employeeId_policyId: { employeeId, policyId: b.policyId } },
        data: { used: { increment: deduct } },
      });

      if (b.policyId !== policyId && deduct > 0) {
        warnings.push(`${primary?.name ?? "Primary"} exhausted. ${deduct} day(s) deducted from ${b.name}.`);
      }

      remaining -= deduct;
    }
  });

  await createAuditLog({
    orgId,
    action: "Leave balance consumed",
    entity: employeeId,
    details: `${days} day(s) from policy ${policy.name}${isUnpaid ? ` (${unpaidDays} unpaid)` : ""}`,
    performedBy,
  });

  return { isUnpaid, unpaidDays, warnings };
}

export async function reverseLeave(params: ReverseLeaveParams): Promise<void> {
  const { orgId, employeeId, policyId, days, isUnpaid, performedBy } = params;

  const policy = await db.orgLeavePolicy.findFirst({
    where: { id: policyId, orgId },
  });
  if (!policy) return;

  if (isSeparateType(policy.name as string)) {
    await db.$transaction(async (tx: typeof db) => {
      const balance = await tx.employeeLeaveBalance.findUnique({
        where: { employeeId_policyId: { employeeId, policyId } },
      });
      if (!balance) return;
      const restore = Math.min(days, balance.used as number);
      if (restore > 0) {
        await tx.employeeLeaveBalance.update({
          where: { employeeId_policyId: { employeeId, policyId } },
          data: { used: { decrement: restore } },
        });
      }
    });
  } else {
    // Pooled: restore in reverse sortOrder (symmetric to consumption)
    const allPolicies: Array<{ id: string; name: string; totalDays: number; sortOrder: number }> =
      await db.orgLeavePolicy.findMany({
        where: { orgId },
        orderBy: { sortOrder: "desc" },
      });

    const pooledPolicies = allPolicies.filter((p) => !isSeparateType(p.name));
    const consumedDays = isUnpaid ? days - 0 : days; // all of `days` came from pool if unpaid or not

    await db.$transaction(async (tx: typeof db) => {
      // Re-order: others in reverse sortOrder first, then primary (symmetric to forward consumption)
      const balances: Array<{ policyId: string; used: number; total: number }> = [];
      for (const p of pooledPolicies) {
        const b = await tx.employeeLeaveBalance.findUnique({
          where: { employeeId_policyId: { employeeId, policyId: p.id } },
        });
        if (b) balances.push({ policyId: p.id, used: b.used as number, total: b.total as number });
      }

      const primary = balances.find((b) => b.policyId === policyId);
      const others = balances.filter((b) => b.policyId !== policyId);
      // Reverse: restore others first (in reverse sortOrder, already sorted desc), then primary
      const ordered = [...others, ...(primary ? [primary] : [])];

      let toRestore = consumedDays;
      for (const b of ordered) {
        if (toRestore <= 0) break;
        const canRestore = Math.min(toRestore, b.used);
        if (canRestore > 0) {
          await tx.employeeLeaveBalance.update({
            where: { employeeId_policyId: { employeeId, policyId: b.policyId } },
            data: { used: { decrement: canRestore } },
          });
          toRestore -= canRestore;
        }
      }
    });
  }

  await createAuditLog({
    orgId,
    action: "Leave balance restored",
    entity: employeeId,
    details: `${days} day(s) reversed (rejection)`,
    performedBy,
  });
}
