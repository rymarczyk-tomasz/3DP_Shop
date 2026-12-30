import type { PaymentMethod } from "@/generated/prisma/enums";
import type { AdminActionFailure } from "@/lib/types/admin";
import { plural } from "./plural";

// Admin panel (/admin), stage 10.

export const adminPaths = {
  dashboard: "/admin",
  orders: "/admin/zamowienia",
  returns: "/admin/zwroty",
  products: "/admin/produkty",
  newProduct: "/admin/produkty/nowy",
  categories: "/admin/kategorie",
  newCategory: "/admin/kategorie/nowa",
  guide: "/admin/poradnik",
  newArticle: "/admin/poradnik/nowy",
  promotions: "/admin/promocje",
  discountCodes: "/admin/promocje/kody",
  newDiscountCode: "/admin/promocje/kody/nowy",
  autoPromotions: "/admin/promocje/automatyczne",
  newScheduledSale: "/admin/promocje/automatyczne/nowa",
  newBundle: "/admin/promocje/automatyczne/nowy-zestaw",
  customers: "/admin/klienci",
  customerOfOrder: "/admin/klienci/zamowienie",
  newsletter: "/admin/newsletter",
  requests: "/admin/zapytania",
  reviews: "/admin/opinie",
  shipping: "/admin/wysylka",
  sender: "/admin/wysylka/nadawca",
  reports: "/admin/raporty",
  settings: "/admin/ustawienia",
  homeHero: "/admin/ustawienia/strona-glowna",
  bankAccount: "/admin/ustawienia/przelewy",
  maintenance: "/admin/ustawienia/tryb-serwisowy",
  reviewsSettings: "/admin/ustawienia/opinie",
  adminEmail: "/admin/ustawienia/email",
  adminEmailConfirm: "/admin/ustawienia/email/potwierdz",
  legalDocuments: "/admin/ustawienia/dokumenty",
} as const;

export type AdminNavItem = {
  href: string;
  label: string;
  // false until the stage that builds the page; the item is then shown but cannot be opened.
  ready: boolean;
  // Shows the number of paid orders waiting for the owner.
  showsPaidOrders?: boolean;
};

const navItems: AdminNavItem[] = [
  { href: adminPaths.dashboard, label: "Pulpit", ready: true },
  { href: adminPaths.orders, label: "Zamówienia", ready: true, showsPaidOrders: true },
  { href: adminPaths.returns, label: "Zwroty i reklamacje", ready: true },
  { href: adminPaths.products, label: "Produkty", ready: true },
  { href: adminPaths.categories, label: "Kategorie", ready: true },
  { href: adminPaths.guide, label: "Poradnik", ready: true },
  { href: adminPaths.promotions, label: "Promocje i kody", ready: true },
  { href: adminPaths.customers, label: "Klienci", ready: true },
  { href: adminPaths.newsletter, label: "Newsletter", ready: true },
  { href: adminPaths.requests, label: "Zapytania „na wymiar”", ready: true },
  { href: adminPaths.reviews, label: "Opinie", ready: true },
  { href: adminPaths.shipping, label: "Wysyłka i płatności", ready: true },
  { href: adminPaths.reports, label: "Raporty", ready: true },
  { href: adminPaths.settings, label: "Ustawienia sklepu", ready: true },
];

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  ONLINE: "Płatność online",
  BLIK: "BLIK",
  BANK_TRANSFER: "Przelew",
  COD: "Pobranie",
};

const units = (count: number) => plural(count, { one: "sztuka", few: "sztuki", many: "sztuk" });

// Why an admin action did not run at all; each module adds its own refusals.
export const adminFailures: Record<AdminActionFailure, string> = {
  unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
  rate_limited: "Za dużo prób w krótkim czasie. Odczekaj kilka minut.",
  invalid_input: "Sprawdź wpisane dane.",
  server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
};

export const adminContent = {
  metaTitle: (page: string) => `${page} | Panel 3DP`,
  panelLabel: "Panel sklepu",
  homeLink: "Pulpit panelu",
  closeMessage: "Zamknij komunikat",
  // Of a chart, after refunds.
  sales: "Sprzedaż",
  // The buttons of one row of a list.
  rowActions: {
    edit: "Edytuj",
    editItem: (name: string) => `Edytuj ${name}`,
    delete: "Usuń",
    deleteItem: (name: string) => `Usuń ${name}`,
  },
  nav: {
    label: "Menu panelu",
    items: navItems,
    soon: "wkrótce",
    paidOrders: (count: number) =>
      `${count} ${plural(count, {
        one: "opłacone zamówienie czeka",
        few: "opłacone zamówienia czekają",
        many: "opłaconych zamówień czeka",
      })} na realizację`,
    shopPreview: "Podgląd sklepu",
    openMenu: "Otwórz menu panelu",
    menuTitle: "Panel sklepu",
  },
  pagination: {
    previous: "Poprzednia strona",
    next: "Następna strona",
    position: (page: number, total: number) => `Strona ${page} z ${total}`,
  },
  search: {
    submit: "Szukaj",
    clear: "Wyczyść wyszukiwanie",
    empty: "Nic nie znaleziono.",
    found: (count: number) => `Znaleziono: ${count}`,
    limited: (count: number) => `Pokazujemy ${count} najnowszych. Zawęź wyszukiwanie.`,
  },
  dashboard: {
    title: "Pulpit",
    heading: "Dzień dobry",
    kpi: {
      sales: "Sprzedaż · 30 dni",
      salesChange: (percent: number) =>
        `${percent > 0 ? "+" : ""}${percent}% wobec poprzednich 30 dni`,
      salesNoComparison: "Brak porównania z poprzednimi 30 dniami",
      toShip: "Do wysłania",
      toShipHint: "opłacone i niewysłane",
      orders: "Zamówienia · 30 dni",
      averageBasket: (amount: string) => `Śr. koszyk ${amount}`,
      toPrint: "Do wydrukowania",
      toPrintHint: (count: number) => `${units(count)} w opłaconych zamówieniach`,
      transfers: "Przelewy do potwierdzenia",
      transfersHint: "czekają na wpłatę na konto",
    },
    chart: {
      heading: "Sprzedaż – ostatnie 14 dni",
      unit: "zł / dzień",
      summary: (total: string) => `Sprzedaż z ostatnich 14 dni, razem ${total}.`,
      column: "Dzień",
      empty: "Brak sprzedaży w ostatnich 14 dniach.",
    },
    toPrint: {
      heading: "Do wydrukowania",
      quantity: (count: number) => `${count} szt.`,
      empty: "Nic nie czeka na druk.",
      orders: "Zobacz opłacone zamówienia",
    },
    returns: {
      heading: "Zgłoszenia do załatwienia",
      total: (count: number) => `Wszystkie otwarte: ${count}`,
      empty: "Żadne zgłoszenie nie czeka.",
    },
    parcels: {
      heading: "Paczki do sprawdzenia",
      since: (date: string) => `bez zmian od ${date}`,
      total: (count: number) => `Wszystkie do sprawdzenia: ${count}`,
    },
    recent: {
      heading: "Ostatnie zamówienia",
      number: "Nr",
      customer: "Klient",
      date: "Data",
      amount: "Kwota",
      payment: "Płatność",
      status: "Status",
      anonymized: "dane usunięte",
      empty: "Nie ma jeszcze zamówień.",
    },
  },
};
