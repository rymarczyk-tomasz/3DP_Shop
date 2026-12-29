import type { OrderLinkError, OrderLinkPurpose } from "@/lib/types/orders";

// A guest asks for the link to an order: /znajdz-zamowienie and /odstap-od-umowy. The answer is
// the same whether the order exists or not.
export const orderLinkContent = {
  path: "/znajdz-zamowienie",
  linkLabel: "Znajdź zamówienie",
  title: "Znajdź zamówienie",
  metaTitle: "Znajdź zamówienie | 3DP",
  metaDescription:
    "Nie masz linku do zamówienia? Podaj jego numer i adres e-mail, a wyślemy link jeszcze raz.",
  intro:
    "Podaj numer zamówienia i adres e-mail użyty przy zakupie. Wyślemy na ten adres link do zamówienia.",
  form: {
    orderNumber: "Numer zamówienia",
    orderNumberHint: "Znajdziesz go w temacie wiadomości z potwierdzeniem zamówienia.",
    email: "E-mail z zamówienia",
    submit: "Wyślij link",
    submitting: "Wysyłanie…",
    sent: "Jeśli mamy takie zamówienie z tym adresem e-mail, link do niego jest już w drodze. Sprawdź też folder ze spamem. Gdy nic nie przyjdzie, sprawdź numer i adres albo napisz do nas.",
  },
  errors: {
    invalid_input: "Podaj numer zamówienia i adres e-mail.",
    rate_limited: "Za dużo prób w krótkim czasie. Spróbuj ponownie później albo napisz do nas.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
  } satisfies Record<OrderLinkError, string>,
  validation: {
    orderNumber: "Podaj numer zamówienia, same cyfry.",
  },
  // The 404 of an order link.
  expired: {
    title: "Ten link nie działa",
    text: "Link do zamówienia jest niepełny albo minęło 90 dni, przez które był ważny. Wyślemy Ci nowy.",
  },
  email: {
    subject: (number: number) => `Link do zamówienia ${number} – 3DP`,
    heading: (number: number) => `Zamówienie ${number}`,
    intro: {
      order: "Oto link do Twojego zamówienia.",
      withdrawal: "Oto link do strony, na której odstąpisz od umowy.",
    } satisfies Record<OrderLinkPurpose, string>,
    validUntil: (date: string) => `Link jest ważny do ${date}. Nie przekazuj go innym osobom.`,
    notYou: "To nie Ty prosisz o link? Zignoruj tę wiadomość.",
  },
};
