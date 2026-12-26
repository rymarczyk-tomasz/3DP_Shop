import type { Prisma } from "@/generated/prisma/client";
import type { AdminContext } from "@/lib/types/admin";

// docs/SECURITY.md, section 3: who, what, when, from which address, before and after. The log is
// append-only: nothing in the application updates or deletes a row, except the retention job
// after 12 months.
export type AuditEntry = {
  action: string;
  entityType: string;
  entityId: string;
  // Statuses, amounts and flags only. Never names, addresses or message bodies.
  before?: Prisma.InputJsonObject;
  after?: Prisma.InputJsonObject;
};

// Takes the transaction of the change itself, so an action and its audit row land together.
export async function recordAudit(
  client: Pick<Prisma.TransactionClient, "auditLog">,
  { actorId, ip }: Pick<AdminContext, "actorId" | "ip">,
  entry: AuditEntry,
): Promise<void> {
  await client.auditLog.create({ data: { actorId, ip, ...entry } });
}
