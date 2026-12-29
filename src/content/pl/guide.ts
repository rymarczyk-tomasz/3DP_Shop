// The guide (/poradnik), stage 14b. The articles themselves are in the database.
export const guideContent = {
  heading: "Poradnik",
  description:
    "Jak uporządkować szafę na broń, co zabrać na strzelnicę i jak powstają nasze uchwyty. Praktyczne teksty dla strzelców.",
  metaTitle: "Poradnik strzelca: szafa na broń i akcesoria",
  metaDescription:
    "Poradnik dla strzelców: porządek w szafie na broń i sejfie, magazynki, wyjazd na strzelnicę i druk 3D. Przeczytaj i dobierz uchwyty do swojej szafy.",
  feed: { title: "Poradnik 3DP", link: "Kanał RSS" },
  topicsLabel: "Tematy",
  allTopics: "Wszystkie",
  paginationLabel: "Strony poradnika",
  nothingYet: "Pierwsze artykuły są w przygotowaniu. Tymczasem zajrzyj do sklepu:",
  nothingYetLink: "Zobacz wszystkie produkty",
  article: {
    author: (name: string) => `Autor: ${name}`,
    published: (date: string) => `Opublikowano ${date}`,
    updated: (date: string) => `Zaktualizowano ${date}`,
    contents: "Spis treści",
    products: "Produkty z artykułu",
    similar: "Przeczytaj także",
  },
  // Below the products of a category.
  categoryHeading: "Z poradnika",
};
