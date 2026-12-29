import { adminPaths } from "@/content/pl/admin";
import { parsePage, type SearchParams } from "@/lib/search-params";

export const parseArticlesPage = ({ strona }: SearchParams): number => parsePage(strona);

export const articlesHref = (page = 1) =>
  page > 1 ? `${adminPaths.guide}?strona=${page}` : adminPaths.guide;

export const articleEditPath = (id: string) => `${adminPaths.guide}/${encodeURIComponent(id)}`;
