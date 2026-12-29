// Order e-mails. Customer e-mails carry the order details; admin e-mails only the order number.
export const emailContent = {
  brand: "3DP",
  footer: "3DP – Design & 3D print. Wiadomość ze sklepu internetowego 3DP.",
  // The address comes from the store settings.
  contact: (address: string | null) =>
    address
      ? `Pytania? Odpowiedz na tę wiadomość albo napisz na ${address}.`
      : "Pytania? Odpowiedz na tę wiadomość.",
  orderLink: "Zobacz zamówienie",
  orderLinkHint: "Link jest ważny 90 dni. Nie przekazuj go innym osobom.",
  withdrawal: {
    text: "Możesz odstąpić od umowy na stronie sklepu:",
    link: "Odstąp od umowy",
  },
  // The texts of the contract below the order confirmation.
  documents: {
    intro:
      "Poniżej są dokumenty Twojego zamówienia w wersji obowiązującej w chwili jego złożenia. Zachowaj tę wiadomość.",
    version: (version: string, date: string) => `Wersja ${version}, obowiązuje od ${date}.`,
  },
  summary: {
    heading: "Podsumowanie",
    quantity: (quantity: number) => `× ${quantity}`,
    items: "Produkty",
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
  inquiryReply: {
    subject: (number: number) => `Odpowiedź na zapytanie ${number} – 3DP`,
    heading: (number: number) => `Odpowiedź na zapytanie ${number}`,
    copySubject: (number: number) => `[3DP] Kopia odpowiedzi: zapytanie ${number}`,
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
  refunded: {
    subject: (number: number, whole: boolean) =>
      whole
        ? `Zamówienie ${number} zwrócone – 3DP`
        : `Zwrot pieniędzy do zamówienia ${number} – 3DP`,
    heading: (number: number, whole: boolean) =>
      whole ? `Zamówienie ${number} zostało zwrócone` : `Zwrot pieniędzy do zamówienia ${number}`,
    amount: "Kwota zwrotu",
    byOperator:
      "Pieniądze wracają tą samą drogą, którą zapłacono za zamówienie. Zaksięgowanie może potrwać kilka dni roboczych.",
    byTransfer:
      "Pieniądze wysłaliśmy przelewem bankowym. Zaksięgowanie może potrwać kilka dni roboczych.",
  },
  invoice: {
    INVOICE: {
      subject: (number: string, order: number) => `Faktura ${number} do zamówienia ${order} – 3DP`,
      heading: (order: number) => `Faktura do zamówienia ${order}`,
      intro: (number: string) => `W załączniku przesyłamy fakturę ${number} w pliku PDF.`,
    },
    CORRECTION: {
      subject: (number: string, order: number) =>
        `Faktura korygująca ${number} do zamówienia ${order} – 3DP`,
      heading: (order: number) => `Faktura korygująca do zamówienia ${order}`,
      intro: (number: string) =>
        `W związku ze zwrotem przesyłamy w załączniku fakturę korygującą ${number} w pliku PDF.`,
    },
  },
  admin: {
    openOrder: "Otwórz zamówienie w panelu",
    newOrder: {
      subject: (number: number) => `[3DP] Nowe zamówienie ${number}`,
      paid: (number: number, amount: string) =>
        `Zamówienie ${number} na kwotę ${amount} jest opłacone i czeka na realizację.`,
      transfer: (number: number, amount: string) =>
        `Zamówienie ${number} na kwotę ${amount} czeka na przelew. Zacznij je po potwierdzeniu wpłaty w panelu.`,
    },
    parcelReturned: {
      subject: (number: number) => `[3DP] Paczka wraca: zamówienie ${number}`,
      body: (number: number) =>
        `Przewoźnik zwraca do Ciebie paczkę z zamówienia ${number}. Ustal z klientem, czy wysłać ją jeszcze raz, czy zwrócić pieniądze.`,
    },
    parcelStuck: {
      subject: (number: number) => `[3DP] Paczka stoi w miejscu: zamówienie ${number}`,
      body: (number: number, days: number) =>
        `Status paczki z zamówienia ${number} nie zmienił się od co najmniej ${days} dni. Sprawdź ją u przewoźnika i w razie potrzeby zgłoś reklamację.`,
    },
    invoiceProblem: {
      subject: (number: number) => `[3DP] Faktura wymaga uwagi: zamówienie ${number}`,
      body: (number: number, problem: string) => `Faktura do zamówienia ${number}. ${problem}`,
    },
    inquiry: {
      subject: (number: number) => `[3DP] Nowe zapytanie na wymiar: ${number}`,
      body: (number: number) =>
        `Klient wysłał zapytanie ${number} o projekt na zamówienie. Otwórz je w panelu, w „Zapytaniach na wymiar”.`,
    },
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
    refundProblem: {
      subject: (number: number) => `[3DP] Zwrot pieniędzy wymaga uwagi: zamówienie ${number}`,
      failed: (number: number, amount: string) =>
        `Operator płatności odrzucił zwrot ${amount} do zamówienia ${number}. Klient nie dostał pieniędzy. Sprawdź przyczynę w panelu operatora i zleć zwrot ponownie.`,
      not_sent: (number: number, amount: string) =>
        `Operator płatności od kilku prób nie odpowiada na zwrot ${amount} do zamówienia ${number}. Sklep dalej ponawia tę samą dyspozycję. Nie zlecaj zwrotu drugi raz; sprawdź, czy panel operatora działa.`,
      doubtful: (number: number, amount: string) =>
        `Nie wiadomo, czy zwrot ${amount} do zamówienia ${number} doszedł do skutku: operator najpierw nie odpowiedział, a potem odrzucił powtórzoną dyspozycję. Sprawdź zwrot w panelu operatora i zapisz wynik przy zamówieniu.`,
      paid_after_failure: (number: number, amount: string) =>
        `Zwrot ${amount} do zamówienia ${number} był zapisany jako nieudany, ale operator potwierdził, że pieniądze wyszły. Sklep zapisał go jako wykonany. Sprawdź, czy w międzyczasie nie poszedł drugi zwrot.`,
      conflict: (number: number, amount: string) =>
        `Możliwy podwójny zwrot do zamówienia ${number}: wcześniejszy zwrot, zapisany jako nieudany, jednak doszedł, a zwrot ${amount} był już zlecony. Sprawdź oba w panelu operatora i zdecyduj przy zamówieniu. Sklep nie ponowi tej dyspozycji sam.`,
    },
    duplicatePayment: {
      subject: (number: number) => `[3DP] Podwójna płatność: zamówienie ${number}`,
      body: (number: number) =>
        `Zamówienie ${number} dostało kolejną płatność, choć było już opłacone. Rozważ zwrot nadpłaty.`,
    },
  },
};
