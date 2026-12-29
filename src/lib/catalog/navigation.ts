import { layoutContent } from "@/content/pl/layout";
import type { CategorySummary, NavLink } from "@/lib/types/catalog";

const { allProducts, customOrder } = layoutContent.header;

export const productPath = (slug: string) => `/produkt/${slug}`;
export const categoryPath = (slug: string) => `/kategoria/${slug}`;

type MenuCategory = Pick<CategorySummary, "slug" | "name" | "showInNav">;

export function categoryNavLinks(categories: readonly MenuCategory[]): NavLink[] {
  return categories
    .filter(({ showInNav }) => showInNav)
    .map(({ slug, name }) => ({ label: name, href: categoryPath(slug) }));
}

// The menu of the header and the drawer. Without the categories when "Sklep ▾" holds them.
export function menuLinks(categoryLinks: readonly NavLink[]): NavLink[] {
  return [...categoryLinks, allProducts, customOrder];
}

// The footer column and the empty search page: always at least one link, even without categories.
export function shopLinks(categoryLinks: readonly NavLink[]): NavLink[] {
  return [...categoryLinks, allProducts];
}

// Whether the categories fit is decided here, on the server, so the first HTML is already right
// and nothing is measured or swapped in the browser. The numbers come from Header.tsx and
// MobileMenu.tsx; tests/e2e/shop-navigation.spec.ts checks them against real browsers.

// Advance widths of Barlow 600 at 16 px. An unknown character counts as a wide
// one from a fallback font.
const characterWidths: readonly (readonly [number, string])[] = [
  [3.3, " :"],
  [4.4, "ijlI,.'"],
  [6.1, "frt1()"],
  [6.6, "ł-"],
  [7.4, "z/"],
  [8, "sy7+"],
  [8.5, "ackvx35689"],
  [8.9, "bdeghnou2Z"],
  [9.1, "pqF0L"],
  [9.6, "EJPQSTY4"],
  [10.4, "ABCDGHKORUVXŁ"],
  [11.4, "MN&"],
  [12.3, "w"],
  [13.4, "m"],
  [14, "W"],
];
const unknownCharacter = 24;

const widthByCharacter = new Map(
  characterWidths.flatMap(([width, characters]) =>
    [...characters].map((character) => [character, width] as const),
  ),
);

function characterWidth(character: string): number {
  // An accent does not make a letter wider: "ą" is as wide as "a".
  const base = character.normalize("NFD").charAt(0);
  return widthByCharacter.get(base) ?? unknownCharacter;
}

export function estimateTextWidth(text: string): number {
  return [...text].reduce((width, character) => width + characterWidth(character), 0);
}

// The header shows its row of links from 1280 px and the page is never wider than that, so there
// is one width to fit in: what the logo, search, account, theme and cart buttons leave free.
const headerRowWidth = 690;
const headerLinkPadding = 24;

export function fitsInHeader(categoryLinks: readonly NavLink[]): boolean {
  const needed = menuLinks(categoryLinks).reduce(
    (width, { label }) => width + estimateTextWidth(label) + headerLinkPadding,
    0,
  );
  return needed <= headerRowWidth;
}

// The drawer on a 360 px wide and 640 px high phone: this many rows leave room for the other links.
const drawerRows = 5;
const drawerRowWidth = 240;

export function fitsInDrawer(categoryLinks: readonly NavLink[]): boolean {
  const rows = categoryLinks.reduce(
    (count, { label }) => count + Math.ceil(estimateTextWidth(label) / drawerRowWidth),
    0,
  );
  return rows <= drawerRows;
}

// Where the menu folds into "Sklep ▾", for the panel.
export function foldedMenus(categories: readonly MenuCategory[]) {
  const links = categoryNavLinks(categories);
  return { header: !fitsInHeader(links), drawer: !fitsInDrawer(links) };
}
