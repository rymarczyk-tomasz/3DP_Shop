import type { PaymentStartFailure } from "@/lib/types/checkout";

export const orderContent = {
  metaTitle: "Twoje zamówienie | 3DP",
  heading: (number: number) => `Zamówienie ${number}`,
  thanks: "Dziękujemy za zamówienie!",
  emailSent:
    "Potwierdzenie wysłaliśmy e-mailem. Zachowaj ten link: tylko przez niego otworzysz to zamówienie.",
  status: "Status",
  dispatch: (days: number) =>
    days <= 2
      ? "Wysyłka w ciągu 24–48 h od zaksięgowania płatności."
      : `Wysyłka w ciągu ${days} dni od zaksięgowania płatności.`,
  payment: {
    heading: "Płatność",
    paid: "Płatność otrzymana. Dziękujemy!",
    cancelled: "Zamówienie zostało anulowane, bo płatność nie dotarła w terminie.",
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
