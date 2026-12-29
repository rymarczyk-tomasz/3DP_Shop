// Returns and complaints (stage 8b-2): the account, the guest order page and the e-mails.
// TODO(owner): wording checked by a lawyer (docs/LEGAL-TODO.md, point 12).

export const returnsContent = {
  types: {
    WITHDRAWAL: "Odstąpienie od umowy (zwrot)",
    COMPLAINT: "Reklamacja",
  },
  // The page of one statement.
  pageHeadings: {
    WITHDRAWAL: (orderNumber: number) => `Odstąpienie od umowy: zamówienie ${orderNumber}`,
    COMPLAINT: (orderNumber: number) => `Reklamacja: zamówienie ${orderNumber}`,
  },
  typeShort: { WITHDRAWAL: "Zwrot", COMPLAINT: "Reklamacja" },
  statuses: {
    NEW: "Przyjęte",
    ACCEPTED: "Uznane",
    REJECTED: "Odrzucone",
    REFUNDED: "Rozliczone",
  },
  number: (number: number) => `Zgłoszenie #${number}`,
  form: {
    typeLegend: "Czego dotyczy zgłoszenie?",
    withdrawalHint:
      "Masz 14 dni od otrzymania paczki na odstąpienie od umowy bez podania przyczyny. Zwrot pieniędzy obejmuje cenę produktów i najtańszą dostawę.",
    complaintHint: "Opisz wadę produktu. Odpowiemy e-mailem i podpowiemy, co dalej.",
    itemsLegend: "Produkty",
    quantity: (name: string) => `Ilość do zgłoszenia: ${name}`,
    ordered: (count: number) => `zamówiono ${count} szt.`,
    nothingLeft: "już zgłoszone",
    reasonWithdrawal: "Powód (opcjonalnie)",
    reasonComplaint: "Opis wady",
    // A withdrawal is confirmed in the next step (src/content/pl/withdrawal.ts).
    next: "Dalej",
    pieces: (count: number) => `${count} szt.`,
    submit: "Wyślij zgłoszenie",
    submitting: "Wysyłanie…",
    deadline: (date: string) => `Termin na to zgłoszenie: ${date}.`,
    closed: {
      status:
        "Tego zamówienia nie można teraz zgłosić: nie jest opłacone albo zostało już rozliczone.",
      expired: "Termin na ten rodzaj zgłoszenia minął.",
    },
    nothingToReport: "Wszystkie produkty z tego zamówienia są już zgłoszone.",
    sent: (number: number) =>
      `Dziękujemy. Przyjęliśmy zgłoszenie #${number}. Potwierdzenie wysłaliśmy e-mailem.`,
  },
  // A guest gets a new link from src/content/pl/order-link.ts.
  afterLinkExpires: "Link do zamówienia jest ważny 90 dni. Nowy wyślemy Ci w każdej chwili:",
  errors: {
    invalid_input: "Sprawdź zaznaczone pola.",
    not_found: "Nie znaleźliśmy tego zamówienia.",
    window_closed: "Termin na to zgłoszenie minął albo zamówienie nie może być zgłoszone.",
    too_many: "Zgłaszasz więcej sztuk, niż zostało do zgłoszenia. Odśwież stronę.",
    unknown_item: "Ten produkt nie należy do zamówienia. Odśwież stronę.",
    already_recorded:
      "To zgłoszenie już zapisaliśmy w poprzedniej wersji, potwierdzenie jest w Twojej poczcie. Aby zgłosić coś jeszcze, odśwież stronę.",
    rate_limited: "Za dużo zgłoszeń w krótkim czasie. Spróbuj ponownie jutro albo napisz do nas.",
    unauthorized: "Sesja wygasła. Zaloguj się ponownie.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie.",
  },
  validation: {
    items: "Wybierz co najmniej jeden produkt.",
    complaintReason: "Opisz wadę (co najmniej 10 znaków).",
    reasonTooLong: "Opis może mieć najwyżej 2000 znaków.",
  },
  account: {
    metaTitle: "Zwroty i reklamacje | 3DP",
    heading: "Zwroty i reklamacje",
    empty: "Nie masz zgłoszeń. Zwrot albo reklamację zgłosisz z karty zamówienia.",
    newMetaTitle: "Nowe zgłoszenie | 3DP",
    newHeading: (orderNumber: number) => `Zgłoszenie do zamówienia #${orderNumber}`,
    order: (orderNumber: number) => `Zamówienie #${orderNumber}`,
    date: "Data",
    status: "Status",
    back: "Wróć do zgłoszeń",
    withdraw: "Odstąp od umowy",
    complain: "Zgłoś reklamację",
  },
  orderPage: {
    heading: "Zwrot lub reklamacja",
    intro: "Oświadczenie albo reklamację złożysz bez zakładania konta.",
    complaintMetaTitle: "Reklamacja | 3DP",
  },
  email: {
    subject: (number: number, orderNumber: number) =>
      `Potwierdzenie zgłoszenia #${number} do zamówienia ${orderNumber} – 3DP`,
    heading: (number: number) => `Przyjęliśmy zgłoszenie #${number}`,
    intro: (type: string, orderNumber: number, date: string) =>
      `${type} do zamówienia ${orderNumber}, złożone ${date}. To potwierdzenie otrzymania zgłoszenia.`,
    items: "Zgłoszone produkty",
    reason: "Opis",
    next: "Odpowiemy e-mailem i napiszemy, co dalej. Nie odsyłaj paczki, zanim nie podamy adresu zwrotu.",
    // The statement of a withdrawal, as the customer confirmed it.
    statement: {
      heading: "Treść oświadczenia",
      receivedAt: "Data i godzina otrzymania",
    },
    afterLinkExpires:
      "Link do zamówienia jest ważny 90 dni. Nowy wyślemy na Twoją prośbę ze strony „Znajdź zamówienie” w sklepie.",
    decision: {
      subject: (number: number, orderNumber: number) =>
        `Odpowiedź na zgłoszenie #${number} do zamówienia ${orderNumber} – 3DP`,
      heading: (number: number, accepted: boolean) =>
        accepted ? `Zgłoszenie #${number} uznane` : `Zgłoszenie #${number} odrzucone`,
      intro: (type: string, orderNumber: number) => `${type} do zamówienia ${orderNumber}.`,
    },
    admin: {
      subject: (number: number, orderNumber: number, type: string) =>
        `[3DP] ${type}: zgłoszenie #${number}, zamówienie ${orderNumber}`,
      body: (number: number, orderNumber: number, type: string) =>
        `Nowe zgłoszenie #${number} (${type}) do zamówienia ${orderNumber}. Szczegóły w panelu admina.`,
    },
  },
} as const;
