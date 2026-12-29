import { catalogContent } from "@/content/pl/catalog";
import { guideContent } from "@/content/pl/guide";
import { newsletterContent } from "@/content/pl/newsletter";
import { orderLinkContent } from "@/content/pl/order-link";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { guidePath } from "@/lib/guide/paths";

// Categories come from the database (src/lib/catalog/navigation.ts), never from this file.
export const layoutContent = {
  skipLink: "Przejdź do treści",
  infoBar: {
    // The amount and the time come from the shipping settings; without one its part is left out.
    freeShipping: (amount: string) => `Darmowa dostawa od ${amount}`,
    dispatch: (time: string) => `Wysyłka w ${time}`,
    // Until the owner enters another text in the store settings.
    text: "Projekt i druk 3D w Polsce",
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
    // Shown once there is a published article.
    guide: { label: guideContent.heading, href: guidePath },
    account: {
      title: "Konto",
      // Hidden for a signed-in customer (FooterAccountLinks).
      signInHref: "/logowanie",
      links: [
        { label: "Zaloguj się", href: "/logowanie" },
        { label: "Moje zamówienia", href: "/konto" },
        { label: orderLinkContent.linkLabel, href: orderLinkContent.path },
        { label: "Dostawa i płatności", href: "/dostawa-i-platnosci" },
      ],
    },
    contact: {
      title: "Kontakt",
      // The e-mail and the phone come from the store settings.
      allegroLabel: "Sklep na Allegro",
      allegroHref: "https://allegro.pl/uzytkownik/3D_P/sklep",
    },
    legal: [
      { label: "Regulamin", href: "/regulamin" },
      { label: "Polityka prywatności", href: "/polityka-prywatnosci" },
      { label: "Polityka cookies", href: "/polityka-cookies" },
      { label: "Zwroty", href: "/zwroty" },
      { label: withdrawalContent.linkLabel, href: withdrawalContent.path },
      { label: "Dostawa i płatności", href: "/dostawa-i-platnosci" },
      { label: newsletterContent.request.linkLabel, href: newsletterContent.request.path },
    ],
    legalLabel: "Informacje prawne",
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
