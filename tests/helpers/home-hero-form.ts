import type { HomeHeroFormInput } from "@/lib/validation/home-hero-form";

// What the browser sends for the first card of the home page, valid unless a test changes it.
export const homeHeroInput = (changes: Partial<HomeHeroFormInput> = {}): HomeHeroFormInput => ({
  headline: "Nowe hasło.",
  headlineAccent: "",
  description: "Tekst pod hasłem.",
  primary: { label: "Zobacz", href: "/kategoria/organizery" },
  secondary: { label: "", href: "" },
  photoUrl: "",
  photoAlt: "",
  ...changes,
});
