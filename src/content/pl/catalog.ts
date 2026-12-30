import { plural } from "@/content/pl/plural";
import type { CatalogSort } from "@/lib/catalog/listing";

const sortLabels: Record<CatalogSort, string> = {
  popularne: "Popularne",
  "cena-rosnaco": "Cena rosnąco",
  "cena-malejaco": "Cena malejąco",
  najnowsze: "Najnowsze",
};

export const catalogContent = {
  meta: {
    fitsPrefix: "Pasuje do:",
    // A category without a description.
    categoryDescription: (name: string) =>
      `${name}: projekt i druk 3D w Polsce, montaż wewnątrz szafy lub sejfu. Zobacz ceny i czas wysyłki, wybierz produkt i zamów online.`,
    productCallToAction: "Sprawdź czas wysyłki i zamów online.",
    numberedTitle: (title: string, page: number) => `${title} – strona ${page}`,
  },
  breadcrumbs: { label: "Ścieżka nawigacji", home: "Sklep" },
  price: {
    regular: "Cena regularna:",
    current: "Cena:",
    omnibus: (lowest: string) => `Najniższa cena z 30 dni przed obniżką: ${lowest}`,
  },
  dispatch: {
    ready: "Gotowy do wysyłki: 24–48 h",
    madeToOrder: (days: number) => `Na zamówienie: wysyłka w ${days} dni`,
    unavailable: "Chwilowo niedostępny",
  },
  listing: {
    sortLabel: "Sortowanie",
    sortLabels,
    readyOnly: "Gotowe do wysyłki",
    nothingYet: "Nie ma tu jeszcze produktów.",
    empty: "Brak produktów spełniających te warunki.",
    showAll: "Pokaż wszystkie produkty",
    faqHeading: "Najczęstsze pytania",
    moreHeading: "Więcej o tej kategorii",
  },
  // The page with every product (/sklep).
  allProducts: {
    path: "/sklep",
    heading: "Wszystkie produkty",
    description:
      "Magnetyczne uchwyty na pistolety i magazynki, organizery i akcesoria strzeleckie do montażu wewnątrz szafy lub sejfu.",
    metaTitle: "Wszystkie uchwyty, organizery i akcesoria",
    metaDescription:
      "Wszystkie uchwyty magnetyczne, organizery i akcesoria strzeleckie z druku 3D w jednym miejscu. Posortuj po cenie, sprawdź czas wysyłki i zamów online.",
  },
  pagination: {
    label: "Strony wyników",
    previous: "Poprzednia strona",
    next: "Następna strona",
    page: (page: number) => `Strona ${page}`,
  },
  product: {
    addToCart: "Dodaj do koszyka",
    addToCartNamed: (name: string) => `Dodaj do koszyka: ${name}`,
    decreaseQuantity: "Zmniejsz ilość",
    increaseQuantity: "Zwiększ ilość",
    quantity: "Ilość",
    moreQuantity: "Większa ilość? Napisz do nas",
    unavailableContact: "Zapytaj o dostępność",
    fits: "Pasuje do:",
    description: "Opis",
    specification: "Specyfikacja",
    specLabels: {
      material: "Materiał",
      color: "Kolor",
      mounting: "Mocowanie",
      dimensions: "Wymiary",
      weight: "Waga",
    },
    weight: (grams: number) => `${grams} g`,
    safety: {
      heading: "Bezpieczeństwo produktu",
      producer: "Producent",
      warnings: "Ostrzeżenia",
      info: "Bezpieczne używanie i montaż",
    },
    faq: "Pytania i odpowiedzi",
    related: "Pasuje do zestawu",
    shippingFrom: (price: string) => `InPost od ${price}`,
    returns: "14 dni na zwrot",
    invoice: "Faktura VAT",
    galleryLabel: "Zdjęcia produktu",
    showImage: (index: number) => `Pokaż zdjęcie ${index}`,
    enlarge: "Powiększ zdjęcie",
    photoCount: (index: number, count: number) => `Zdjęcie ${index} z ${count}`,
    previousImage: "Poprzednie zdjęcie",
    nextImage: "Następne zdjęcie",
  },
  search: {
    metaTitle: "Wyszukiwarka produktów | 3DP",
    metaDescription: "Znajdź uchwyty, organizery i akcesoria strzeleckie w sklepie 3DP.",
    heading: "Szukaj",
    resultsHeading: (query: string) => `Wyniki dla „${query}”`,
    label: "Czego szukasz?",
    placeholder: "np. uchwyt na magazynki",
    submit: "Szukaj",
    hint: "Wpisz nazwę produktu albo to, co chcesz przechowywać.",
    limited: "Zbyt wiele wyszukiwań w krótkim czasie. Spróbuj ponownie za minutę.",
    empty: "Nic nie znaleźliśmy. Sprawdź pisownię albo wybierz kategorię:",
    count: (count: number) =>
      `${count} ${plural(count, { one: "produkt", few: "produkty", many: "produktów" })}`,
  },
};
