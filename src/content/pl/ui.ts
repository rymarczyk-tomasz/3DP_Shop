import type { OrderStatus, ProductBadgeKind } from "@/lib/types/badges";

export const uiContent = {
  logoAlt: "3DP – Design & 3d print",
  closeDialog: "Zamknij",
  enableLightTheme: "Włącz jasny motyw",
  enableDarkTheme: "Włącz ciemny motyw",
};

export const productBadgeLabels: Record<ProductBadgeKind, string> = {
  BESTSELLER: "Bestseller",
  NEW: "Nowość",
  SALE: "Promocja",
  MADE_TO_ORDER: "Na zamówienie",
  UNAVAILABLE: "Chwilowo niedostępny",
};

export const orderStatusLabels: Record<OrderStatus, string> = {
  NEW: "Nowe",
  AWAITING_PAYMENT: "Oczekuje na płatność",
  PAID: "Opłacone",
  IN_PROGRESS: "W realizacji",
  SHIPPED: "Wysłane",
  DELIVERED: "Dostarczone",
  CANCELLED: "Anulowane",
  REFUNDED: "Zwrócone",
};
