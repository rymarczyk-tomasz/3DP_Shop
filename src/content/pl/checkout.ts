import type { CheckoutErrorCode } from "@/lib/types/checkout";

// Validation messages shared by the checkout form (stage 6b) and the server.
export const checkoutValidation = {
  nameRequired: "Podaj imię i nazwisko.",
  nameTooLong: "Imię i nazwisko może mieć najwyżej 100 znaków.",
  email: "Podaj poprawny adres e-mail.",
  phone: "Podaj polski numer telefonu, 9 cyfr. Kurier i InPost wyślą na niego SMS.",
  pickupPoint: "Wybierz paczkomat.",
  street: "Podaj ulicę i numer.",
  postalCode: "Podaj kod pocztowy w formacie 00-000.",
  city: "Podaj miejscowość.",
  blikCode: "Kod BLIK ma 6 cyfr.",
  nip: "Ten NIP jest niepoprawny. Sprawdź cyfry.",
  companyName: "Podaj nazwę firmy.",
  // One checkbox covers both, so both messages say the same.
  termsRequired:
    "Aby złożyć zamówienie, zaakceptuj regulamin i potwierdź zapoznanie się z polityką prywatności.",
  privacyRequired:
    "Aby złożyć zamówienie, zaakceptuj regulamin i potwierdź zapoznanie się z polityką prywatności.",
};

export const checkoutErrors: Record<CheckoutErrorCode, string> = {
  invalid_input: "Sprawdź zaznaczone pola formularza.",
  empty_cart:
    "Koszyk jest pusty. Jeśli zamówienie zostało już złożone, potwierdzenie jest w Twojej skrzynce e-mail.",
  sales_paused: "Część produktów jest chwilowo niedostępna. Wróć do koszyka i usuń je.",
  total_changed:
    "Kwota zamówienia właśnie się zmieniła, więc jeszcze nic nie zamówiliśmy. Sprawdź podsumowanie i kliknij ponownie.",
  terms_changed:
    "Regulamin albo polityka prywatności właśnie się zmieniły, więc jeszcze nic nie zamówiliśmy. Przeczytaj nową wersję, zaznacz zgodę i kliknij ponownie.",
  quantity_limit: "Ilość części produktów przekracza limit. Wróć do koszyka i ją zmniejsz.",
  shipping_unavailable: "Ta metoda dostawy jest teraz niedostępna. Wybierz inną.",
  pickup_point_not_found: "Nie znaleźliśmy tego paczkomatu. Wybierz go jeszcze raz.",
  pickup_points_unavailable:
    "Nie możemy teraz potwierdzić paczkomatu, więc jeszcze nic nie zamówiliśmy. Wybierz inną dostawę albo spróbuj ponownie za chwilę.",
  payment_unavailable: "Ta metoda płatności jest teraz niedostępna. Wybierz inną.",
  discount_rejected:
    "Kod rabatowy nie może być użyty w tym zamówieniu. Usuń go w koszyku i spróbuj ponownie.",
  rate_limited: "Za dużo prób w krótkim czasie. Odczekaj kilka minut i spróbuj ponownie.",
  server_error: "Nie udało się złożyć zamówienia. Spróbuj ponownie za chwilę.",
};

// Why a discount code fails at checkout, beyond the reasons the cart already shows.
export const checkoutDiscountRejections = {
  first_order_only: "Ten kod działa tylko przy pierwszym zamówieniu.",
  customer_limit: "Ten kod został już wykorzystany na ten adres e-mail.",
};

export const paymentStartErrors = {
  invalid_blik: "Kod BLIK jest niepoprawny albo wygasł. Wygeneruj nowy w aplikacji banku.",
  declined: "Płatność została odrzucona. Spróbuj ponownie albo wybierz inną metodę.",
  provider_error: "Operator płatności nie odpowiada. Spróbuj ponownie za chwilę.",
};

