import type { ProductAvailability, ProductStatus } from "@/generated/prisma/enums";
import type {
  ProductActionRefusal,
  ProductStockFilter,
  ProductVisibilityFilter,
} from "@/lib/types/admin-products";
import { adminFailures } from "./admin";

// /admin/produkty, stage 11b.

// Names and values in the address of the list.
export const productListParams = {
  phrase: "szukaj",
  category: "kategoria",
  stock: "dostepnosc",
  visibility: "widocznosc",
  page: "strona",
} as const;

export const productStockSlugs: Record<ProductStockFilter, string> = {
  ready: "gotowe",
  made_to_order: "na-zamowienie",
  paused: "wstrzymane",
};

export const productVisibilitySlugs: Record<ProductVisibilityFilter, string> = {
  visible: "widoczne",
  draft: "szkice",
  hidden: "ukryte",
  deleted: "usuniete",
};

export const productStatusLabels: Record<ProductStatus, string> = {
  ACTIVE: "Widoczny",
  DRAFT: "Szkic",
  HIDDEN: "Ukryty",
};

export const productAvailabilityLabels: Record<ProductAvailability, string> = {
  READY: "Gotowy",
  MADE_TO_ORDER: "Na zamówienie",
};

const refusals: Record<ProductActionRefusal, string> = {
  not_found: "Nie ma już takiego produktu.",
  product_deleted: "Ten produkt jest usunięty. Najpierw go przywróć.",
  lead_time_required: "Podaj czas wysyłki w dniach.",
  product_changed:
    "Ktoś zapisał ten produkt w innej karcie albo na liście, odkąd go otwarto. Nic nie zostało nadpisane. Skopiuj swoje zmiany i wczytaj zapisaną wersję.",
  slug_taken: "Ten adres ma już inny produkt.",
  slug_deleted:
    "Ten adres ma usunięty produkt. Przywróć go z filtra „Usunięte” albo wpisz inny adres.",
  slug_redirected: "Ten adres przekierowuje na inny produkt. Wpisz inny.",
  sku_taken: "To SKU ma już inny produkt.",
  sku_deleted: "To SKU ma usunięty produkt. Przywróć go z filtra „Usunięte” albo wpisz inne.",
  sale_ended: "Ta promocja właśnie się skończyła. Zmień jej daty albo ją wyłącz.",
  category_missing: "Tej kategorii już nie ma. Wybierz inną.",
  photo_missing: "Jednego ze zdjęć nie ma już na serwerze. Usuń je i dodaj ponownie.",
};

export const productActionErrors = { ...adminFailures, ...refusals };

const days = (count: number) => `${count}\u00a0${count === 1 ? "dzień" : "dni"}`;

export const adminProductsContent = {
  title: "Produkty",
  filters: {
    label: "Filtry produktów",
    search: "Szukaj produktu",
    placeholder: "Nazwa lub SKU…",
    submit: "Szukaj",
    category: "Kategoria",
    allCategories: "Wszystkie",
    stock: "Dostępność",
    allStock: "Wszystkie",
    stockOptions: {
      ready: "Gotowe",
      made_to_order: "Na zamówienie",
      paused: "Wstrzymana sprzedaż",
    } satisfies Record<ProductStockFilter, string>,
    visibility: "Widoczność",
    allVisibility: "Wszystkie",
    visibilityOptions: {
      visible: "Widoczne",
      draft: "Szkice",
      hidden: "Ukryte",
      deleted: "Usunięte",
    } satisfies Record<ProductVisibilityFilter, string>,
    clear: "Wyczyść filtry",
  },
  pagination: { label: "Strony listy produktów" },
  list: {
    caption: "Lista produktów",
    product: "Produkt",
    category: "Kategoria",
    price: "Cena",
    availability: "Dostępność",
    paused: "Wstrzymana sprzedaż",
    visible: "Widoczny",
    actions: "Akcje",
    empty: "Żaden produkt nie pasuje do filtrów.",
    emptyShop: "Nie ma jeszcze produktów.",
    sale: (percent: number) => `promocja −${percent}%`,
    // "Na zamówienie · 7 dni"
    availabilityValue: (availability: ProductAvailability, leadTimeDays: number | null) =>
      availability === "MADE_TO_ORDER" && leadTimeDays !== null
        ? `${productAvailabilityLabels.MADE_TO_ORDER} · ${days(leadTimeDays)}`
        : productAvailabilityLabels[availability],
    switchAvailability: (current: string, name: string, next: ProductAvailability) =>
      `${current}: zmień dostępność produktu ${name} na „${productAvailabilityLabels[next]}”`,
    pausedProduct: (name: string) => `Wstrzymana sprzedaż: ${name}`,
    visibleProduct: (name: string) => `Widoczny: ${name}`,
    edit: "Edytuj",
    editProduct: (name: string) => `Edytuj ${name}`,
    delete: "Usuń",
    deleteProduct: (name: string) => `Usuń ${name}`,
    restore: "Przywróć",
    restoreProduct: (name: string) => `Przywróć ${name}`,
  },
  leadTime: {
    title: "Czas wysyłki",
    description: (name: string) => `${name} będzie drukowany na zamówienie.`,
    label: "Wysyłka w ciągu (dni)",
    submit: "Zapisz",
  },
  notices: {
    shown: (name: string) => `${name} jest widoczny w sklepie.`,
    hidden: (name: string) => `${name} jest ukryty w sklepie.`,
    paused: (name: string) => `Sprzedaż wstrzymana: ${name}.`,
    resumed: (name: string) => `Sprzedaż wznowiona: ${name}.`,
    availability: (name: string, value: string) => `${name}: ${value}.`,
    deleted: (name: string) => `Usunięto: ${name}.`,
    restored: (name: string) => `Przywrócono: ${name}.`,
    undo: "Cofnij",
    close: "Zamknij komunikat",
  },
};
