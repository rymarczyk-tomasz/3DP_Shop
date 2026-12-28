// Order e-mails. Customer e-mails carry the order details; admin e-mails only the order number.
export const emailContent = {
  brand: "3DP",
  footer: "3DP – Design & 3D print. Ta wiadomość dotyczy Twojego zamówienia w sklepie 3DP.",
  // TODO(owner): contact e-mail shown in every e-mail footer.
  contact: "Pytania? Odpowiedz na tę wiadomość albo napisz na [E-MAIL].",
  orderLink: "Zobacz zamówienie",
  orderLinkHint: "Link jest ważny 90 dni. Nie przekazuj go innym osobom.",
  summary: {
    heading: "Podsumowanie",
    quantity: (quantity: number) => `× ${quantity}`,
    items: "Produkty",
    discount: (code: string | null) => (code ? `Rabat (${code})` : "Rabat"),
    shipping: "Dostawa",
    free: "0,00 zł",
    total: "Do zapłaty",
  },
  delivery: {
    heading: "Dostawa",
    pickupPoint: (name: string, address: string) => `${name}, ${address}`,
  },
  dispatch: (days: number) =>
    days <= 2
      ? "Wysyłka w ciągu 24–48 h od zaksięgowania płatności."
      : `Wysyłka w ciągu ${days} dni od zaksięgowania płatności.`,
  bankTransfer: {
    heading: "Dane do przelewu",
    recipient: "Odbiorca",
    account: "Numer konta",
    bank: "Bank",
    title: "Tytuł przelewu",
    amount: "Kwota",
    deadline: (date: string) => `Prosimy o wpłatę do ${date}. Potem zamówienie zostanie anulowane.`,
    missing: "Dane do przelewu prześlemy w osobnej wiadomości.",
  },
  onlinePayment: (date: string) =>
    `Jeśli płatność nie została dokończona, zapłać na stronie zamówienia do ${date}.`,
  placed: {
    subject: (number: number) => `Potwierdzenie zamówienia ${number} – 3DP`,
    heading: (number: number) => `Dziękujemy za zamówienie ${number}`,
    intro: (name: string) => `Cześć ${name}, otrzymaliśmy Twoje zamówienie.`,
  },
  paid: {
    subject: (number: number) => `Zamówienie ${number} opłacone – 3DP`,
    heading: (number: number) => `Zamówienie ${number} jest opłacone`,
    intro: "Dziękujemy, płatność dotarła. Zaczynamy realizację.",
  },
  inProgress: {
    subject: (number: number) => `Zamówienie ${number} w realizacji – 3DP`,
    heading: (number: number) => `Zamówienie ${number} jest w realizacji`,
    intro:
      "Zaczęliśmy przygotowywać Twoje produkty. Napiszemy ponownie, gdy paczka zostanie nadana.",
  },
  message: {
    subject: (number: number) => `Wiadomość w sprawie zamówienia ${number} – 3DP`,
    heading: (number: number) => `Wiadomość w sprawie zamówienia ${number}`,
    copySubject: (number: number) => `[3DP] Kopia wiadomości do klienta: zamówienie ${number}`,
  },
  cancelled: {
    subject: (number: number) => `Zamówienie ${number} anulowane – 3DP`,
    heading: (number: number) => `Zamówienie ${number} zostało anulowane`,
    // Says nothing about the reason: the deadline passed, or the owner cancelled the order.
    intro: "To zamówienie nie będzie realizowane.",
    paidAnyway:
      "Jeśli płatność jednak została wysłana, nic nie musisz robić: po jej zaksięgowaniu przywrócimy zamówienie.",
  },
  shipped: {
    subject: (number: number) => `Zamówienie ${number} wysłane – 3DP`,
    heading: (number: number) => `Zamówienie ${number} jest w drodze`,
    intro: "Paczka została nadana.",
    trackingNumber: "Numer przesyłki",
    track: "Śledź przesyłkę",
  },
  admin: {
    latePayment: {
      subject: (number: number) => `[3DP] Spóźniona płatność: zamówienie ${number}`,
      body: (number: number) =>
        `Zamówienie ${number} zostało opłacone po anulowaniu. Wróciło do statusu „Opłacone”, a użycie kodu rabatowego zostało przywrócone. Sprawdź, czy można je zrealizować.`,
    },
    amountMismatch: {
      subject: (number: number) => `[3DP] Niezgodna kwota płatności: zamówienie ${number}`,
      body: (number: number) =>
        `Płatność za zamówienie ${number} ma inną kwotę albo walutę niż zamówienie. Status się nie zmienił. Sprawdź płatność u operatora.`,
    },
    unrecordedParcel: {
      subject: (number: number) => `[3DP] Dodatkowa paczka: zamówienie ${number}`,
      body: (number: number, parcel: string) =>
        `W systemie wysyłkowym powstała paczka (${parcel}), której zamówienie ${number} nie obejmuje, bo w tym czasie dostało inną przesyłkę albo zmieniło status. Sprawdź ją w panelu systemu wysyłkowego i anuluj, jeśli nie jest potrzebna.`,
    },
    duplicatePayment: {
      subject: (number: number) => `[3DP] Podwójna płatność: zamówienie ${number}`,
      body: (number: number) =>
        `Zamówienie ${number} dostało kolejną płatność, choć było już opłacone. Rozważ zwrot nadpłaty.`,
    },
  },
};
