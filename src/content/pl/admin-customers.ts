import type { ConsentType } from "@/generated/prisma/enums";
import type { CustomerActionRefusal } from "@/lib/types/admin-customers";
import type { NewsletterState } from "@/lib/types/newsletter";
import { adminFailures } from "./admin";
import { settingsActionErrors } from "./settings-form";

// /admin/klienci, stage 12c.

// ?usunieto= in the address of the list after a deletion.
export const customerDeletedParam = {
  name: "usunieto",
  values: { notified: "tak", not_notified: "bez-emaila" },
} as const;

const consentTypes: Record<ConsentType, string> = {
  TERMS: "Regulamin",
  PRIVACY: "Polityka prywatności",
  NEWSLETTER: "Newsletter",
  COOKIES_ANALYTICS: "Cookies analityczne",
  REVIEW_REQUEST: "E-mail z prośbą o opinię",
  COOKIES_MARKETING: "Cookies marketingowe",
};

// Consent.source.
const consentSources: Record<string, string> = {
  "sign-up": "rejestracja",
  "sign-up-google": "rejestracja przez Google",
  checkout: "kasa",
  account: "ustawienia konta",
  "account-deleted": "usunięcie konta",
  "customer-data-deleted": "usunięcie danych",
  "newsletter-confirmation": "potwierdzenie adresu e-mail",
  "newsletter-link": "link w newsletterze",
  "review-request-link": "link do rezygnacji z prośby o opinię",
  "account-linked": "przeniesienie na konto",
};

export const consentSourceLabel = (source: string) => consentSources[source] ?? source;

const refusals: Record<CustomerActionRefusal, string> = {
  not_found: "Dane tego klienta zmieniły się albo są już usunięte. Otwórz go ponownie z listy.",
  admin: "Konta administratora nie można usunąć.",
  active_orders:
    "Klient ma zamówienia w realizacji. Dane usuniesz, gdy zostaną dostarczone albo anulowane.",
  open_returns:
    "Klient ma otwarte zgłoszenie zwrotu lub reklamacji. Dane usuniesz po jego zamknięciu.",
  not_confirmed: settingsActionErrors.not_confirmed,
  already_confirmed: "Klient potwierdził już swój adres e-mail.",
  link_not_sent:
    "E-mail nie wyszedł. Sprawdź, czy adres jest poprawny, a jeśli dotyczy to wielu klientów, ustawienia poczty.",
  too_many_links: "Na ten adres wyszło już kilka linków. Spróbuj ponownie za godzinę.",
};

const loss = "Tej operacji nie da się cofnąć. Klient dostanie e-mail z potwierdzeniem.";

export const adminCustomersContent = {
  title: "Klienci",
  list: {
    caption: "Lista klientów",
    customer: "Klient",
    type: "Rodzaj",
    orders: "Zamówienia",
    lastOrder: "Ostatnie zamówienie",
    noOrders: "brak",
    empty: "Nie ma jeszcze klientów.",
    noName: "Bez nazwy",
    open: (name: string) => `Otwórz klienta: ${name}`,
  },
  types: {
    account: "Konto",
    unconfirmed: (date: string) => `Niepotwierdzone od ${date}`,
    guest: "Gość",
  },
  filters: {
    label: "Którzy klienci",
    all: "Wszyscy",
    unconfirmed: (count: number) => `Niepotwierdzone konta (${count})`,
    empty: "Wszystkie konta mają potwierdzony adres e-mail.",
  },
  confirmation: {
    heading: "Potwierdzenie adresu e-mail",
    text: "Klient nie kliknął jeszcze linku z e-maila, więc nie zaloguje się na konto. Może kupić jako gość. E-mail mógł trafić do spamu albo zostać zablokowany; wiadomość o tym przychodzi na skrzynkę, z której sklep wysyła. Nieużywane konto usuniemy 30 dni po rejestracji.",
    failed: "E-mail z linkiem nie wyszedł: poczta go odrzuciła.",
    short: "E-mail z linkiem nie wyszedł",
    button: "Wyślij link ponownie",
    pending: "Wysyłam…",
    sent: "Wysłaliśmy nowy link. Działa 24 godziny.",
  },
  pagination: "Strony klientów",
  search: {
    label: "Szukaj klienta",
    placeholder: "Imię, nazwisko, e-mail…",
    tooShort: "Wpisz co najmniej 2 znaki.",
  },
  deleted: {
    notified: "Dane klienta usunięte. Wysłaliśmy mu potwierdzenie e-mailem.",
    not_notified:
      "Dane klienta usunięte, ale e-mail z potwierdzeniem nie wyszedł. Poinformuj klienta w inny sposób.",
  },
  details: {
    back: "Wszyscy klienci",
    since: {
      account: (date: string) => `Konto od ${date}`,
      guest: (date: string) => `Pierwsze zamówienie ${date}`,
    },
    contact: "Kontakt",
    noPhone: "Bez numeru telefonu",
    orders: "Historia zamówień",
    noOrders: "Ten klient nie ma jeszcze zamówień.",
    inquiries: "Zapytania na wymiar",
    consents: "Zgody",
    noConsents: "Brak zapisanych zgód.",
    newsletter: {
      subscribed: "Newsletter: zapisany.",
      unconfirmed:
        "Newsletter: czeka, aż klient potwierdzi adres e-mail. Do tego czasu nic nie dostaje.",
      none: "Newsletter: nie jest zapisany.",
    } satisfies Record<NewsletterState, string>,
    consentType: (type: ConsentType) => consentTypes[type],
    granted: "wyrażona",
    withdrawn: "wycofana",
    consentDetails: (date: string, source: string, version: string) =>
      `${date} · ${consentSourceLabel(source)} · wersja ${version}`,
  },
  data: {
    heading: "Dane osobowe (RODO)",
    text: "Na prośbę klienta możesz wydać mu kopię danych albo je usunąć. Najpierw upewnij się, że prośba przyszła z jego adresu e-mail.",
  },
  export: {
    button: "Pobierz dane (JSON)",
    pending: "Przygotowuję plik…",
    done: "Plik jest gotowy. Zawiera dane osobowe, więc usuń go z komputera, gdy go wyślesz.",
    fileName: (date: string) => `dane-klienta-${date}.json`,
  },
  remove: {
    button: "Usuń dane klienta",
    title: "Usunąć dane klienta?",
    description: {
      account: `Usuniemy konto, adresy, zapisane dane i zapytania ze zdjęciami, a zamówienia zostaną bez danych osobowych. Dane na fakturach zostają, bo wymagają tego przepisy. ${loss}`,
      guest: `Usuniemy zapytania ze zdjęciami, a zamówienia zostaną bez danych osobowych. Dane na fakturach zostają, bo wymagają tego przepisy. ${loss}`,
    },
    submit: "Usuń na zawsze",
    pending: "Usuwam…",
  },
};

export const customerActionErrors = { ...adminFailures, ...refusals };
