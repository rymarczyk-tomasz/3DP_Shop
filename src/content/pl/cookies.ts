import type { AnalyticsConfig } from "@/lib/analytics/config";

const services: Record<AnalyticsConfig["provider"], string> = {
  ga4: "Google Analytics",
  plausible: "Plausible",
};

// TODO(owner): the lawyer checks the wording (docs/LEGAL-TODO.md, point 12). A new wording needs a
// new version in src/lib/analytics/consent.ts.
export const cookieContent = {
  services,
  title: "Pliki cookies",
  question: (service: string) =>
    `Niezbędne pliki cookies utrzymują koszyk i logowanie. Czy zgadzasz się też na statystyki odwiedzin (${service})? Bez zgody ich nie włączamy, a sklep działa tak samo.`,
  policy: "Polityka cookies",
  accept: "Zgadzam się",
  refuse: "Nie zgadzam się",
  settings: "Ustawienia cookies",
  current: {
    granted: "Teraz statystyki są włączone.",
    denied: "Teraz statystyki są wyłączone.",
  },
  recordId: (id: string) => `Numer Twojego wyboru: ${id}`,
  close: "Zamknij",
  failed: "Nie udało się zapisać wyboru, więc statystyki są wyłączone. Spróbuj ponownie za chwilę.",
};
