"use server";

import { runAdminAction } from "@/lib/admin/action";
import { findSubscribers } from "@/lib/admin/newsletter";
import type { AdminActionResult } from "@/lib/types/admin";
import type { AdminSubscriberSearchResult } from "@/lib/types/admin-newsletter";
import { customerSearchSchema } from "@/lib/validation/admin-customers";

const searchLimit = { key: "newsletter-search", rule: { limit: 300, windowMs: 15 * 60 * 1000 } };

// A Server Action and not a query string, like the search of customers: the phrase is personal data.
export async function searchSubscribers(
  input: unknown,
): Promise<AdminActionResult<AdminSubscriberSearchResult>> {
  return runAdminAction(
    { name: "newsletter-search", schema: customerSearchSchema, limit: searchLimit },
    input,
    ({ phrase }) => findSubscribers(phrase),
  );
}
