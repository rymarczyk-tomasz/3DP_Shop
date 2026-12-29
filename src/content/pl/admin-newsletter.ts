import { plural } from "./plural";

// /admin/newsletter, stage 14d.

export const adminNewsletterContent = {
  title: "Newsletter",
  intro:
    "Sklep zbiera zgody, a newsletter wysyłasz z programu do wysyłki, do którego wczytasz ten plik.",
  freshFile:
    "Pobierz nowy plik przed każdą wysyłką. Ktoś mógł się w międzyczasie wypisać, a do niego nie wolno już pisać.",
  unsubscribeLink:
    "Każdy adres ma w pliku własny link wypisania. Wstaw go do treści każdej wiadomości.",
  total: (count: number) =>
    `${count} ${plural(count, { one: "zapisany adres", few: "zapisane adresy", many: "zapisanych adresów" })}`,
  list: {
    caption: "Adresy zapisane na newsletter",
    email: "E-mail",
    consent: "Data zgody",
    source: "Skąd zgoda",
    unknown: "brak danych",
    empty:
      "Nikt nie jest jeszcze zapisany. Klient zapisuje się w kasie, przy zakładaniu konta albo w ustawieniach konta.",
  },
  pagination: "Strony listy newslettera",
  search: {
    label: "Szukaj adresu",
    placeholder: "Część adresu e-mail…",
    tooShort: "Wpisz co najmniej 2 znaki.",
  },
  export: {
    button: "Pobierz listę (CSV)",
    pending: "Przygotowuję plik…",
    done: "Plik jest gotowy. Zawiera dane osobowe, więc usuń go z komputera po wysyłce.",
    fileName: (day: string) => `newsletter-${day}.csv`,
    columns: {
      email: "E-mail",
      consentAt: "Data zgody",
      source: "Skąd zgoda",
      unsubscribeUrl: "Link wypisania",
    },
  },
};
