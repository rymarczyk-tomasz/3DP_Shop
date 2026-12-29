// "Odstąp od umowy": the public page, the page of one order and the two steps of the statement.
// TODO(owner): wording checked by a lawyer (docs/LEGAL-TODO.md, point 12).
export const withdrawalContent = {
  path: "/odstap-od-umowy",
  linkLabel: "Odstąp od umowy",
  title: "Odstąp od umowy",
  metaTitle: "Odstąp od umowy | 3DP",
  metaDescription:
    "Odstąp od umowy zawartej w sklepie 3DP przez internet, także bez konta. Podaj numer zamówienia i e-mail, a wyślemy link do oświadczenia.",
  intro:
    "Oświadczenie złożysz na stronie swojego zamówienia. Podaj jego numer i adres e-mail z zamówienia, a wyślemy link. Oświadczenie potwierdzimy e-mailem z datą i godziną.",
  account: {
    text: "Masz konto? Przycisk „Odstąp od umowy” jest też przy zamówieniu na liście:",
    link: "Moje zamówienia",
  },
  otherWays: "Możesz też wysłać oświadczenie e-mailem albo listem, własnymi słowami lub na wzorze:",
  orderPage: {
    metaTitle: "Odstąpienie od umowy | 3DP",
    back: "Wróć do zamówienia",
    unpaid: "To zamówienie nie jest jeszcze opłacone, więc wystarczy je anulować.",
  },
  review: {
    heading: "Sprawdź oświadczenie",
    statement: "Odstępuję od umowy sprzedaży następujących produktów:",
    name: "Imię i nazwisko",
    order: "Zamówienie",
    orderOf: (orderNumber: number, date: string) => `nr ${orderNumber} z ${date}`,
    reason: "Powód",
    confirmation:
      "Po potwierdzeniu wyślemy na adres e-mail z zamówienia treść oświadczenia oraz datę i godzinę jego otrzymania.",
    confirm: "Potwierdź odstąpienie od umowy",
    confirming: "Wysyłanie…",
    back: "Popraw",
  },
  late: (date: string) =>
    `Według naszych danych termin na odstąpienie minął ${date}. Oświadczenie możesz złożyć mimo to: zapiszemy je, sprawdzimy i odpowiemy e-mailem.`,
};
