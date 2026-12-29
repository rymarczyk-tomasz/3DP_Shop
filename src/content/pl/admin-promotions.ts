import type { DiscountType } from "@/generated/prisma/enums";
import type { PromotionState } from "@/lib/pricing/promotion-state";
import type { PromotionActionRefusal } from "@/lib/types/admin-promotions";
import { formatDayKeyPL } from "@/lib/warsaw-day";
import { adminFailures } from "./admin";
import { plural } from "./plural";

// /admin/promocje, stage 12a.

const refusals: Record<PromotionActionRefusal, string> = {
  not_found: "Nie ma już takiej pozycji. Odśwież listę.",
  promotion_changed:
    "Ktoś zapisał to w innej karcie albo na liście, odkąd otwarto formularz. Nic nie zostało nadpisane. Skopiuj swoje zmiany i wczytaj zapisaną wersję.",
  list_outdated: "Ktoś zmienił tę pozycję, odkąd otwarto listę. Sprawdź ją i spróbuj jeszcze raz.",
  code_taken: "Taki kod już istnieje.",
  code_used:
    "Ktoś właśnie użył tego kodu, więc jego nazwa i rabat nie mogą się już zmienić. Wczytaj zapisaną wersję albo dodaj nowy kod.",
  promotion_used:
    "Klienci już z tego korzystali, więc zostaje w historii. Zamiast usuwać, wyłącz przełącznikiem.",
  scope_missing: "Części wybranych produktów albo kategorii już nie ma. Odśwież stronę.",
};

export const promotionActionErrors = { ...adminFailures, ...refusals };

const categories = (count: number) =>
  `${count} ${plural(count, { one: "kategoria", few: "kategorie", many: "kategorii" })}`;
const products = (count: number) =>
  `${count} ${plural(count, { one: "produkt", few: "produkty", many: "produktów" })}`;

const states: Record<PromotionState, string> = {
  active: "Działa",
  planned: "Zaplanowane",
  ended: "Zakończone",
  used_up: "Wyczerpane",
  off: "Wyłączone",
};

const discounts: Record<DiscountType, (value: string) => string> = {
  PERCENT: (value) => `−${value}%`,
  AMOUNT: (value) => `−${value}`,
  FREE_SHIPPING: () => "Darmowa dostawa",
};

export const adminPromotionsContent = {
  title: "Promocje i kody",
  freeShipping: (amount: string) =>
    `Darmowa dostawa działa od ${amount}, liczone po wszystkich rabatach.`,
  discounts,
  states,
  scope: (scope: { categories: number; products: number } | null) => {
    if (!scope) return "cały sklep";
    if (scope.categories + scope.products === 0) return "nic nie wybrano";
    return [
      ...(scope.categories > 0 ? [categories(scope.categories)] : []),
      ...(scope.products > 0 ? [products(scope.products)] : []),
    ].join(", ");
  },
  validity: ({ from, to }: { from: string; to: string }) => {
    if (from && to) {
      return from === to ? formatDayKeyPL(from) : `${formatDayKeyPL(from)} – ${formatDayKeyPL(to)}`;
    }
    if (from) return `od ${formatDayKeyPL(from)}`;
    return to ? `do ${formatDayKeyPL(to)}` : "bezterminowo";
  },
  codes: {
    title: "Kody rabatowe",
    add: "Nowy kod",
    caption: "Kody rabatowe",
    empty: "Nie ma jeszcze żadnego kodu.",
    columns: ["Kod", "Rabat", "Użycia", "Ważność", "Stan", "Włączone", "Akcje"],
    uses: (used: number, max: number | null) =>
      max === null ? `Użycia: ${used}` : `Użycia: ${used} / ${max}`,
    minimum: (amount: string) => `od ${amount}`,
    firstOrder: "pierwsze zamówienie",
    perCustomer: (count: number) => `${count} na klienta`,
  },
  auto: {
    title: "Promocje automatyczne",
    addSale: "Nowa promocja",
    addBundle: "Nowy zestaw",
    caption: "Promocje automatyczne",
    empty: "Nie ma jeszcze żadnej promocji.",
    columns: ["Promocja", "Rabat", "Ważność", "Stan", "Włączone", "Akcje"],
    sale: "Niższe ceny",
    bundle: "Zestaw",
    missingPart: "(brak w sklepie)",
    unreadable: "nieczytelne ustawienia, promocja nie działa",
  },
  list: {
    active: (name: string) => `${name}: włączone`,
    edit: "Edytuj",
    editItem: (name: string) => `Edytuj ${name}`,
    delete: "Usuń",
    deleteItem: (name: string) => `Usuń ${name}`,
  },
  deletion: {
    title: "Usunąć na stałe?",
    description: (name: string) => `„${name}” zniknie z listy i nie da się tego cofnąć.`,
    submit: "Usuń na stałe",
  },
  notices: {
    switched: (name: string, active: boolean) =>
      active ? `Włączono: ${name}.` : `Wyłączono: ${name}.`,
    deleted: (name: string) => `Usunięto: ${name}.`,
  },
};
