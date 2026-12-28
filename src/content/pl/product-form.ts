import type { ParcelSize, ProductStatus } from "@/generated/prisma/enums";
import { adminFormContent } from "./admin-form";

// /admin/produkty/nowy and /admin/produkty/[id], stage 11b.

export const parcelSizeLabels: Record<ParcelSize, string> = {
  A: "A (mały)",
  B: "B (średni)",
  C: "C (duży)",
};

const statusOptions: Record<ProductStatus, string> = {
  ACTIVE: "Widoczny w sklepie",
  DRAFT: "Szkic",
  HIDDEN: "Ukryty",
};

export const productFormContent = {
  addTitle: "Dodaj produkt",
  editTitle: "Edytuj produkt",
  back: "Produkty",
  add: "Dodaj produkt",
  added: "Dodano produkt.",
  delete: "Usuń produkt",
  deletedNote:
    "Ten produkt jest usunięty. Klienci go nie widzą, a jego adres prowadzi do kategorii.",
  restore: "Przywróć produkt",
  basics: {
    title: "Nazwa i opis",
    name: "Nazwa produktu",
    description: "Opis",
  },
  photos: {
    title: "Zdjęcia",
    hint: "Pierwsze zdjęcie jest główne. Przeciągnij, aby zmienić kolejność.",
    add: "Dodaj zdjęcia",
    limits: (max: number) => `JPG, PNG lub WebP, do 10 MB, najwyżej ${max} zdjęć.`,
    main: "Główne",
    alt: "Opis zdjęcia",
    altHint: "Co widać na zdjęciu. Czytają go wyszukiwarki i czytniki ekranu.",
    drag: (position: number) => `Przesuń zdjęcie ${position}`,
    makeMain: (position: number) => `Ustaw zdjęcie ${position} jako główne`,
    makeMainShort: "Ustaw jako główne",
    earlier: (position: number) => `Przesuń zdjęcie ${position} wcześniej`,
    later: (position: number) => `Przesuń zdjęcie ${position} dalej`,
    remove: (position: number) => `Usuń zdjęcie ${position}`,
    item: (position: number) => `Zdjęcie ${position}`,
    overLimit: (max: number) => `Produkt może mieć najwyżej ${max} zdjęć.`,
    instructions:
      "Naciśnij spację albo Enter, aby podnieść zdjęcie. Przesuwaj je strzałkami, spacja upuszcza, a Escape anuluje.",
    announcements: {
      start: (position: number) => `Podniesiono zdjęcie ${position}.`,
      over: (position: number) => `Zdjęcie jest na miejscu ${position}.`,
      end: (position: number) => `Upuszczono zdjęcie na miejscu ${position}.`,
      cancel: "Anulowano. Zdjęcie wróciło na swoje miejsce.",
    },
  },
  specification: {
    title: "Specyfikacja",
    fitsText: "Pasuje do (opcjonalnie)",
    fitsPlaceholder: "np. większość pistoletów 9 mm, magazynki dwurzędowe",
    material: "Materiał",
    color: "Kolor",
    mounting: "Mocowanie",
    dimensions: "Wymiary",
  },
  faqEmpty: "Bez pytań. Sekcja nie pokaże się na stronie produktu.",
  publication: {
    title: "Publikacja",
    status: "Status",
    statusOptions,
    category: "Kategoria",
    chooseCategory: "Wybierz kategorię",
    featured: "Pokaż w „Najczęściej wybierane”",
    badge: "Plakietka",
    noBadge: "Bez plakietki",
    badgeHint: "Plakietki Promocja, Na zamówienie i Chwilowo niedostępny pojawiają się same.",
  },
  price: {
    title: "Cena",
    gross: "Cena brutto (zł)",
    vat: "Stawka VAT",
    vatRate: (rate: string) => `${rate}%`,
    sale: "Cena promocyjna",
    saleGross: "Cena w promocji (zł)",
    from: "Od",
    to: "Do (włącznie)",
    daysHint: "Bez daty „Od” promocja rusza od razu, bez „Do” trwa do wyłączenia.",
    lowest: (amount: string) =>
      `Najniższa cena z 30 dni (Omnibus): ${amount}. Pokażemy ją automatycznie.`,
    neverSold:
      "Produkt nie był jeszcze w sprzedaży, więc najniższa cena z 30 dni będzie liczona od dnia publikacji.",
  },
  shipping: {
    title: "Dostępność i wysyłka",
    availability: "Dostępność",
    ready: "Gotowy",
    readyHint: "Wysyłka w 24–48 h",
    madeToOrder: "Na zamówienie",
    madeToOrderHint: "Drukowany po złożeniu zamówienia",
    leadTimeDays: "Wysyłka w ciągu (dni)",
    salesPaused: "Wstrzymaj sprzedaż",
    maxQuantityPerOrder: "Limit sztuk w zamówieniu",
    sku: "SKU",
    weightGrams: "Waga (g)",
    parcelSize: "Gabaryt",
  },
  seo: {
    emptyTitle: "nazwa produktu",
    emptyDescription: "początek opisu",
    googleFeedExcluded: "Nie wysyłaj do Google Zakupy",
  },
  errors: {
    ...adminFormContent.errors,
    name: "Podaj nazwę produktu.",
    description: "Napisz opis produktu.",
    vatRate: "Wybierz stawkę VAT.",
    alt: "Opisz, co widać na zdjęciu.",
    tooManyPhotos: (max: number) => `Produkt może mieć najwyżej ${max} zdjęć.`,
    samePhoto: "To samo zdjęcie jest dodane dwa razy.",
    category: "Wybierz kategorię.",
    price: "Podaj cenę, np. 59,99.",
    day: "Podaj poprawną datę.",
    saleNotLower: "Cena w promocji musi być niższa od zwykłej.",
    saleOrder: "Koniec promocji jest wcześniej niż początek.",
    saleEnded: "Ta data już minęła.",
    leadTime: "Podaj czas wysyłki w dniach.",
    sku: "Podaj SKU: litery, cyfry, myślnik, kropka lub ukośnik, do 40 znaków.",
    wholeNumber: (min: number, max: number) =>
      `Podaj liczbę całkowitą od ${min} do ${max.toLocaleString("pl-PL")}.`,
  },
};