export const checkoutContent = {
  path: "/kasa",
  meta: { title: "Kasa | 3DP", description: "Dostawa i płatność za zamówienie w sklepie 3DP." },
  heading: "Dostawa i płatność",
  formLabel: "Formularz zamówienia",
  // Every delivery or every payment method is switched off or cannot be used now.
  closed: {
    text: "Chwilowo nie przyjmujemy zamówień. Twój koszyk zostaje zapisany, wróć do niego później.",
    contact: "Możesz też napisać lub zadzwonić:",
    back: "Wróć do koszyka",
  },
  saved: {
    address: "Zapisany adres",
    pickupPoint: "Zapisany paczkomat",
    company: "Zapisane dane firmy",
    choose: "Wybierz…",
    saveAddress: "Zapisz adres w moim koncie",
    savePickupPoint: "Zapisz paczkomat w moim koncie",
    saveCompany: "Zapisz dane firmy w moim koncie",
  },
  contact: {
    heading: "1. Dane kontaktowe",
    name: "Imię i nazwisko",
    email: "E-mail",
    emailHint: "Wyślemy na niego potwierdzenie i link do zamówienia.",
    phone: "Telefon",
    phoneHint: "Do SMS od kuriera albo z paczkomatu.",
  },
  delivery: {
    heading: "2. Dostawa",
    free: "0,00 zł",
    // The broker does not answer, so a locker cannot be confirmed.
    lockersUnavailable:
      "Chwilowo niedostępny: nie możemy potwierdzić paczkomatu. Wybierz kuriera albo wróć za chwilę.",
    pickupPoint: "Paczkomat",
    pickupPointNone: "nie wybrano",
    choosePoint: "Wybierz paczkomat",
    changePoint: "Zmień paczkomat",
    // With the broker's map the list becomes the second way to choose.
    mapButton: "Wybierz na mapie",
    listButton: "Szukaj na liście",
    // Shown before the click, because from then on the browser talks to the map's service.
    mapNotice: "Mapę wczytamy z serwisu furgonetka.pl dopiero po kliknięciu.",
    mapLoading: "Wczytujemy mapę…",
    mapChecking: "Sprawdzamy paczkomat…",
    mapError: "Nie udało się wczytać mapy. Wybierz paczkomat z listy.",
    mapNotLocker: "Ten punkt to nie paczkomat. Wybierz paczkomat na mapie albo z listy.",
    mapCheckError: "Nie udało się sprawdzić paczkomatu. Spróbuj ponownie albo wybierz go z listy.",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
  },
  pickupDialog: {
    title: "Wybierz paczkomat",
    description: "Wpisz miasto, kod pocztowy albo ulicę.",
    search: "Szukaj paczkomatu",
    loading: "Szukamy…",
    empty: "Nie znaleźliśmy paczkomatów. Spróbuj innej frazy.",
    error: "Nie udało się pobrać paczkomatów. Spróbuj ponownie.",
    select: (name: string) => `Wybierz ${name}`,
  },
  // Opening hours of a pickup point, from the broker's weekly schedule.
  pickupHours: {
    allDay: "24/7",
    daily: (hours: string) => `codziennie ${hours}`,
    weekdays: "pn.–pt.",
    saturday: "sob.",
    sunday: "niedz.",
    closed: "nieczynne",
  },
  payment: {
    heading: "3. Płatność",
    blik: { label: "BLIK", description: "Kod z aplikacji banku" },
    online: { label: "Płatność online", description: "Szybki przelew lub karta" },
    transfer: { label: "Przelew tradycyjny", description: "Wysyłka po zaksięgowaniu wpłaty" },
    blikCode: "Kod BLIK",
    blikHint: "Po kliknięciu „Zamawiam i płacę” potwierdź płatność w aplikacji banku.",
  },
  invoice: {
    heading: "4. Faktura",
    toggle: "Chcę fakturę VAT na firmę",
    nip: "NIP",
    companyName: "Nazwa firmy",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
  },
  summary: {
    heading: "Twoje zamówienie",
    quantity: (quantity: number) => `× ${quantity}`,
    products: "Produkty",
    discount: (code: string) => `Kod ${code}`,
    shipping: "Dostawa",
    dispatch: "Wysyłka",
    dispatchDays: (days: number) => (days <= 2 ? "24–48 h" : `do ${days} dni`),
    total: "Do zapłaty",
    // TODO(owner): wording checked by a lawyer (docs/LEGAL-TODO.md, point 12).
    consentBefore: "Akceptuję ",
    terms: "regulamin",
    consentMiddle: " i zapoznałem/am się z ",
    privacy: "polityką prywatności",
    newsletter: "Chcę otrzymywać informacje o nowościach i promocjach (newsletter).",
    submit: "Zamawiam i płacę",
    submitting: "Składamy zamówienie…",
    backToCart: "Wróć do koszyka",
    totalLabel: "Do zapłaty:",
  },
};
