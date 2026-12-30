import type { ReviewStatus } from "@/generated/prisma/enums";
import type { ReviewActionRefusal } from "@/lib/types/admin-reviews";
import { adminFailures } from "./admin";
import { reviewsContent } from "./reviews";

// /admin/opinie and /admin/ustawienia/opinie, stage 17.

// ?status= in the address of the list.
export const reviewStatusSlugs: Record<ReviewStatus, string> = {
  PENDING: "czekaja",
  APPROVED: "opublikowane",
  REJECTED: "odrzucone",
};

const refusals: Record<ReviewActionRefusal, string> = {
  not_found: "Nie ma już takiej opinii.",
  review_changed:
    "Ta opinia ma już inny status, na przykład z innej karty. Sprawdź ją jeszcze raz.",
};

export const reviewActionErrors = { ...adminFailures, ...refusals };

const reasonLabel = "Powód (klient zobaczy go przy swojej opinii)";

export const adminReviewsContent = {
  title: "Opinie",
  rule: "Niska ocena nie jest powodem do odrzucenia. Odrzucaj tylko wulgaryzmy, spam, dane osobowe, treść niezgodną z prawem i opinie nie na temat. Ukrywanie złych opinii wprowadza klientów w błąd i jest zakazane.",
  off: "Opinie są wyłączone, więc sklep ich nie pokazuje i nie zbiera nowych.",
  offLink: "Zmień w ustawieniach",
  tabs: {
    label: "Opinie według statusu",
    all: "Wszystkie",
    PENDING: "Czekają",
    APPROVED: "Opublikowane",
    REJECTED: "Odrzucone",
  },
  list: {
    label: "Lista opinii",
    empty: "Nie ma tu żadnych opinii.",
    noBody: "Sama ocena, bez tekstu.",
    order: (number: number) => `Zamówienie #${number}`,
    anonymous: reviewsContent.product.anonymous,
  },
  pagination: "Strony opinii",
  actions: {
    publish: "Opublikuj",
    publishOf: (product: string) => `Opublikuj opinię o ${product}`,
    published: "Opinia jest na stronie produktu.",
    reason: reasonLabel,
    chooseReason: "Wybierz powód",
    reject: {
      button: "Odrzuć",
      title: "Odrzucić opinię?",
      description: "Opinia nie pojawi się w sklepie. Niska ocena nie jest powodem do odrzucenia.",
      submit: "Odrzuć opinię",
      done: "Opinia odrzucona.",
    },
    takeDown: {
      button: "Wycofaj",
      title: "Wycofać opinię ze sklepu?",
      description:
        "Opinia zniknie ze strony produktu i ze średniej. Niska ocena nie jest powodem do wycofania.",
      submit: "Wycofaj opinię",
      done: "Opinia zniknęła ze sklepu.",
    },
  },
  dashboard: {
    heading: "Opinie do sprawdzenia",
    waiting: (count: number) => `Czekają na decyzję: ${count}`,
  },
  settings: {
    title: "Opinie klientów",
    intro:
      "Oba przełączniki są na start wyłączone. Włącz je dopiero, gdy prawnik zaakceptuje teksty (zgoda, e-mail, informacja o sprawdzaniu opinii).",
    consent: {
      title: "Zgoda w kasie",
      label: "Pytaj w kasie o zgodę na e-mail z prośbą o opinię",
      text: "Klient widzi w kasie dodatkowe, niezaznaczone pole. Możesz je włączyć przed samymi opiniami: zgody zbierają się od pierwszego zamówienia, a e-maile ruszą dopiero po włączeniu opinii.",
    },
    reviews: {
      title: "Opinie w sklepie",
      label: "Opinie włączone",
      text: "Włączone: klient może ocenić dostarczone produkty, a sprawdzone opinie są na stronach produktów. Kto wyraził zgodę, dostaje jeden e-mail 7 dni po dostawie.",
      late: "Po włączeniu e-maile dostaną tylko klienci, którym 7 dni od dostawy minie później. Starsze zamówienia nie dostaną prośby.",
      off: "Wyłączone: opinie znikają ze sklepu, ale zostają w panelu i wrócą po włączeniu.",
    },
    card: {
      on: "Włączone.",
      off: "Wyłączone.",
      consentOn: "Kasa pyta o zgodę na e-mail z prośbą o opinię.",
      consentOff: "Kasa nie pyta o zgodę na e-mail.",
      open: "Ustawienia opinii",
    },
  },
};
