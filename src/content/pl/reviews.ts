import type { ReviewStatus } from "@/generated/prisma/enums";
import type {
  ReviewActionError,
  ReviewRejectionReason,
  ReviewWithdrawalError,
} from "@/lib/types/reviews";
import { plural } from "./plural";

// Customer reviews, stage 17: the box at the checkout, the e-mail, the form and the product page.
// TODO(owner): wording checked by a lawyer (docs/LEGAL-TODO.md, point 15).

export const reviewsPaths = { withdrawal: "/opinie/rezygnacja" };

const reviewCount = (count: number) =>
  `${count} ${plural(count, { one: "opinia", few: "opinie", many: "opinii" })}`;

const formatAverage = (average: number) =>
  average.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const reviewsContent = {
  consent:
    "Chcę dostać e-mail z prośbą o opinię o kupionych produktach. Zgodę mogę wycofać w każdej chwili.",
  stars: (rating: number) => `Ocena: ${rating} z 5`,
  product: {
    heading: "Opinie klientów",
    average: formatAverage,
    averageLabel: (average: number, count: number) =>
      `Średnia ocena ${formatAverage(average)} z 5, ${reviewCount(count)}`,
    count: reviewCount,
    verified:
      "Opinię może wystawić tylko ktoś, kto kupił ten produkt w naszym sklepie: sprawdzamy to po zamówieniu. Pokazujemy opinie dobre i złe. Odrzucamy tylko te z wulgaryzmami, spamem, danymi osobowymi, treścią niezgodną z prawem albo nie na temat.",
    anonymous: "Klient sklepu",
    more: (count: number) => `Pokaż więcej opinii (${count})`,
    newestOnly: (count: number) => `Pokazujemy ${count} najnowszych opinii.`,
  },
  links: {
    write: "Wystaw opinię",
    view: "Twoje opinie",
    withdraw: "Nie chcę e-maila z prośbą o opinię",
  },
  orderSection: {
    title: "Opinia o produktach",
    write: "Produkty już u Ciebie? Napisz, jak się sprawdzają.",
    view: "Dziękujemy za opinię.",
    withdraw: "Przy zamówieniu wyrażono zgodę na e-mail z prośbą o opinię.",
  },
  form: {
    title: (orderNumber: number) => `Opinia: zamówienie ${orderNumber}`,
    metaTitle: "Wystaw opinię | 3DP",
    intro:
      "Oceń produkty, które chcesz. Opinia pojawi się na stronie produktu, gdy ją sprawdzimy. Potem nie da się jej zmienić.",
    rating: "Ocena",
    ratingLabels: ["bardzo słaby", "słaby", "przeciętny", "dobry", "bardzo dobry"],
    starLabel: (rating: number, label: string) => `${rating} z 5: ${label}`,
    body: "Opinia (opcjonalnie)",
    bodyHint: "Nie podawaj danych osobowych, na przykład nazwiska albo telefonu.",
    authorName: "Podpis pod opinią",
    authorNameHint: "Zobaczą go wszyscy. Wystarczy imię albo pseudonim.",
    submit: "Wyślij opinię",
    submitting: "Wysyłanie…",
    sent: "Dziękujemy! Opinia czeka na sprawdzenie.",
    backToOrder: "Wróć do zamówienia",
    closed:
      "Tego zamówienia nie można teraz ocenić. Opinię wystawisz po dostarczeniu paczki, dopóki produkt jest w sklepie.",
    change: "Chcesz zmienić albo usunąć opinię? Napisz do nas.",
    errors: {
      nameRequired: "Podaj podpis, na przykład samo imię.",
      nameTooLong: (max: number) => `Podpis może mieć najwyżej ${max} znaków.`,
      name: "Podpis zaczyna się od litery i ma tylko litery, cyfry, spacje, kropki i myślniki.",
      bodyTooLong: (max: number) => `Opinia może mieć najwyżej ${max} znaków.`,
      ratingMissing: "Wybierz też ocenę w gwiazdkach.",
      nothingRated: "Oceń co najmniej jeden produkt.",
    },
  },
  statuses: {
    PENDING: "Czeka na sprawdzenie",
    APPROVED: "Opublikowana",
    REJECTED: "Nieopublikowana",
  } satisfies Record<ReviewStatus, string>,
  // Shown to the customer and in the panel.
  rejectionReasons: {
    profanity: "wulgaryzmy lub obraźliwa treść",
    spam: "spam lub reklama",
    personal_data: "dane osobowe",
    off_topic: "nie dotyczy produktu",
    unlawful: "treść niezgodna z prawem",
    customer_request: "na prośbę autora",
  } satisfies Record<ReviewRejectionReason, string>,
  rejectionReason: (reason: string) => `Powód: ${reason}.`,
  errors: {
    invalid_input: "Sprawdź zaznaczone pola.",
    not_found: "Nie znaleźliśmy tego produktu w zamówieniu. Odśwież stronę.",
    rate_limited: "Za dużo prób w krótkim czasie. Spróbuj ponownie później.",
    unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
    reviews_closed: "Tego zamówienia nie można teraz ocenić.",
    already_reviewed: "Te produkty mają już Twoją opinię. Odśwież stronę.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie.",
  } satisfies Record<ReviewActionError, string>,
  withdrawal: {
    title: "Rezygnacja z e-maila o opinię",
    metaTitle: "Rezygnacja z e-maila o opinię | 3DP",
    oneOrder:
      "Kliknij przycisk, a nie wyślemy prośby o opinię o tym zamówieniu. Wiadomości o samym zamówieniu będą przychodzić dalej.",
    allOrders:
      "Kliknij przycisk, a nie wyślemy już prośby o opinię o żadnym z Twoich dotychczasowych zamówień. Wiadomości o samych zamówieniach będą przychodzić dalej.",
    submit: "Nie chcę prośby o opinię",
    pending: "Zapisywanie…",
    done: "Gotowe. Nie wyślemy już prośby o opinię.",
    backToShop: "Wróć do sklepu",
    errors: {
      invalid_token: "Ten link jest niepełny. Skopiuj go z e-maila w całości.",
      rate_limited: "Za dużo prób w krótkim czasie. Spróbuj ponownie później.",
      server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
    } satisfies Record<ReviewWithdrawalError, string>,
  },
  email: {
    subject: (orderNumber: number) => `Jak sprawdza się zakup? Zamówienie ${orderNumber} – 3DP`,
    preview: "Oceń produkty z zamówienia.",
    heading: "Jak sprawdza się zakup?",
    text: (orderNumber: number) =>
      `Niedawno dotarło do Ciebie zamówienie ${orderNumber}. Napisz, co myślisz o produktach. Każda opinia, dobra i zła, pomaga innym w wyborze.`,
    button: "Wystaw opinię",
    linkHint: "Link prowadzi do Twojego zamówienia. Nie przekazuj go innym osobom.",
    why: "Dostajesz tę wiadomość, bo przy zamówieniu wyrażono zgodę na prośbę o opinię. Wysyłamy ją raz do każdego zamówienia.",
    withdraw: "Nie chcę takich wiadomości",
  },
};
