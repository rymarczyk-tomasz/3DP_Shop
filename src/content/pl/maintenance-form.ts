import { closedShopContent } from "./closed-shop";

// /admin/ustawienia/tryb-serwisowy and the reminder on the dashboard.

export const maintenanceFormContent = {
  title: "Tryb serwisowy",
  shop: {
    title: "Zamknięcie sklepu",
    intro:
      "Klienci i Google zobaczą pod każdym adresem stronę „Sklep jest teraz zamknięty”. Ty po zalogowaniu do panelu widzisz cały sklep i możesz w nim kupować. Zmiana działa po kilku sekundach.",
    orders:
      "Klient, który właśnie kupuje, nie dokończy zamówienia. Złożone zamówienia, wpłaty, paczki i linki z e-maili działają dalej.",
    active: "Tryb serwisowy włączony",
    message: "Komunikat dla klientów (opcjonalnie)",
    messageHint: `Na przykład kiedy wracasz. Puste pole: „${closedShopContent.text}”`,
    google:
      "Na dłużej niż kilka dni lepiej wstrzymać sprzedaż produktów: długo zamknięty sklep może wypaść z wyników Google.",
  },
  preview: {
    title: "Podgląd dla innych",
    text: "Kto otworzy ten link, zobaczy cały sklep przez 30 dni w tej przeglądarce, ale nie panel. Kolejne włączenie trybu tworzy nowy link, a stary przestaje działać.",
    label: "Link do podglądu",
    copy: "Kopiuj link",
    copied: "Skopiowano",
    none: "Link pojawi się po włączeniu trybu i zapisaniu zmian.",
  },
  closedByServer:
    "Sklep jest teraz zamknięty ustawieniem na serwerze. Ten przełącznik go nie otworzy, robi to opiekun serwera.",
  card: {
    on: "Włączony: klienci nie widzą sklepu.",
    off: "Wyłączony. Możesz na chwilę zamknąć sklep dla klientów.",
    open: "Otwórz tryb serwisowy",
  },
  reminder: "Tryb serwisowy jest włączony, więc klienci nie widzą sklepu.",
  reminderLink: "Zmień",
};
