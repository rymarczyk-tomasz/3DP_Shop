import { adminPaths } from "@/content/pl/admin";
import { customerDeletedParam } from "@/content/pl/admin-customers";
import { firstValue, parsePage, type SearchParams } from "@/lib/search-params";
import type { CustomerListView, CustomerRef } from "@/lib/types/admin-customers";

// Never the search phrase, a name or an e-mail (docs/SECURITY.md: no personal data in URLs).

const { name: deletedName, values: deletedValues } = customerDeletedParam;

const unconfirmedFilter = "niepotwierdzone";
const firstPage: CustomerListView = { page: 1, unconfirmed: false };

function viewQuery({ page, unconfirmed }: CustomerListView): string {
  const query = new URLSearchParams();
  if (unconfirmed) query.set("konta", unconfirmedFilter);
  if (page > 1) query.set("strona", String(page));
  return query.size > 0 ? `?${query}` : "";
}

export const parseCustomerView = ({ strona, konta }: SearchParams): CustomerListView => ({
  page: parsePage(strona),
  unconfirmed: firstValue(konta) === unconfirmedFilter,
});

export const customersHref = (view = firstPage) => `${adminPaths.customers}${viewQuery(view)}`;

// Keeps the view for the way back to the list.
export function customerHref(ref: CustomerRef, view = firstPage): string {
  if (ref.kind === "guest") return customerOfOrderHref(ref.orderNumber, view);
  return `${adminPaths.customers}/${encodeURIComponent(ref.id)}${viewQuery(view)}`;
}

// The customer of an order; for one with an account the page leads on to the account.
export function customerOfOrderHref(orderNumber: number, view = firstPage): string {
  return `${adminPaths.customerOfOrder}/${orderNumber}${viewQuery(view)}`;
}

export type DeletedNotice = keyof typeof deletedValues;

// The list after a deletion, with its result: the page of the customer is gone.
export const customerDeletedHref = (notice: DeletedNotice) =>
  `${adminPaths.customers}?${deletedName}=${deletedValues[notice]}`;

export function parseDeletedNotice(searchParams: SearchParams): DeletedNotice | null {
  const value = firstValue(searchParams[deletedName]);
  const notices = Object.keys(deletedValues) as DeletedNotice[];
  return notices.find((notice) => deletedValues[notice] === value) ?? null;
}
