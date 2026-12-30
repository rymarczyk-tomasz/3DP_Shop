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
  copied:
    "To jest kopia, zapisana jako szkic. Zmień nazwę i SKU, a potem ją opublikuj. Adres w sklepie powstanie z nowej nazwy.",
  duplicate: "Utwórz kopię",
  duplicateHint: "Kopia powstaje z zapisanej wersji i jest szkicem. Nie ma w niej promocji.",
  // After the name of the copied product.
  copySuffix: " (kopia)",
  preview: {
    title: "Podgląd produktu",
    note: "To podgląd zapisanej wersji. Widzi go tylko administrator, a kupić się tu nie da.",
    noPurchase: "Tu będzie wybór ilości i przycisk „Dodaj do koszyka”.",
    back: "Wróć do edycji",
  },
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
  safety: {
    title: "Bezpieczeństwo produktu (GPSR)",
    intro:
      "Pokazujemy je na stronie produktu razem z danymi producenta. Puste pole znika ze strony. Wpisuj tylko sprawdzone informacje.",
    producerMissing: "Brakuje danych producenta, wspólnych dla całego sklepu.",
    producerLink: "Uzupełnij w ustawieniach",
    textsMissing:
      "Ten produkt nie ma ostrzeżeń ani informacji o bezpieczeństwie. Uzupełnij je, jeśli są wymagane.",
    warnings: "Ostrzeżenia",
    warningsHint: "Każde w osobnym wierszu.",
    info: "Bezpieczne używanie i montaż",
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
    sale: "Cena promocyjna",
    saleGross: "Cena w promocji (zł)",
    from: "Od",
    to: "Do (włącznie)",
    daysHint: "Bez daty „Od” promocja rusza od razu, bez „Do” trwa do wyłączenia.",
    lowest: (amount: string) =>
      `Najniższa cena z 30 dni (Omnibus): ${amount}. Pokażemy ją automatycznie.`,
    scheduled: (promotions: readonly string[]) =>
      `Promocje automatyczne: ${promotions.join(", ")}. W sklepie obowiązuje najniższa z cen, a promocje się nie sumują.`,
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
    googleFeedExcluded: "Nie wysyłaj do Google Zakupów",
    googleFeedHint:
      "Na razie nic nie zmienia: sklep nie wysyła jeszcze produktów do Google Zakupów. Zaznacz przy magazynkach i innych produktach, których Google może nie dopuścić. Zwykłe wyniki wyszukiwania działają bez zmian.",
  },
  errors: {
    ...adminFormContent.errors,
    name: "Podaj nazwę produktu.",
    description: "Napisz opis produktu.",
    alt: "Opisz, co widać na zdjęciu.",
    tooManyPhotos: (max: number) => `Produkt może mieć najwyżej ${max} zdjęć.`,
    samePhoto: "To samo zdjęcie jest dodane dwa razy.",
    category: "Wybierz kategorię.",
    saleNotLower: "Cena w promocji musi być niższa od zwykłej.",
    leadTime: "Podaj czas wysyłki w dniach.",
    sku: "Podaj SKU: litery, cyfry, myślnik, kropka lub ukośnik, do 40 znaków.",
  },
};
