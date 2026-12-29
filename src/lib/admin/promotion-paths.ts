import { adminPaths } from "@/content/pl/admin";

export const discountCodeEditPath = (id: string) =>
  `${adminPaths.discountCodes}/${encodeURIComponent(id)}`;

export const promotionEditPath = (id: string) =>
  `${adminPaths.autoPromotions}/${encodeURIComponent(id)}`;
