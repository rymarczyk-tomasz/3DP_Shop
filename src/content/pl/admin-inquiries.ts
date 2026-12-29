import type { RequestStatus } from "@/generated/prisma/enums";
import type { InquiryActionRefusal } from "@/lib/types/admin-inquiries";
import { adminFailures } from "./admin";
import { plural } from "./plural";

// /admin/zapytania, stage 12c.

export const inquiryStatusLabels: Record<RequestStatus, string> = {
  NEW: "Nowe",
  QUOTING: "W wycenie",
  QUOTE_SENT: "Wysłano wycenę",
  ACCEPTED: "Przyjęte",
  REJECTED: "Odrzucone",
};

// ?status= in the address of the list.
export const inquiryStatusSlugs: Record<RequestStatus, string> = {
  NEW: "nowe",
  QUOTING: "w-wycenie",
  QUOTE_SENT: "wyslano-wycene",
  ACCEPTED: "przyjete",
  REJECTED: "odrzucone",
};

const refusals: Record<InquiryActionRefusal, string> = {
  not_found: "Nie ma już takiego zapytania.",
  order_not_found: "Nie ma zamówienia o tym numerze.",
  email_failed: "E-mail nie został wysłany. Spróbuj ponownie za chwilę.",
};

export const adminInquiriesContent = {
  title: "Zapytania na wymiar",
  number: (number: number) => `Zapytanie #${number}`,
  tabs: { label: "Zapytania według statusu", all: "Wszystkie" },
  pagination: "Strony zapytań",
  list: {
    caption: "Lista zapytań",
    number: "Nr",
    about: "Zapytanie",
    email: "E-mail",
    date: "Data",
    status: "Status",
    photos: (count: number) =>
      `${count} ${plural(count, { one: "zdjęcie", few: "zdjęcia", many: "zdjęć" })}`,
    empty: "Nie ma tu żadnych zapytań.",
    open: (number: number) => `Otwórz zapytanie ${number}`,
  },
  details: {
    back: "Wszystkie zapytania",
    created: (date: string) => `Wysłane ${date}`,
    contact: "Kontakt",
    noPhone: "Bez numeru telefonu",
    equipment: "Do przechowania",
    noEquipment: "Nie podano",
    description: "Opis klienta",
    photos: "Zdjęcia",
    photo: (position: number) => `Zdjęcie ${position} od klienta`,
    photoHint: "(otwiera się w nowej karcie)",
    order: (number: number) => `Zamówienie #${number}`,
    replied: (date: string) => `Ostatnia odpowiedź ${date}`,
    notReplied: "Bez odpowiedzi z panelu",
  },
  actions: {
    heading: "Akcje",
    status: { label: "Status", submit: "Zmień status", done: "Status zmieniony." },
    reply: {
      button: "Odpowiedz e-mailem",
      title: "Odpowiedz klientowi",
      description: (email: string) =>
        `Wiadomość trafi na ${email}, a kopia na adresy powiadomień sklepu. Panel nie zapisuje jej treści.`,
      label: "Wiadomość",
      quoteSent: "To wycena: ustaw status „Wysłano wycenę”",
      submit: "Wyślij",
      done: "Odpowiedź wysłana.",
      withoutCopy: "Odpowiedź wysłana, ale kopia do sklepu nie doszła.",
    },
    remove: {
      button: "Usuń zapytanie",
      title: "Usunąć zapytanie?",
      description:
        "Usuniemy zapytanie razem ze zdjęciami i danymi kontaktowymi. Tej operacji nie da się cofnąć.",
      submit: "Usuń na zawsze",
      pending: "Usuwam…",
    },
  },
  note: {
    heading: "Dla sklepu",
    label: "Notatka wewnętrzna",
    hint: "Widoczna tylko w panelu. Usuwa się razem z zapytaniem.",
    order: "Numer zamówienia",
    orderHint:
      "Gdy z zapytania powstało zamówienie. Zapytania bez zamówienia usuwamy po 12 miesiącach.",
    orderInvalid: "Wpisz sam numer zamówienia, np. 1052.",
    save: "Zapisz",
    saving: "Zapisuję…",
    saved: "Zapisane.",
  },
};

export const inquiryActionErrors = { ...adminFailures, ...refusals };
