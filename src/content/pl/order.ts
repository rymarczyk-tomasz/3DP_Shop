import type { PaymentStartFailure } from "@/lib/types/checkout";
import type { PaymentState } from "@/lib/orders/order-view";
import type { CancelOrderError } from "@/lib/types/orders";

export const orderContent = {
  metaTitle: "Twoje zamówienie | 3DP",
  heading: (number: number) => `Zamówienie ${number}`,
  // Right after ordering, above the number: what the payment says.
  justPlaced: {
    paid: "Dziękujemy za zamówienie!",
    bank_transfer: "Dziękujemy za zamówienie!",
    blik_pending: "Zamówienie jest zapisane. Potwierdź płatność w aplikacji banku.",
    checking: "Zamówienie jest zapisane. Czekamy na potwierdzenie płatności.",
    retry: "Zamówienie jest zapisane, ale nie zostało opłacone.",
  } satisfies Partial<Record<PaymentState, string>>,
  emailSent:
    "Potwierdzenie wysłaliśmy e-mailem. Jest w nim link do tej strony, ważny 90 dni. Nie przekazuj go innym osobom.",
  status: "Status",
  dispatch: (days: number) =>
    days <= 2
      ? "Wysyłka w ciągu 24–48 h od zaksięgowania płatności."
      : `Wysyłka w ciągu ${days} dni od zaksięgowania płatności.`,
  shipped: "Paczka jest w drodze.",
  delivered: "Paczka została dostarczona.",
  progress: {
    label: "Postęp zamówienia",
    steps: ["Złożone", "Opłacone", "W realizacji", "Wysłane", "Dostarczone"] as const,
    stepDone: "zrobione",
    stepPending: "jeszcze nie",
    noDate: "–",
    closedOn: (label: string, date: string) => `${label}: ${date}`,
  },
  tracking: {
    number: "Nr przesyłki",
    track: "Śledź paczkę",
    newWindow: "(otwiera się w nowej karcie)",
  },
  // The customer cancels an unpaid order, in the account and on the order page.
  cancel: {
    button: "Anuluj zamówienie",
    heading: "Anulować zamówienie?",
    text: "Tego zamówienia nie będziemy realizować. Jeśli przelew został już wysłany, nie anuluj: zaksięgujemy go i wyślemy paczkę.",
    confirm: "Tak, anuluj zamówienie",
    pending: "Anulowanie…",
    keep: "Zostaw zamówienie",
    errors: {
      invalid_input: "Coś poszło nie tak. Odśwież stronę i spróbuj ponownie.",
      not_found: "Nie znaleźliśmy tego zamówienia. Odśwież stronę.",
      rate_limited: "Za dużo prób w krótkim czasie. Odczekaj godzinę i spróbuj ponownie.",
      unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
      not_cancellable: "Tego zamówienia nie można już anulować.",
      paid_meanwhile:
        "Płatność właśnie dotarła, więc zamówienie jest opłacone. Możesz odstąpić od umowy.",
      payment_problem:
        "Płatność za to zamówienie wymaga sprawdzenia, więc nie anulowaliśmy go. Napisz do nas.",
      payment_check_failed:
        "Operator płatności nie odpowiada, więc nie wiemy, czy zamówienie jest opłacone. Spróbuj ponownie za kilka minut.",
      server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
    } satisfies Record<CancelOrderError, string>,
  },
  payment: {
    heading: "Płatność",
    paid: "Płatność otrzymana. Dziękujemy!",
    cancelled: "Zamówienie zostało anulowane.",
    cancelledPaidAnyway:
      "Jeśli płatność jednak została wysłana, nic nie musisz robić: po jej zaksięgowaniu przywrócimy zamówienie.",
    bankTransfer: {
      intro: "Zrób przelew na poniższe dane. Wyślemy zamówienie po zaksięgowaniu wpłaty.",
      recipient: "Odbiorca",
      account: "Numer konta",
      bank: "Bank",
      title: "Tytuł przelewu",
      amount: "Kwota",
      deadline: (date: string) => `Termin wpłaty: ${date}. Potem zamówienie zostanie anulowane.`,
      missing: "Dane do przelewu prześlemy e-mailem.",
      copy: (label: string) => `Kopiuj: ${label}`,
      copied: "Skopiowano",
    },
    blikPending: {
      heading: "Potwierdź płatność w aplikacji banku",
      text: "Otwórz aplikację banku i zatwierdź płatność BLIK. Ta strona odświeży się sama.",
    },
    checking: {
      heading: "Sprawdzamy płatność",
      text: "To zwykle trwa kilka sekund. Ta strona odświeży się sama.",
      slow: "Płatność jeszcze nie dotarła. Jeśli ją anulowano, możesz zapłacić ponownie.",
    },
    failed: "Płatność nie została zakończona.",
    retryOnline: "Zapłać ponownie",
    retryBlik: "Zapłać BLIK-iem",
    blikLabel: "Nowy kod BLIK",
    deadline: (date: string) => `Na płatność masz czas do ${date}.`,
    startFailures: {
      invalid_blik: "Kod BLIK jest niepoprawny albo wygasł. Wygeneruj nowy w aplikacji banku.",
      declined: "Płatność nie jest już możliwa dla tego zamówienia.",
      provider_error: "Operator płatności nie odpowiada. Spróbuj ponownie za chwilę.",
    } satisfies Record<PaymentStartFailure, string>,
    rateLimited: "Za dużo prób w krótkim czasie. Odczekaj kilka minut.",
    serverError: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
  },
  items: {
    heading: "Produkty",
    quantity: (quantity: number) => `× ${quantity}`,
    products: "Produkty",
    discount: (code: string | null) => (code ? `Rabat (${code})` : "Rabat"),
    shipping: "Dostawa",
    free: "0,00 zł",
    total: "Razem",
  },
  delivery: {
    heading: "Dostawa",
    pickupPoint: "Paczkomat",
    address: "Adres",
  },
  invoice: {
    heading: "Faktura VAT",
    nip: (nip: string) => `NIP ${nip}`,
  },
  backToShop: "Wróć do sklepu",
  // Banner in the cart and at checkout (src/components/order/PendingOrderBanner.tsx).
  pendingBanner: {
    text: (number: number) => `Masz nieopłacone zamówienie nr ${number}.`,
    cta: "Dokończ płatność",
  },
};
