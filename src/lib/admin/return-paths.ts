import { adminPaths } from "@/content/pl/admin";
import { firstValue, parsePage, type SearchParams } from "@/lib/admin/order-paths";
import type { ReturnTab } from "@/lib/types/admin-returns";

const closedSlug = "zamkniete";

export type ReturnListFilter = { tab: ReturnTab; page: number };

export function parseReturnListFilter({ status, strona }: SearchParams): ReturnListFilter {
  return { tab: firstValue(status) === closedSlug ? "closed" : "open", page: parsePage(strona) };
}

function query({ tab, page }: ReturnListFilter): string {
  const params = new URLSearchParams();
  if (tab === "closed") params.set("status", closedSlug);
  if (page > 1) params.set("strona", String(page));
  return params.size > 0 ? `?${params}` : "";
}

const firstPage: ReturnListFilter = { tab: "open", page: 1 };

export function returnsHref(filter: ReturnListFilter = firstPage): string {
  return `${adminPaths.returns}${query(filter)}`;
}

// Keeps the tab and the page for the way back to the list.
export function returnHref(number: number, filter: ReturnListFilter = firstPage): string {
  return `${adminPaths.returns}/${number}${query(filter)}`;
}
