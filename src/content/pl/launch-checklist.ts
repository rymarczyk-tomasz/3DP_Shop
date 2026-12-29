import type { LaunchItemId } from "@/lib/types/launch-checklist";

// "Zanim otworzysz sklep" on the dashboard, stage 14d.

type ItemText = { title: string; text?: string };

const items: Record<LaunchItemId, ItemText> = {
  company: { title: "Wpisz dane firmy", text: "Stopka, strona Kontakt i regulamin." },
  contact: { title: "Wpisz e-mail dla klientów" },
  producer: {
    title: "Wpisz dane producenta (GPSR)",
    text: "Muszą być na stronie każdego produktu.",
  },
  notifications: {
    title: "Wpisz adres powiadomień",
    text: "Na niego przychodzą e-maile o nowych zamówieniach i awariach.",
  },
  terms: { title: "Opublikuj regulamin", text: "Klienci widzą teraz niepełny szablon." },
  privacy: {
    title: "Opublikuj politykę prywatności",
    text: "Klienci widzą teraz niepełny szablon.",
  },
  returns: {
    title: "Opublikuj stronę „Zwroty i reklamacje”",
    text: "Klienci widzą teraz niepełny szablon.",
  },
  deliveryPage: {
    title: "Opublikuj stronę „Dostawa i płatności”",
    text: "Klienci widzą teraz niepełny szablon.",
  },
  cookies: {
    title: "Opublikuj politykę cookies",
    text: "Klienci widzą teraz niepełny szablon.",
  },
  bankAccount: {
    title: "Wpisz konto do przelewów",
    text: "Bez prawdziwego numeru konta klienci nie zapłacą przelewem.",
  },
  payments: {
    title: "Podłącz Przelewy24",
    text: "Klucze wpisuje osoba, która opiekuje się serwerem. Tutaj sprawdzisz połączenie.",
  },
  delivery: { title: "Ustaw ceny dostawy", text: "Włącz co najmniej jedną metodę dostawy." },
  furgonetka: { title: "Połącz konto Furgonetki", text: "Bez niej nie nadasz paczek z panelu." },
  sender: { title: "Wpisz dane nadawcy", text: "Trafiają na etykiety paczek." },
  products: { title: "Dodaj swój pierwszy produkt" },
  sampleProducts: {
    title: "Usuń przykładowe produkty",
    text: "Klienci mogą je teraz kupić. Możesz też wpisać w nich własne opisy.",
  },
  photos: { title: "Dodaj zdjęcia produktów" },
  safety: {
    title: "Uzupełnij informacje o bezpieczeństwie produktów",
    text: "Ostrzeżenia albo sposób używania i montażu.",
  },
  sampleRating: {
    title: "Zmień przykładową ocenę z Allegro",
    text: "Strona główna pokazuje wymyśloną ocenę. Wpisz prawdziwą albo wyczyść oba pola.",
  },
  sampleAnswers: {
    title: "Zmień przykładowe odpowiedzi w kategoriach",
    text: "Strony kategorii mają odpowiedzi zaczynające się od słów „Przykładowa odpowiedź”.",
  },
  sampleCodes: {
    title: "Sprawdź przykładowe kody rabatowe",
    text: "Kody z danych testowych działają w kasie. Wyłącz te, których nie chcesz.",
  },
  invoices: {
    title: "Podłącz Fakturownię",
    text: "Bez niej faktury wystawiasz sam, poza sklepem.",
  },
  opening: {
    title: "Otwórz sklep dla klientów",
    text: "Klienci widzą teraz stronę „Sklep jest zamknięty”, a Ty cały sklep. Otwiera go osoba, która opiekuje się serwerem.",
  },
};

export const launchContent = {
  heading: "Zanim otworzysz sklep",
  progress: (done: number, total: number) => `Zrobione ${done} z ${total}`,
  intro: "Ta lista zniknie sama, gdy zrobisz wszystko, co jest wymagane.",
  optional: "opcjonalnie",
  more: (count: number) => `i jeszcze ${count}`,
  items,
};
