import { adminFormContent } from "./admin-form";

// /admin/poradnik/nowy and /admin/poradnik/[id], stage 14b.

export const articleFormContent = {
  addTitle: "Dodaj artykuł",
  editTitle: "Edytuj artykuł",
  back: "Poradnik",
  add: "Dodaj artykuł",
  added: "Dodano artykuł.",
  text: {
    title: "Artykuł",
    name: "Tytuł",
    lead: "Wstęp",
    leadHint: "2–3 zdania pod tytułem, na liście artykułów i w kanale RSS.",
    body: "Treść",
    bodyHint:
      "Nagłówki tworzą spis treści. Miejsca do uzupełnienia oznaczaj słowem TODO: artykułu z takim dopiskiem nie da się opublikować.",
  },
  visibility: {
    title: "Publikacja",
    published: "Opublikowany",
    note: "Szkic widać tylko w panelu. Nie ma go w sklepie, w mapie strony ani w kanale RSS.",
  },
  details: {
    title: "Autor i tematy",
    author: "Autor",
    authorHint: "Imię i nazwisko albo nazwa sklepu.",
    topics: "Tematy",
    topicsHint: "Po przecinku, na przykład „Szafa na broń, Magazynki”. Służą do filtrowania listy.",
  },
  cover: {
    title: "Okładka",
    label: "Zdjęcie okładki",
    hint: "Pokazuje się nad tekstem, na liście i przy udostępnianiu linku. Najlepiej poziome, od 1200 px szerokości.",
    none: "Bez okładki.",
    alt: "Opis zdjęcia",
    altHint: "Co widać na zdjęciu, dla osób niewidomych i dla Google.",
    upload: {
      add: "Dodaj okładkę",
      limits: "JPG, PNG lub WebP, do 10 MB.",
      overLimit: "Artykuł może mieć jedną okładkę.",
    },
    replace: "Zmień okładkę",
    remove: "Usuń okładkę",
  },
  products: {
    title: "Produkty z artykułu",
    label: "Produkty",
    hint: "Pokazują się pod tekstem. Artykuł pojawi się też na stronach ich kategorii.",
    empty: "Sklep nie ma jeszcze produktów.",
  },
  seo: { emptyTitle: "tytuł artykułu", emptyDescription: "początek wstępu" },
  errors: {
    ...adminFormContent.errors,
    name: "Podaj tytuł.",
    lead: "Napisz wstęp.",
    author: "Podaj autora.",
    coverAlt: "Opisz zdjęcie okładki.",
    tooManyTopics: (max: number) => `Artykuł może mieć najwyżej ${max} tematów.`,
    longTopic: (max: number) => `Jeden temat może mieć najwyżej ${max} znaków.`,
    tooManyProducts: (max: number) => `Wybierz najwyżej ${max} produktów.`,
    notReady: {
      empty: "Artykuł bez treści nie może być opublikowany.",
      note: "Uzupełnij miejsca oznaczone TODO albo wyłącz publikację.",
    },
  },
};
