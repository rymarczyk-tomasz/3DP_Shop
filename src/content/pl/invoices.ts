import type { InvoiceKind, PaymentMethod } from "@/generated/prisma/enums";

// Texts printed on the invoices themselves, and those of the download buttons for customers.
export const invoiceContent = {
  shippingLine: (method: string) => `Dostawa: ${method}`,
  unit: "szt.",
  correctionReason: "Zwrot towaru lub kosztów dostawy",
  // A bank transfer has a value of its own at the provider.
  payment: {
    ONLINE: "Płatność online",
    BLIK: "BLIK",
    COD: "Za pobraniem",
  } satisfies Record<Exclude<PaymentMethod, "BANK_TRANSFER">, string>,
  fileName: (number: string) =>
    `${number.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "faktura"}.pdf`,
  download: {
    buttons: {
      INVOICE: (number: string) => `Pobierz fakturę ${number}`,
      CORRECTION: (number: string) => `Pobierz korektę ${number}`,
    } satisfies Record<InvoiceKind, unknown>,
    pending: "Pobieram…",
    done: "Plik pobrany.",
  },
  errors: {
    not_found: "Nie znaleźliśmy tej faktury. Odśwież stronę.",
    unavailable: "Nie udało się pobrać faktury. Spróbuj ponownie za kilka minut.",
    rate_limited: "Za dużo pobrań w krótkim czasie. Odczekaj kilka minut i spróbuj ponownie.",
    unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie.",
  },
};
