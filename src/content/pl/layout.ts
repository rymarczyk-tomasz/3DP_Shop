import { catalogContent } from "@/content/pl/catalog";

// Categories come from the database (src/lib/catalog/navigation.ts), never from this file.
export const layoutContent = {
  skipLink: "Przejdź do treści",
  infoBar: {
    // TODO(owner): free shipping threshold and dispatch time. Until stage 12 reads them from the
    // store settings, a null part is simply left out of the bar (no placeholders in the shop).
    freeShipping: null as string | null,
    dispatch: null as string | null,
    madeInPoland: "Projekt i druk 3D w Polsce",
  },
  header: {
    navLabel: "Kategorie sklepu",
    // Opens the list of categories when they do not fit in a row.
    categories: "Sklep",
    allProducts: {
      label: catalogContent.allProducts.heading,
      href: catalogContent.allProducts.path,
    },
    customOrder: { label: "Na zamówienie", href: "/na-zamowienie" },
    search: "Szukaj",
    login: "Zaloguj się",
    openMenu: "Otwórz menu",
    menuTitle: "Menu",
    homeLink: "Strona główna 3DP",
    cart: (count: number) => `Koszyk, liczba produktów: ${count}`,
  },
  footer: {
    tagline: "Magnetyczne uchwyty i organizery dla strzelców.",
    shop: { title: "Sklep" },
    account: {
      title: "Konto",
      // Hidden for a signed-in customer (FooterAccountLinks).
      signInHref: "/logowanie",
      links: [
        { label: "Zaloguj się", href: "/logowanie" },
        { label: "Moje zamówienia", href: "/konto" },
        { label: "Dostawa i płatności", href: "/dostawa-i-platnosci" },
      ],
    },
    contact: {
      title: "Kontakt",
      // TODO(owner): contact e-mail.
      email: "[E-MAIL]",
      // TODO(owner): contact phone number.
      phone: "[TELEFON]",
      allegroLabel: "Sklep na Allegro",
      allegroHref: "https://allegro.pl/uzytkownik/3D_P/sklep",
    },
    legal: [
      { label: "Regulamin", href: "/regulamin" },
      { label: "Polityka prywatności", href: "/polityka-prywatnosci" },
      { label: "Zwroty", href: "/zwroty" },
      { label: "Dostawa i płatności", href: "/dostawa-i-platnosci" },
    ],
    legalLabel: "Informacje prawne",
    // TODO(owner): company name and details.
    company: "[DANE FIRMY]",
    // Author credit in the bottom bar. The link text is the name only: footer links with
    // keyword phrases look like link spam to search engines.
    credit: {
      label: "Realizacja:",
      name: "Tomasz Rymarczyk",
      href: "https://tomaszrymarczyk.pl",
      newTab: "(otwiera się w nowej karcie)",
    },
  },
  checkout: {
    stepsLabel: "Etapy zamówienia",
    steps: [
      { label: "Koszyk", shortLabel: "Koszyk" },
      { label: "Dostawa i płatność", shortLabel: "Dostawa" },
      { label: "Potwierdzenie", shortLabel: "Gotowe" },
    ],
    continueShopping: "Kontynuuj zakupy",
  },
  auth: {
    backToShop: "Wróć do sklepu",
  },
};
