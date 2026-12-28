import type { CartErrorCode, CheckoutBlocker, DiscountRejection } from "@/lib/types/cart";

const discountRejections: Record<DiscountRejection, string> = {
  unknown: "Nie znamy takiego kodu. Sprawdź pisownię.",
  inactive: "Ten kod jest nieaktywny.",
  not_started: "Ten kod jeszcze nie obowiązuje.",
  expired: "Ten kod wygasł.",
  used_up: "Limit użyć tego kodu został wyczerpany.",
  below_minimum: "Koszyk ma za niską wartość dla tego kodu.",
  no_eligible_items: "Kod nie obejmuje produktów w koszyku. Nie łączy się z promocjami.",
};

const checkoutBlockers: Record<Exclude<CheckoutBlocker, "empty">, string> = {
  sales_paused: "Usuń produkty chwilowo niedostępne, aby przejść dalej.",
  over_limit: "Zmniejsz ilość produktów ponad limit, aby przejść dalej.",
};

export const cartContent = {
  path: "/koszyk",
  meta: {
    title: "Koszyk | 3DP",
    description: "Twój koszyk w sklepie 3DP.",
  },
  heading: "Twój koszyk",
  itemCount: (count: number) => `(${count})`,
  empty: {
    heading: "Koszyk jest pusty",
    text: "Dodaj uchwyty albo organizery, a wrócą tu razem z podsumowaniem.",
    cta: "Przejdź do sklepu",
  },
  removedProducts: (names: string[]) =>
    `Usunęliśmy z koszyka produkty, których nie ma już w ofercie: ${names.join(", ")}.`,
  freeShipping: {
    reached: "Masz darmową dostawę!",
    missing: (amount: string) => `Brakuje ${amount} do darmowej dostawy`,
    byCode: "Kod daje darmową dostawę",
    progressLabel: "Postęp do darmowej dostawy",
    afterDiscount: "Liczone od kwoty po rabacie.",
  },
  line: {
    unitPrice: (price: string) => `${price} / szt.`,
    paused: "Chwilowo niedostępny – usuń, aby przejść dalej",
    overLimit: (max: number) => `Maksymalnie ${max} szt. w jednym zamówieniu`,
    remove: (name: string) => `Usuń z koszyka: ${name}`,
    decrease: (name: string) => `Zmniejsz ilość: ${name}`,
    increase: (name: string) => `Zwiększ ilość: ${name}`,
    quantity: (name: string) => `Ilość: ${name}`,
    discount: (amount: string) => `Rabat: −${amount}`,
    bundle: (amount: string) => `W zestawie: −${amount}`,
  },
  summary: {
    heading: "Podsumowanie",
    products: "Produkty",
    discount: (code: string) => `Rabat (${code})`,
    shipping: "Dostawa",
    shippingNextStep: "wybierzesz w następnym kroku",
    shippingFree: "darmowa",
    dispatch: "Wysyłka zamówienia",
    dispatchDays: (days: number) => (days <= 2 ? "24–48 h" : `do ${days} dni`),
    total: "Do zapłaty",
    checkout: "Przejdź do dostawy i płatności",
    // Below 640 px, so the button stays on one line at 360 px.
    checkoutShort: "Dostawa i płatność",
    guestNote: "Zakupy bez rejestracji",
    login: "Zaloguj się",
    loginNote: ", by zapisać zamówienie w koncie",
    checkoutBlockers,
  },
  discountCode: {
    label: "Kod rabatowy",
    apply: "Użyj",
    remove: (code: string) => `Usuń kod ${code}`,
    applied: (code: string) => `Kod ${code} jest aktywny.`,
    freeShipping: "Kod daje darmową dostawę.",
    rejected: (code: string, reason: string) => `Kod ${code}: ${reason}`,
    minimum: (amount: string) => `Kod działa od ${amount}.`,
    rejections: discountRejections,
    oneCodeNote: "Jeden kod na zamówienie. Nowy kod zastępuje poprzedni.",
  },
  added: {
    message: (count: number) => `Dodano do koszyka (${count} szt.)`,
    goToCart: "Przejdź do koszyka",
  },
  errors: {
    empty_cart: "Koszyk jest pusty.",
    invalid_input: "Nieprawidłowe dane. Odśwież stronę i spróbuj ponownie.",
    not_found: "Tego produktu nie ma już w ofercie.",
    sales_paused: "Ten produkt jest chwilowo niedostępny.",
    quantity_limit: (max: number) =>
      `Maksymalnie ${max} szt. w jednym zamówieniu. Większa ilość? Napisz do nas.`,
    rate_limited: "Zbyt wiele prób. Spróbuj ponownie za kilka minut.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie.",
  } satisfies Record<CartErrorCode, string | ((max: number) => string)>,
};
