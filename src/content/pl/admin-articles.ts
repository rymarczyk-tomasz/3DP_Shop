import type { ArticleActionRefusal } from "@/lib/types/admin-articles";
import { adminFailures } from "./admin";

// /admin/poradnik, stage 14b.

const refusals: Record<ArticleActionRefusal, string> = {
  not_found: "Nie ma już takiego artykułu.",
  article_changed:
    "Ktoś zapisał ten artykuł w innej karcie albo na liście, odkąd ją otwarto. Nic nie zostało nadpisane. Sprawdź zapisaną wersję i spróbuj jeszcze raz.",
  not_ready:
    "Tego artykułu nie można jeszcze opublikować: nie ma treści albo zawiera miejsca oznaczone TODO. Uzupełnij go w edycji.",
  slug_taken: "Ten adres ma już inny artykuł.",
  slug_redirected: "Ten adres przekierowuje na inną stronę. Wpisz inny.",
  photo_missing:
    "Któregoś ze zdjęć nie ma już na serwerze. Usuń je z okładki lub treści i dodaj ponownie.",
  product_missing: "Któregoś z wybranych produktów już nie ma. Odśwież stronę i wybierz ponownie.",
};

export const articleActionErrors = { ...adminFailures, ...refusals };

export const adminArticlesContent = {
  title: "Poradnik",
  list: {
    caption: "Artykuły poradnika od najnowszego",
    article: "Artykuł",
    dates: "Data",
    published: "Opublikowany",
    actions: "Akcje",
    empty: "Nie ma jeszcze artykułów.",
    draft: "Szkic",
    hidden: "Ukryty",
    publishedAt: (date: string) => `Opublikowano ${date}`,
    updatedAt: (date: string) => `Zmieniono ${date}`,
    publishedArticle: (title: string) => `Opublikowany: ${title}`,
  },
  pagination: "Strony listy artykułów",
  deletion: {
    title: "Usunąć artykuł?",
    description: (title: string, wasPublished: boolean) =>
      `Artykułu „${title}” nie da się przywrócić.${
        wasPublished ? " Jego adres przekieruje na stronę poradnika." : ""
      }`,
    submit: "Usuń artykuł",
  },
  notices: {
    published: (title: string, published: boolean) =>
      published
        ? `Artykuł „${title}” jest w poradniku.`
        : `Artykułu „${title}” nie ma już w poradniku.`,
    deleted: (title: string) => `Usunięto artykuł „${title}”.`,
  },
};
