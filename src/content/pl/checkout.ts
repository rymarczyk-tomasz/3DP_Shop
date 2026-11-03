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
  termsRequired: "Aby złożyć zamówienie, zaakceptuj regulamin.",
  privacyRequired: "Aby złożyć zamówienie, zapoznaj się z polityką prywatności.",
};

export const checkoutErrors: Record<CheckoutErrorCode, string> = {
  invalid_input: "Sprawdź zaznaczone pola formularza.",
  empty_cart: "Koszyk jest pusty.",
  sales_paused: "Część produktów jest chwilowo niedostępna. Wróć do koszyka i usuń je.",
  quantity_limit: "Ilość części produktów przekracza limit. Wróć do koszyka i ją zmniejsz.",
  shipping_unavailable: "Ta metoda dostawy jest teraz niedostępna. Wybierz inną.",
  pickup_point_not_found: "Nie znaleźliśmy tego paczkomatu. Wybierz go jeszcze raz.",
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
