import { adminPaths } from "@/content/pl/admin";

export const categoryEditPath = (id: string) =>
  `${adminPaths.categories}/${encodeURIComponent(id)}`;
