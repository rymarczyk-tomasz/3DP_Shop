import { catalogContent } from "@/content/pl/catalog";
import { plural } from "@/content/pl/plural";

export const homeContent = {
  metaTitle: "Uchwyty magnetyczne na broń do szafy i sejfu | 3DP",
  metaDescription:
    "Magnetyczne uchwyty na pistolety i magazynki, organizery na amunicję i akcesoria strzeleckie do montażu w szafie lub sejfie. Projekt i druk 3D w Polsce.",
  hero: {
    eyebrow: "Uchwyty magnetyczne · design & druk 3D",
    headline: "Porządek w szafie na broń.",
    headlineAccent: "Wszystko na swoim miejscu.",
    description:
      "Magnetyczne uchwyty na pistolety i magazynki do montażu wewnątrz szafy lub sejfu. Plus organizery na amunicję i akcesoria strzeleckie.",
    primaryAction: "Zobacz uchwyty",
    primaryHref: catalogContent.allProducts.path,
    secondaryAction: "Zamów na wymiar",
  },
  categoriesLabel: "Kategorie produktów",
  featured: {
    heading: "Najczęściej wybierane",
    filterLabel: "Filtruj według kategorii",
    all: "Wszystkie",
  },
  custom: {
    heading: "Potrzebujesz czegoś innego?",
    description: "Projektujemy i drukujemy na zamówienie – napisz, czego szukasz.",
    action: "Wyślij zapytanie",
  },
  allegro: {
    score: (score: number) => score.toLocaleString("pl-PL"),
    scoreLabel: "Ocena sklepu na Allegro:",
    count: (count: number) =>
      `${count} ${plural(count, { one: "opinia", few: "opinie", many: "opinii" })} na Allegro`,
    source: "Ocena sklepu pochodzi z Allegro i nie dotyczy konkretnego produktu.",
    action: "Zobacz opinie",
  },
};
