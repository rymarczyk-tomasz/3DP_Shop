import type { ConsentType } from "@/generated/prisma/enums";
import type { AdminInquiryRow } from "@/lib/types/admin-inquiries";
import type { AdminOrderRow } from "@/lib/types/admin-orders";
import type { NewsletterState } from "@/lib/types/newsletter";

// A customer in an address and in a request of the panel. A guest has no record of their own, so
// the number of any of their orders stands for them, never the e-mail or its pseudonym.
export type CustomerRef = { kind: "account"; id: string } | { kind: "guest"; orderNumber: number };

export type AdminCustomerRow = {
  ref: CustomerRef;
  name: string;
  email: string;
  // False only for an account whose e-mail nobody confirmed.
  confirmed: boolean;
  // The mail server refused the link that confirms it.
  linkFailed: boolean;
  // The registration, or the first order of a guest.
  since: Date;
  orders: number;
  lastOrderAt: Date | null;
};

// The list of customers: which page of it, and whether only accounts nobody confirmed.
export type CustomerListView = { page: number; unconfirmed: boolean };

export type AdminCustomerList = CustomerListView & {
  customers: AdminCustomerRow[];
  totalPages: number;
  // All of them, whichever view this is.
  unconfirmedCount: number;
};

export type AdminCustomerSearchResult = { rows: AdminCustomerRow[]; hasMore: boolean };

export type CustomerDeletionBlocker = "active_orders" | "open_returns";

export type AdminCustomerDetails = {
  ref: CustomerRef;
  name: string;
  email: string;
  phone: string | null;
  confirmed: boolean;
  linkFailed: boolean;
  since: Date;
  // Newest first.
  orders: AdminOrderRow[];
  inquiries: AdminInquiryRow[];
  consents: {
    id: string;
    type: ConsentType;
    granted: boolean;
    documentVersion: string;
    source: string;
    createdAt: Date;
  }[];
  newsletter: NewsletterState;
  deletionBlocker: CustomerDeletionBlocker | null;
};

export const customerActionRefusals = [
  // Also when a guest has an account by now: the page showed someone else's records.
  "not_found",
  "admin",
  "active_orders",
  "open_returns",
  // The password or the 2FA code; which one is not said.
  "not_confirmed",
  "already_confirmed",
  "link_not_sent",
  // The limit of links per address, shared with the customer's own button.
  "too_many_links",
] as const;

export type CustomerActionRefusal = (typeof customerActionRefusals)[number];
