import type { CategoryActionRefusal } from "@/lib/types/admin-categories";
import { adminFailures } from "./admin";
import { plural } from "./plural";

// /admin/kategorie, stage 11c.

const refusals: Record<CategoryActionRefusal, string> = {
  not_found: "Nie ma już takiej kategorii.",
  order_changed:
    "Kolejność albo lista kategorii zmieniła się w innej karcie. Nic nie zostało nadpisane. Sprawdź listę i przesuń kategorię jeszcze raz.",
  has_products: "W tej kategorii są produkty. Najpierw przenieś je do innej kategorii albo usuń.",
  successor_missing: "Wybranej kategorii już nie ma. Wybierz inną.",
  deletion_outdated:
    "Ktoś zmienił tę kategorię, odkąd otwarto listę. Nic nie zostało usunięte. Sprawdź ją i spróbuj jeszcze raz.",
  category_changed:
    "Ktoś zapisał tę kategorię w innej karcie albo na liście, odkąd ją otwarto. Nic nie zostało nadpisane. Skopiuj swoje zmiany i wczytaj zapisaną wersję.",
  slug_taken: "Ten adres ma już inna kategoria.",
  slug_redirected: "Ten adres przekierowuje na inną kategorię. Wpisz inny.",
  photo_missing: "Tego zdjęcia nie ma już na serwerze. Usuń je i dodaj ponownie.",
};

export const categoryActionErrors = { ...adminFailures, ...refusals };

const productCount = (count: number) =>
  `${count} ${plural(count, { one: "produkt", few: "produkty", many: "produktów" })}`;

const foldedMenu = (where: string) =>
  `Kategorie nie mieszczą się w menu ${where}, więc klienci widzą tam przycisk „Sklep ▾” z ich listą. Aby wróciły do menu, skróć nazwy albo wyłącz którąś przełącznikiem „W menu”.`;

export const adminCategoriesContent = {
  title: "Kategorie",
  // Where the categories fold into one button. Null where they all fit.
  menuNotice: ({ header, drawer }: { header: boolean; drawer: boolean }) => {
    if (header && drawer) return foldedMenu("na komputerze ani na telefonie");
    if (header) return foldedMenu("na komputerze");
    return drawer ? foldedMenu("na telefonie") : null;
  },
  // In the form, before the save.
  menuPreview: ({ header, drawer }: { header: boolean; drawer: boolean }) => {
    const where =
      header && drawer ? "na komputerze i na telefonie" : header ? "na komputerze" : "na telefonie";
    return header || drawer
      ? `Z tą kategorią menu ${where} będzie zwinięte w przycisk „Sklep ▾”, który rozwija listę kategorii.`
      : null;
  },
  list: {
    caption: "Lista kategorii w kolejności z menu sklepu",
    order: "Kolejność",
    category: "Kategoria",
    products: "Produkty",
    showInNav: "W menu",
    showOnHome: "Na stronie głównej",
    actions: "Akcje",
    empty: "Nie ma jeszcze kategorii. Dodaj pierwszą, żeby móc dodać produkty.",
    productCount,
    deletedProducts: (count: number) => `i ${count} w usuniętych`,
    productsOf: (name: string, count: number) => `${productCount(count)}: pokaż kategorię ${name}`,
    earlier: (name: string) => `Przesuń wyżej: ${name}`,
    later: (name: string) => `Przesuń niżej: ${name}`,
    inNav: (name: string) => `W menu: ${name}`,
    onHome: (name: string) => `Na stronie głównej: ${name}`,
    edit: "Edytuj",
    editCategory: (name: string) => `Edytuj ${name}`,
    delete: "Usuń",
    deleteCategory: (name: string) => `Usuń ${name}`,
  },
  deletion: {
    title: "Usunąć kategorię?",
    description: (name: string, deletedProducts: number) =>
      `Kategorii „${name}” nie da się przywrócić. Jej adres przekieruje na wybraną kategorię${
        deletedProducts > 0
          ? `, a usunięte produkty (${deletedProducts}) zostaną do niej przeniesione`
          : ""
      }.`,
    successor: "Przekieruj klientów do",
    choose: "Wybierz kategorię",
    submit: "Usuń kategorię",
    hasProducts: (name: string, count: number) =>
      `${name} ma ${productCount(count)}. Najpierw przenieś je do innej kategorii albo usuń.`,
    last: "To jedyna kategoria, a każdy produkt musi jakąś mieć. Zmień jej nazwę albo najpierw dodaj inną.",
  },
  notices: {
    moved: (name: string, position: number, count: number) =>
      `${name}: miejsce ${position} z ${count}.`,
    showInNav: (name: string, visible: boolean) =>
      visible ? `${name} jest w menu.` : `${name} nie jest już w menu.`,
    showOnHome: (name: string, visible: boolean) =>
      visible ? `${name} jest na stronie głównej.` : `${name} nie jest już na stronie głównej.`,
    deleted: (name: string) => `Usunięto kategorię ${name}.`,
  },
};
