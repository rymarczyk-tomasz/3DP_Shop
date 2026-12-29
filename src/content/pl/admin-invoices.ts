import type { InvoiceStatus, KsefStatus } from "@/generated/prisma/enums";
import type { InvoiceOutcome } from "@/lib/types/admin-invoices";
import type { InvoiceProblem } from "@/lib/invoices/types";

// The section "Faktury" of an order in the panel, and the reasons in the e-mails to the owner.

export const invoiceProblemTexts: Record<InvoiceProblem, string> = {
  buyer_incomplete:
    "Brakuje NIP-u, nazwy albo adresu firmy. Uzupełnij je przy zamówieniu i wystaw fakturę.",
  refused:
    "Fakturownia odrzuciła dane, więc dokument nie powstał. Sprawdź NIP, nazwę i adres firmy oraz ustawienia konta w Fakturowni, a potem spróbuj ponownie.",
  amounts:
    "Kwoty zamówienia i zwrotów nie dają się pokazać na dokumencie. Sprawdź zwroty i wystaw dokument ręcznie w Fakturowni.",
  total_mismatch:
    "Fakturownia policzyła inną kwotę, niż zapłacił klient. Dokument jest wstrzymany: popraw go w Fakturowni i kliknij „Sprawdź stan”.",
  not_sent:
    "Fakturownia od kilku prób nie odpowiada albo odrzuca klucz. Sklep dalej ponawia. Sprawdź połączenie w „Wysyłce i płatnościach” i nie wystawiaj faktury ręcznie.",
  ksef_rejected:
    "KSeF nie przyjął dokumentu albo konto jest połączone tylko z KSeF DEMO, więc klient go nie dostał. Sprawdź przyczynę w Fakturowni, popraw ją i wyślij dokument ponownie.",
  ksef_waiting:
    "Dokument od ponad doby czeka na numer KSeF. Sprawdź w Fakturowni, czy wysyłka do KSeF działa.",
};

const statuses: Record<InvoiceStatus, string> = {
  PENDING: "Czeka na wystawienie",
  ISSUED: "Wystawiona",
  FAILED: "Nie wystawiono",
  CANCELLED: "Niepotrzebna: całe zamówienie zwrócone",
};

const ksefStatuses: Record<KsefStatus, string> = {
  PROCESSING: "KSeF: w trakcie wysyłki",
  ACCEPTED: "KSeF: przyjęta",
  OFFLINE: "KSeF: wystawiona offline, czeka na przekazanie",
  REJECTED: "KSeF: odrzucona",
  DEMO: "KSeF: tylko tryb testowy (DEMO)",
};

export const adminInvoicesContent = {
  heading: "Faktury",
  kinds: { INVOICE: "Faktura VAT", CORRECTION: "Faktura korygująca" },
  statuses,
  ksefStatuses,
  ksefNumber: (number: string) => `Numer KSeF: ${number}`,
  issuedAt: (date: string) => `Wystawiona ${date}`,
  notConfigured:
    "Wystawianie faktur nie jest skonfigurowane. Uzupełnij klucze Fakturowni w pliku .env na serwerze.",
  missing:
    "To zamówienie nie ma jeszcze faktury. Jeśli została wystawiona poza sklepem, nie wystawiaj jej drugi raz.",
  download: {
    button: "Pobierz PDF",
    document: (number: string) => `Pobierz PDF: ${number}`,
    pending: "Pobieram…",
    done: "Plik pobrany.",
  },
  issue: {
    button: "Wystaw fakturę",
    title: "Wystaw fakturę VAT",
    description:
      "Fakturownia wystawi fakturę na całe zamówienie, a klient dostanie ją e-mailem. Wykonane zwroty dostaną osobne korekty. Danych nie zmienisz po wystawieniu.",
    submit: "Wystaw fakturę",
    pending: "Wystawiam, to może potrwać do minuty…",
    nip: "NIP",
    companyName: "Nazwa firmy",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
  },
  retry: "Spróbuj teraz",
  refresh: "Sprawdź stan",
  waitsForEarlier: "Czeka, aż wcześniejszy dokument będzie gotowy.",
  outcomes: {
    ready: "Dokument jest gotowy.",
    waiting:
      "Fakturownia nie odpowiedziała. Sklep spróbuje ponownie sam, bez ryzyka drugiej faktury.",
    ksef: "Dokument jest wystawiony i czeka na odpowiedź KSeF. Klient dostanie go potem.",
    problem: "Dokument wymaga poprawki w Fakturowni. Klient go jeszcze nie dostał.",
  } satisfies Record<InvoiceOutcome, string>,
};
