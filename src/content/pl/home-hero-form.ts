import { adminFormContent } from "./admin-form";

// /admin/ustawienia/strona-glowna, stage 14d.

export const homeHeroFormContent = {
  title: "Pierwsza karta strony głównej",
  text: {
    title: "Teksty",
    headline: "Hasło",
    headlineAccent: "Druga część hasła (opcjonalnie)",
    headlineAccentHint: "W kolorze akcentu, zaraz po pierwszej części.",
    description: "Tekst pod hasłem",
  },
  buttons: {
    title: "Przyciski",
    intro:
      "Adres strony w sklepie, od ukośnika: /sklep, /kategoria/organizery albo /na-zamowienie. Skopiuj go z paska przeglądarki, bez nazwy domeny.",
    primaryLabel: "Tekst głównego przycisku",
    primaryHref: "Adres głównego przycisku",
    secondaryLabel: "Tekst drugiego przycisku",
    secondaryHref: "Adres drugiego przycisku",
    secondaryHint: "Zostaw oba pola puste, jeśli wystarczy jeden przycisk.",
  },
  photo: {
    title: "Zdjęcie",
    label: "Zdjęcie na stronie głównej",
    hint: "Na telefonie widać kwadrat, na komputerze kadr 5:4. Najważniejsza rzecz powinna być na środku. Najlepiej od 1400 px szerokości.",
    none: "Bez zdjęcia sklep pokazuje szary kadr z ikoną.",
    alt: "Opis zdjęcia",
    altHint: "Co widać na zdjęciu, dla osób niewidomych i dla Google.",
    upload: {
      add: "Dodaj zdjęcie",
      limits: "JPG, PNG lub WebP, do 10 MB.",
      overLimit: "Karta ma jedno zdjęcie.",
    },
    replace: "Zmień zdjęcie",
    remove: "Usuń zdjęcie",
  },
  errors: {
    ...adminFormContent.errors,
    headline: "Wpisz hasło.",
    description: "Wpisz tekst pod hasłem.",
    label: "Wpisz tekst przycisku.",
    href: "Wpisz adres strony sklepu, na przykład /sklep.",
    alt: "Opisz zdjęcie.",
  },
};
