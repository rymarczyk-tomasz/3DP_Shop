import { ShippingCarrier } from "@/generated/prisma/enums";
import type { CheckoutPaymentMethod } from "@/lib/payments/payment-methods";
import type { ShippingActionRefusal } from "@/lib/types/admin-shipping";
import { adminFailures } from "./admin";

// /admin/wysylka, stage 12b: delivery, payments and the sender of parcels. The integrations have
// their texts in integrations.ts.

export const shippingActionErrors: Record<
  keyof typeof adminFailures | ShippingActionRefusal,
  string
> = {
  ...adminFailures,
  settings_changed:
    "Te ustawienia zmieniono w międzyczasie, na przykład w innej karcie. Wczytaj zapisaną wersję i wprowadź zmiany jeszcze raz.",
  point_not_found: "Nie ma takiego paczkomatu. Sprawdź kod, np. na stronie InPost.",
};

export const carrierNames: Record<ShippingCarrier, string> = {
  [ShippingCarrier.INPOST_LOCKER]: "InPost Paczkomat",
  [ShippingCarrier.INPOST_COURIER]: "Kurier InPost",
  [ShippingCarrier.DPD]: "Kurier DPD",
};

const payments: Record<CheckoutPaymentMethod, string> = {
  BLIK: "BLIK",
  ONLINE: "Płatność online",
  BANK_TRANSFER: "Przelew tradycyjny",
};

export const shippingFormContent = {
  title: "Wysyłka i płatności",
  methods: {
    title: "Metody dostawy",
    intro:
      "Kolejność jest taka sama jak w kasie. Zmiana ceny nie dotyczy złożonych zamówień, a klient, który jest właśnie w kasie, zobaczy nową kwotę przed zamówieniem.",
    // In a group named after the carrier.
    active: "Włączona",
    earlier: (carrier: string) => `Przesuń wyżej: ${carrier}`,
    later: (carrier: string) => `Przesuń niżej: ${carrier}`,
    name: "Nazwa w sklepie",
    description: "Opis (opcjonalnie)",
    price: "Cena brutto (zł)",
  },
  delivery: {
    title: "Darmowa dostawa i czas wysyłki",
    threshold: "Darmowa dostawa od (zł)",
    thresholdHint: "Liczona po rabatach. Puste pole: bez darmowej dostawy.",
    dispatchTime: "Czas wysyłki w pasku nad nagłówkiem",
    dispatchTimeHint:
      "Np. „24–48\u00a0h”: sklep pokaże „Wysyłka w 24–48\u00a0h”. Przy gotowych produktach i w zamówieniach jest zawsze 24–48\u00a0h, więc wpisz ten sam czas. Puste pole: pasek nic o tym nie mówi.",
  },
  payments: {
    title: "Metody płatności",
    names: payments,
    noAccount: "Przelew pojawi się w kasie dopiero, gdy w sklepie będzie zapisany numer konta.",
    unsupported: (method: string) => `${method}: operator płatności nie obsługuje tej metody.`,
  },
  closed: {
    shipping:
      "Klienci nie mogą teraz składać zamówień: potrzebna jest co najmniej jedna włączona metoda dostawy, którą ma konto w Furgonetce.",
    payment:
      "Klienci nie mogą teraz składać zamówień: potrzebna jest co najmniej jedna działająca metoda płatności.",
  },
  sender: {
    title: "Nadawca i nadawanie paczek",
    back: "Wysyłka i płatności",
    ready: "Dane nadawcy są uzupełnione.",
    missing: "Brak danych nadawcy. Bez nich panel nie nada paczki.",
    open: "Dane nadawcy",
    addressTitle: "Nadawca na etykiecie",
    company: "Nazwa firmy",
    name: "Imię i nazwisko",
    nameHint: "Bez cyfr: nie przyjmuje ich system wysyłkowy.",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
    phone: "Telefon",
    email: "E-mail",
    dispatchTitle: "Nadawanie",
    lockerDispatch: "Paczki do paczkomatów",
    dropOff: "Nadaję w paczkomacie",
    courierPickup: "Odbiera kurier",
    point: "Kod paczkomatu nadania",
    pointHint: "Np. WAW01A.",
    courierNote: "Kuriera po paczki zamawiasz w panelu Furgonetki.",
    label: "Format etykiety",
    a6: "A6 (drukarka etykiet)",
    a4: "A4 (zwykła drukarka)",
  },
  errors: {
    name: "Wpisz nazwę metody.",
    price: "Podaj kwotę do 1000 zł, np. 15,99.",
    company: "Podaj nazwę firmy, od 2 do 80 znaków.",
    person: "Podaj imię i nazwisko bez cyfr, od 2 do 80 znaków.",
  },
};
