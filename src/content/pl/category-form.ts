import { adminFormContent } from "./admin-form";

// /admin/kategorie/nowa and /admin/kategorie/[id], stage 11c.

export const categoryFormContent = {
  addTitle: "Dodaj kategorię",
  editTitle: "Edytuj kategorię",
  back: "Kategorie",
  add: "Dodaj kategorię",
  added: "Dodano kategorię.",
  basics: {
    title: "Nazwa i opis",
    name: "Nazwa kategorii",
    nameHint: "Krótka nazwa lepiej mieści się w menu sklepu, na przykład „Magazynki”.",
    description: "Krótki opis",
    descriptionHint: "2–3 zdania nad listą produktów. Możesz zostawić puste.",
    longDescription: "Dłuższy opis",
    longDescriptionHint:
      "Pod listą produktów, w sekcji „Więcej o tej kategorii”. Pusty opis ukrywa tę sekcję.",
  },
  tile: {
    title: "Kafelek na stronie głównej",
    subtitle: "Podpis pod nazwą",
    subtitleHint: "Na przykład „Uchwyty magnetyczne”. Telefon pokazuje samą nazwę.",
    photo: {
      label: "Zdjęcie kategorii",
      hint: "Pokazuje się na kafelku (nie na telefonie) i przy udostępnianiu linku do kategorii.",
      none: "Bez zdjęcia. Kafelek pokaże ikonę.",
      upload: {
        add: "Dodaj zdjęcie",
        limits: "JPG, PNG lub WebP, do 10 MB.",
        overLimit: "Kategoria może mieć jedno zdjęcie.",
      },
      replace: "Zmień zdjęcie",
      remove: "Usuń zdjęcie",
    },
  },
  visibility: {
    title: "Widoczność",
    showInNav: "Pokaż w menu",
    showOnHome: "Pokaż na stronie głównej",
    note: "Strona kategorii działa zawsze, także gdy nie ma jej w menu ani na stronie głównej.",
  },
  faqEmpty: "Bez pytań. Sekcja nie pokaże się na stronie kategorii.",
  seo: {
    emptyTitle: "nazwa kategorii",
    emptyDescription: "krótki opis",
  },
  errors: {
    ...adminFormContent.errors,
    name: "Podaj nazwę kategorii.",
  },
};
