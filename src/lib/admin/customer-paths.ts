import { adminPaths } from "@/content/pl/admin";
import { customerDeletedParam } from "@/content/pl/admin-customers";
import { firstValue, parsePage, type SearchParams } from "@/lib/search-params";
import type { CustomerRef } from "@/lib/types/admin-customers";

// Never the search phrase, a name or an e-mail (docs/SECURITY.md: no personal data in URLs).

const { name: deletedName, values: deletedValues } = customerDeletedParam;

const pageQuery = (page: number) => (page > 1 ? `?strona=${page}` : "");

export const parseCustomerPage = ({ strona }: SearchParams): number => parsePage(strona);

export const customersHref = (page = 1) => `${adminPaths.customers}${pageQuery(page)}`;

// Keeps the page for the way back to the list.
export function customerHref(ref: CustomerRef, page = 1): string {
  if (ref.kind === "guest") return customerOfOrderHref(ref.orderNumber, page);
  return `${adminPaths.customers}/${encodeURIComponent(ref.id)}${pageQuery(page)}`;
}

// The customer of an order; for one with an account the page leads on to the account.
export function customerOfOrderHref(orderNumber: number, page = 1): string {
  return `${adminPaths.customerOfOrder}/${orderNumber}${pageQuery(page)}`;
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
