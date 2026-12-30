"use server";

import { isAPIError } from "better-auth/api";
import { refresh, updateTag } from "next/cache";
import { DeletionRefusedError, eraseAccount, eraseGuest } from "@/lib/account/delete-account";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { auditedCustomer } from "@/lib/admin/audited-customer";
import { confirmAdmin, confirmationLimit } from "@/lib/admin/confirm-admin";
import { findCustomer, searchAdminCustomers } from "@/lib/admin/customers";
import { auth } from "@/lib/auth";
import { authEmails } from "@/lib/auth/emails";
import { verifiedSignInPath } from "@/lib/auth/session-rules";
import { catalogTag } from "@/lib/catalog/cached";
import { db } from "@/lib/db";
import { removeInquiryPhotos } from "@/lib/inquiries/photos";
import type { AdminActionResult } from "@/lib/types/admin";
import {
  customerActionRefusals,
  type AdminCustomerSearchResult,
  type CustomerActionRefusal,
} from "@/lib/types/admin-customers";
import {
  customerSearchSchema,
  deleteCustomerSchema,
  resendConfirmationSchema,
} from "@/lib/validation/admin-customers";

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

// The same link the customer can ask for on the sign-in page, under the same limit per address.
export async function resendConfirmationLink(
  input: unknown,
): Promise<AdminActionResult<null, CustomerActionRefusal>> {
  return runAdminAction(
    {
      name: "customer-confirmation-link",
      schema: resendConfirmationSchema,
      refusals: customerActionRefusals,
    },
    input,
    async ({ userId }, context) => {
      const ref = { kind: "account", id: userId } as const;
      const customer = await findCustomer(ref);
      if (customer?.kind !== "account") throw new AdminActionError("not_found");
      // The page shows what is true by now, also after a refusal.
      refresh();
      if (customer.user.emailVerified) throw new AdminActionError("already_confirmed");
      try {
        // Without the headers of the request: they hold the session of the admin.
        await auth.api.sendVerificationEmail({
          body: { email: customer.user.email, callbackURL: verifiedSignInPath },
        });
      } catch (error) {
        const limited = isAPIError(error) && error.status === "TOO_MANY_REQUESTS";
        throw new AdminActionError(limited ? "too_many_links" : "link_not_sent");
      }
      await recordAudit(db, context, {
        action: "customer.confirmation_link",
        ...auditedCustomer(ref),
      });
      return null;
    },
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

      // The product pages may show a review with the name of the customer.
      updateTag(catalogTag);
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
