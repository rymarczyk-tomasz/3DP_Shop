"use server";

import { DeletionRefusedError, eraseAccount, eraseGuest } from "@/lib/account/delete-account";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { auditedCustomer } from "@/lib/admin/audited-customer";
import { confirmAdmin, confirmationLimit } from "@/lib/admin/confirm-admin";
import { findCustomer, searchAdminCustomers } from "@/lib/admin/customers";
import { authEmails } from "@/lib/auth/emails";
import { db } from "@/lib/db";
import { removeInquiryPhotos } from "@/lib/inquiries/photos";
import type { AdminActionResult } from "@/lib/types/admin";
import {
  customerActionRefusals,
  type AdminCustomerSearchResult,
  type CustomerActionRefusal,
} from "@/lib/types/admin-customers";
import { customerSearchSchema, deleteCustomerSchema } from "@/lib/validation/admin-customers";

const searchLimit = { key: "customer-search", rule: { limit: 300, windowMs: 15 * 60 * 1000 } };

// A Server Action and not a query string, like the search of orders: the phrase is personal data.
export async function searchCustomers(
  input: unknown,
): Promise<AdminActionResult<AdminCustomerSearchResult>> {
  return runAdminAction(
    { name: "customer-search", schema: customerSearchSchema, limit: searchLimit },
    input,
    ({ phrase }) => searchAdminCustomers(phrase),
  );
}

// RODO: the panel deletes a customer at their request, under the same rules as the customer's own
// button. It cannot be undone, so the admin proves again who they are.
export async function deleteCustomer(
  input: unknown,
): Promise<AdminActionResult<{ notified: boolean }, CustomerActionRefusal>> {
  return runAdminAction(
    {
      name: "customer-delete",
      schema: deleteCustomerSchema,
      refusals: customerActionRefusals,
      limit: confirmationLimit,
    },
    input,
    async ({ customer: ref, confirmation }, context) => {
      await confirmAdmin(context.actorId, confirmation);
      const { email, photos } = await db
        .$transaction(async (tx) => {
          const customer = await findCustomer(ref, tx);
          // A guest who has an account by now is more than the page showed.
          if (customer?.kind !== ref.kind) throw new AdminActionError("not_found");
          const erased =
            customer.kind === "account"
              ? await eraseAccount(tx, customer.user.id)
              : await eraseGuest(tx, customer.pseudonym);
          await recordAudit(tx, context, {
            action: "customer.delete",
            ...auditedCustomer(ref),
            after: { orders: erased.orders },
          });
          return erased;
        })
        .catch((error: unknown) => {
          throw error instanceof DeletionRefusedError ? new AdminActionError(error.code) : error;
        });

      await removeInquiryPhotos(photos);
      // The data is gone already, so a refused e-mail is only reported.
      const farewell =
        ref.kind === "account" ? authEmails.accountDeleted : authEmails.customerDataDeleted;
      const notified = await farewell(email).then(
        () => true,
        () => false,
      );
      return { notified };
    },
  );
}
