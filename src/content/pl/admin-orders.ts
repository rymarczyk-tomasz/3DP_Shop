import type { OrderStatus, PaymentStatus, ShipmentStatus } from "@/generated/prisma/enums";
import type { AdminActionFailure } from "@/lib/types/admin";
import { orderStatusLabels } from "./ui";

// /admin/zamowienia, stage 10b.

// Values of ?status= in the address.
export const orderStatusSlugs: Record<OrderStatus, string> = {
  NEW: "nowe",
  AWAITING_PAYMENT: "oczekujace",
  PAID: "oplacone",
  IN_PROGRESS: "w-realizacji",
  SHIPPED: "wyslane",
  DELIVERED: "dostarczone",
  CANCELLED: "anulowane",
  REFUNDED: "zwrocone",
};

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  PENDING: "Oczekuje",
  SUCCEEDED: "Zaksięgowana",
  FAILED: "Nieudana",
  PARTIALLY_REFUNDED: "Częściowo zwrócona",
  REFUNDED: "Zwrócona",
};

export const shipmentStatusLabels: Record<ShipmentStatus, string> = {
  CREATED: "Nadana",
  IN_TRANSIT: "W drodze",
  READY_FOR_PICKUP: "Czeka na odbiór",
  DELIVERED: "Dostarczona",
  RETURNED: "Zwrócona do nadawcy",
  EXCEPTION: "Problem z doręczeniem",
};

// OrderEvent.type. The technical message of an event stays in the database.
const eventLabels: Record<string, string> = {
  CREATED: "Zamówienie złożone",
  PAYMENT_STARTED: "Płatność rozpoczęta",
  PAYMENT_START_FAILED: "Nie udało się rozpocząć płatności",
  PAYMENT_FAILED: "Płatność nieudana",
  PAYMENT_AMOUNT_MISMATCH: "Wpłata z inną kwotą niż zamówienie",
  PAYMENT_EXPIRED: "Anulowane: minął termin płatności",
  DUPLICATE_PAYMENT: "Podwójna wpłata",
  PAID: "Płatność zaksięgowana",
  LATE_PAYMENT: "Spóźniona wpłata: zamówienie przywrócone",
  NOTE_CHANGED: "Notatka zmieniona",
};

export function orderEventLabel(type: string): string {
  const status = /^STATUS_(.+)$/.exec(type)?.[1];
  if (status && status in orderStatusLabels) {
    return `Status: ${orderStatusLabels[status as OrderStatus]}`;
  }
  return eventLabels[type] ?? type;
}

const failures: Record<AdminActionFailure, string> = {
  unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
  rate_limited: "Za dużo prób w krótkim czasie. Odczekaj kilka minut.",
  invalid_input: "Sprawdź wpisane dane.",
  server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
};

export const adminOrdersContent = {
  title: "Zamówienia",
  orderTitle: (number: number) => `Zamówienie #${number}`,
  failures,
  tabs: { label: "Status zamówień", all: "Wszystkie" },
  list: {
    caption: "Lista zamówień",
    number: "Nr",
    customer: "Klient",
    date: "Data",
    amount: "Kwota",
    status: "Status",
    anonymized: "dane usunięte",
    empty: "Brak zamówień o tym statusie.",
    open: (number: number) => `Otwórz zamówienie ${number}`,
  },
  pagination: {
    label: "Strony zamówień",
    previous: "Poprzednia strona",
    next: "Następna strona",
    position: (page: number, total: number) => `Strona ${page} z ${total}`,
  },
  search: {
    label: "Szukaj zamówienia",
    placeholder: "Nr, klient, e-mail…",
    submit: "Szukaj",
    clear: "Wyczyść wyszukiwanie",
    tooShort: "Wpisz numer albo co najmniej 2 znaki.",
    empty: "Nic nie znaleziono.",
    found: (count: number) => `Znaleziono: ${count}`,
    limited: (count: number) => `Pokazujemy ${count} najnowszych. Zawęź wyszukiwanie.`,
  },
  export: {
    button: "Eksport CSV",
    pending: "Przygotowuję plik…",
    done: "Plik CSV jest gotowy.",
    fileName: (date: string) => `zamowienia-${date}.csv`,
    columns: {
      number: "Numer",
      createdAt: "Data zamówienia",
      paidAt: "Data opłacenia",
      status: "Status",
      payment: "Płatność",
      items: "Produkty (zł)",
      discount: "Rabat (zł)",
      discountCode: "Kod rabatowy",
      shipping: "Dostawa (zł)",
      total: "Razem (zł)",
      customer: "Klient",
      email: "E-mail",
    },
  },
  details: {
    back: "Wszystkie zamówienia",
    placed: (date: string) => `Złożone ${date}`,
    customer: "Klient",
    account: "Klient z kontem",
    guest: "Zakup bez konta",
    anonymized: "Dane klienta usunięte",
    delivery: "Dostawa",
    dispatch: (days: number) => (days <= 2 ? "Wysyłka w 24–48 h" : `Wysyłka w ${days} dni`),
    trackingNumber: "Numer przesyłki",
    track: "Śledź przesyłkę",
    newWindow: "(otwiera się w nowej karcie)",
    payment: "Płatność",
    paidAt: (date: string) => `Zaksięgowano ${date}`,
    deadline: (date: string) => `Termin wpłaty: ${date}`,
    payments: "Próby płatności",
    invoice: "Dane do faktury",
    nip: (nip: string) => `NIP ${nip}`,
    products: "Produkty",
    sku: (sku: string) => `SKU ${sku}`,
    quantity: (quantity: number) => `${quantity} szt.`,
    itemsTotal: "Produkty",
    discount: (code: string | null) => (code ? `Rabat (${code})` : "Rabat"),
    shipping: "Dostawa",
    total: "Razem",
    history: "Historia",
  },
  actors: {
    admin: "Admin",
    customer: "Klient",
    guest: "Klient bez konta",
    webhook: "Operator (powiadomienie)",
    cron: "Zadanie automatyczne",
    system: "Sklep",
  },
  note: {
    label: "Notatka wewnętrzna",
    hint: "Widoczna tylko w panelu. Usuwa się razem z danymi klienta.",
    save: "Zapisz notatkę",
    saving: "Zapisuję…",
    saved: "Notatka zapisana.",
    notFound: "Nie ma już takiego zamówienia.",
  },
};
