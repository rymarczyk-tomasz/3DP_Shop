import { Prisma, type DiscountCode } from "@/generated/prisma/client";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import {
  auditDates,
  checkScope,
  checkVersion,
  nextVersion,
  refusePromotion,
} from "@/lib/admin/promotion-changes";
import { db } from "@/lib/db";
import { noDates, toDateRange, type DateRange } from "@/lib/pricing/day-range";
import type { DiscountCodeFormData } from "@/lib/validation/promotion-forms";

type Tx = Prisma.TransactionClient;

const columnsOf = (data: DiscountCodeFormData, saved: DateRange) => ({
  code: data.code,
  type: data.type,
  value: data.value,
  minCartGross: data.minCartGross,
  maxUses: data.maxUses,
  maxUsesPerCustomer: data.maxUsesPerCustomer,
  firstOrderOnly: data.firstOrderOnly,
  ...toDateRange(data.days, saved),
  scope: data.scope ?? Prisma.DbNull,
  active: data.active,
});

const auditView = (code: DiscountCode): Prisma.InputJsonObject => ({
  code: code.code,
  type: code.type,
  value: code.value,
  minCartGross: code.minCartGross,
  maxUses: code.maxUses,
  maxUsesPerCustomer: code.maxUsesPerCustomer,
  firstOrderOnly: code.firstOrderOnly,
  ...auditDates(code),
  scope: code.scope as Prisma.InputJsonValue,
  active: code.active,
});

// One save at a time chooses a name, so nothing slips in between the check and the save. Taken
// before any row lock.
async function lockCodeNames(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('discount-codes', 0))`;
}

async function checkName(tx: Tx, code: string, ownId?: string): Promise<void> {
  const holder = await tx.discountCode.findFirst({
    where: { code: { equals: code, mode: "insensitive" }, NOT: { id: ownId } },
    select: { id: true },
  });
  if (holder) refusePromotion("code_taken");
}

// Locks the row the way an order that uses the code does (createOrder), so an order is always
// wholly before a change or wholly after it.
async function lockCode(tx: Tx, id: string): Promise<DiscountCode> {
  await tx.$queryRaw`SELECT 1 FROM "DiscountCode" WHERE "id" = ${id} FOR UPDATE`;
  return (await tx.discountCode.findUnique({ where: { id } })) ?? refusePromotion("not_found");
}

// Also by an order that was cancelled later: a late payment can bring it back.
const wasUsed = async (tx: Tx, discountCodeId: string) =>
  (await tx.discountRedemption.count({ where: { discountCodeId } })) > 0;

export function createDiscountCode(
  data: DiscountCodeFormData,
  actor: AuditActor,
): Promise<{ changed: true; id: string }> {
  return db.$transaction(async (tx) => {
    await lockCodeNames(tx);
    await checkName(tx, data.code);
    await checkScope(tx, data.scope);
    const created = await tx.discountCode.create({ data: columnsOf(data, noDates) });
    await recordAudit(tx, actor, {
      action: "discount_code.create",
      entityType: "DiscountCode",
      entityId: created.id,
      after: auditView(created),
    });
    return { changed: true, id: created.id };
  });
}

export function updateDiscountCode(
  id: string,
  version: string,
  data: DiscountCodeFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  return db.$transaction(async (tx) => {
    await lockCodeNames(tx);
    const code = await lockCode(tx, id);
    checkVersion(code, version, "promotion_changed");
    // Orders and reports name the code, so what it stood for may not change under them.
    const isRedefined =
      data.code !== code.code || data.type !== code.type || data.value !== code.value;
    if (isRedefined && (await wasUsed(tx, id))) refusePromotion("code_used");
    await checkName(tx, data.code, id);
    await checkScope(tx, data.scope);

    const updated = await tx.discountCode.update({
      where: { id },
      data: { ...columnsOf(data, code), savedAt: nextVersion(code) },
    });
    await recordAudit(tx, actor, {
      action: "discount_code.update",
      entityType: "DiscountCode",
      entityId: id,
      before: auditView(code),
      after: auditView(updated),
    });
    return { changed: true, version: updated.savedAt.toISOString() };
  });
}

// Says what the code should become, not "flip it", so a second click changes nothing.
export function setDiscountCodeActive(
  id: string,
  version: string,
  active: boolean,
  actor: AuditActor,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    const code = await lockCode(tx, id);
    if (code.active === active) return { changed: false };
    checkVersion(code, version, "list_outdated");
    await tx.discountCode.update({
      where: { id },
      data: { active, savedAt: nextVersion(code) },
    });
    await recordAudit(tx, actor, {
      action: "discount_code.switch",
      entityType: "DiscountCode",
      entityId: id,
      before: { active: code.active },
      after: { active },
    });
    return { changed: true };
  });
}

export function deleteDiscountCode(
  id: string,
  version: string,
  actor: AuditActor,
): Promise<{ changed: true }> {
  return db.$transaction(async (tx) => {
    const code = await lockCode(tx, id);
    if (await wasUsed(tx, id)) refusePromotion("promotion_used");
    checkVersion(code, version, "list_outdated");
    await tx.discountCode.delete({ where: { id } });
    await recordAudit(tx, actor, {
      action: "discount_code.delete",
      entityType: "DiscountCode",
      entityId: id,
      before: auditView(code),
    });
    return { changed: true };
  });
}
