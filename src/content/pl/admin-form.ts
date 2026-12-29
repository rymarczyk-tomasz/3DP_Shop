import type { UploadFailure } from "@/lib/types/media";
import { adminFailures } from "./admin";

// What the forms of a product and a category have in common.

const uploadErrors: Record<UploadFailure, string> = {
  ...adminFailures,
  file_too_large: "Plik jest za duży. Limit to 10 MB.",
  unsupported_type: "To nie jest zdjęcie JPG, PNG ani WebP.",
  too_many_pixels: "Zdjęcie ma za dużo pikseli. Limit to 50 megapikseli.",
  broken: "Nie da się odczytać tego pliku. Zapisz zdjęcie ponownie i spróbuj jeszcze raz.",
};

export const adminFormContent = {
  save: "Zapisz zmiany",
  saving: "Zapisywanie…",
  preview: "Podgląd",
  previewHint: "(otwiera się w nowej karcie)",
  unsaved: "Niezapisane zmiany",
  saved: "Zapisano zmiany.",
  invalid: "Popraw zaznaczone pola.",
  reload: "Wczytaj zapisaną wersję",
  slug: {
    label: "Adres w sklepie",
    generated: (path: string) => `Puste pole: adres powstanie z nazwy (${path}).`,
    redirects: "Po zmianie stary adres przekieruje na nowy.",
  },
  editor: {
    toolbar: "Formatowanie tekstu",
    bold: "Pogrubienie",
    italic: "Kursywa",
    heading: "Nagłówek",
    subheading: "Podnagłówek",
    bulletList: "Lista punktowana",
    orderedList: "Lista numerowana",
    link: "Odnośnik",
    linkTitle: "Odnośnik",
    linkDescription: "Zaznaczony tekst poprowadzi pod ten adres.",
    linkAddress: "Adres",
    linkPlaceholder: "https://… albo /kategoria/…",
    linkError: "Wpisz adres strony, na przykład https://example.com.",
    linkSubmit: "Wstaw",
    linkRemove: "Usuń odnośnik",
    image: "Zdjęcie",
    imageTitle: "Zdjęcie w tekście",
    imageDescription: "Zdjęcie na całą szerokość tekstu.",
    imageUpload: {
      add: "Wybierz zdjęcie",
      limits: "JPG, PNG lub WebP, do 10 MB.",
      overLimit: "Wybierz jedno zdjęcie.",
    },
    imageReplace: "Zmień zdjęcie",
    imageAlt: "Opis zdjęcia",
    imageAltHint: "Co widać na zdjęciu, dla osób niewidomych i dla Google.",
    imageAltError: "Opisz zdjęcie.",
    imageSubmit: "Wstaw zdjęcie",
    imageSave: "Zapisz zdjęcie",
    loading: "Wczytywanie edytora…",
  },
  products: {
    search: "Szukaj produktu",
    noMatches: "Żaden produkt nie pasuje.",
    deleted: "(usunięty)",
  },
  upload: {
    pending: "Dodawanie zdjęć…",
    failed: (fileName: string, reason: string) => `${fileName}: ${reason}`,
    errors: uploadErrors,
  },
  faq: {
    title: "Pytania i odpowiedzi",
    item: (position: number) => `Pytanie ${position}`,
    question: "Pytanie",
    answer: "Odpowiedź",
    add: "Dodaj pytanie",
    earlier: (position: number) => `Przesuń pytanie ${position} wyżej`,
    later: (position: number) => `Przesuń pytanie ${position} niżej`,
    remove: (position: number) => `Usuń pytanie ${position}`,
  },
  seo: {
    title: "Google",
    seoTitle: "Tytuł w wyszukiwarce",
    seoTitleHint: (fallback: string) => `Najlepiej do 60 znaków. Puste pole: ${fallback}.`,
    seoDescription: "Opis w wyszukiwarce",
    seoDescriptionHint: (fallback: string) => `Najlepiej do 160 znaków. Puste pole: ${fallback}.`,
  },
  vat: {
    label: "Stawka VAT",
    rate: (rate: string) => `${rate}%`,
  },
  errors: {
    vatRate: "Wybierz stawkę VAT.",
    slug: "Użyj małych liter bez polskich znaków, cyfr i myślników, np. uchwyt-na-pistolet.",
    descriptionLimits:
      "Tekst jest zbyt rozbudowany. Lista może mieć najwyżej 3 poziomy, a cały tekst mniej formatowania.",
    price: "Podaj kwotę, np. 59,99.",
    day: "Podaj poprawną datę.",
    dayOrder: "Koniec jest wcześniej niż początek.",
    dayPassed: "Ta data już minęła.",
    wholeNumber: (min: number, max: number) =>
      `Podaj liczbę całkowitą od ${min} do ${max.toLocaleString("pl-PL")}.`,
    question: "Wpisz pytanie.",
    answer: "Wpisz odpowiedź.",
    sameQuestion: "To pytanie jest już na liście.",
    tooManyFaqs: (max: number) => `Można dodać najwyżej ${max} pytań.`,
    tooLong: (max: number) => `Skróć tekst do ${max.toLocaleString("pl-PL")} znaków.`,
  },
};
