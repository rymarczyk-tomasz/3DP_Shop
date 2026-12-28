import { adminPaths } from "@/content/pl/admin";
import { orderStatusSlugs } from "@/content/pl/admin-orders";
import type { OrderStatus } from "@/generated/prisma/enums";

// What the address of the order list holds: the tab and the page. Never the search phrase, which
// may be a name or an e-mail (docs/SECURITY.md: no personal data in URLs).
export type OrderListFilter = { status?: OrderStatus; page?: number };

export type SearchParams = Record<string, string | string[] | undefined>;

export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// ?strona= of any admin list; the first page for anything else.
export function parsePage(value: string | string[] | undefined): number {
  const page = Number(firstValue(value));
  return Number.isInteger(page) && page > 1 && page < 100_000 ? page : 1;
}

const statusBySlug = new Map(
  Object.entries(orderStatusSlugs).map(([status, slug]) => [slug, status as OrderStatus]),
);

export function parseOrderListFilter({ status, strona }: SearchParams): {
  status?: OrderStatus;
  page: number;
} {
  return { status: statusBySlug.get(String(firstValue(status))), page: parsePage(strona) };
}

function query({ status, page }: OrderListFilter): string {
  const params = new URLSearchParams();
  if (status) params.set("status", orderStatusSlugs[status]);
  if (page && page > 1) params.set("strona", String(page));
  return params.size > 0 ? `?${params}` : "";
}

export function ordersHref(filter: OrderListFilter = {}): string {
  return `${adminPaths.orders}${query(filter)}`;
}

// Keeps the tab and the page, so the list next to the order stays where it was.
export function orderHref(number: number, filter: OrderListFilter = {}): string {
  return `${adminPaths.orders}/${number}${query(filter)}`;
}

// "1052" from the address, or null for anything that is not a number of an order or a request.
export function parseOrderNumber(value: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(value)) return null;
  const number = Number(value);
  // The column is a 32-bit integer.
  return number <= 2_147_483_647 ? number : null;
}
