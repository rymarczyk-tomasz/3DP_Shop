import type { AuditEntry } from "@/lib/admin/audit";
import type { CustomerRef } from "@/lib/types/admin-customers";

// How AuditLog names a customer. A guest is the number of one of their orders.
export function auditedCustomer(ref: CustomerRef): Pick<AuditEntry, "entityType" | "entityId"> {
  return ref.kind === "account"
    ? { entityType: "User", entityId: ref.id }
    : { entityType: "GuestCustomer", entityId: String(ref.orderNumber) };
}
