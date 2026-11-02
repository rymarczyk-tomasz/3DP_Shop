export type LegalPageContent = {
  path: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  sections: { heading: string; paragraphs: string[] }[];
};

// TODO(owner): stage 14 replaces these templates with text checked by a lawyer
// (docs/LEGAL-TODO.md, point 12).
export const legalPages = {
  terms: {
    path: "/regulamin",
    title: "Regulamin",
    metaTitle: "Regulamin sklepu | 3DP",
    metaDescription: "Regulamin sklepu internetowego 3DP.",
    sections: [
      { heading: "Sprzedawca", paragraphs: ["[DANE FIRMY, NIP, ADRES]"] },
      { heading: "Zamówienia i płatności", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
      { heading: "Dostawa", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
      { heading: "Odstąpienie od umowy i reklamacje", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
    ],
  },
  privacy: {
    path: "/polityka-prywatnosci",
    title: "Polityka prywatności",
    metaTitle: "Polityka prywatności | 3DP",
    metaDescription: "Jak sklep 3DP przetwarza dane osobowe klientów.",
    sections: [
      { heading: "Administrator danych", paragraphs: ["[DANE FIRMY, ADRES, KONTAKT]"] },
      { heading: "Zakres i cele przetwarzania", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
      { heading: "Twoje prawa", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
    ],
  },
  returns: {
    path: "/zwroty",
    title: "Zwroty i reklamacje",
    metaTitle: "Zwroty i reklamacje | 3DP",
    metaDescription: "Jak zwrócić produkt albo złożyć reklamację w sklepie 3DP.",
    sections: [
      { heading: "Zwrot w ciągu 14 dni", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
      { heading: "Reklamacje", paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA]"] },
    ],
  },
  contact: {
    path: "/kontakt",
    title: "Kontakt",
    metaTitle: "Kontakt | 3DP",
    metaDescription: "Skontaktuj się ze sklepem 3DP.",
    sections: [
      {
        heading: "Napisz do nas",
        paragraphs: ["E-mail: [E-MAIL]", "Telefon: [TELEFON]", "[DANE FIRMY, ADRES]"],
      },
    ],
  },
} satisfies Record<string, LegalPageContent>;

export const customOrderContent = {
  path: "/na-zamowienie",
  title: "Na zamówienie",
  metaTitle: "Uchwyty na wymiar – projekt i druk 3D na zamówienie | 3DP",
  metaDescription:
    "Potrzebujesz uchwytu na wymiar? Zaprojektujemy i wydrukujemy go w 3D. Napisz, co chcesz przechowywać wewnątrz szafy lub sejfu, a przygotujemy propozycję.",
  sections: [
    {
      heading: "Projekt na wymiar",
      paragraphs: [
        "Nie znalazłeś uchwytu dla swojego sprzętu albo potrzebujesz większej ilości? Projektujemy i drukujemy na zamówienie.",
        "Napisz, jaki sprzęt chcesz przechowywać i ile masz miejsca wewnątrz szafy lub sejfu.",
      ],
    },
    {
      heading: "Jak się z nami skontaktować",
      // TODO(owner): contact e-mail and phone number. The request form arrives in stage 12.
      paragraphs: ["E-mail: [E-MAIL]", "Telefon: [TELEFON]"],
    },
  ],
} satisfies Omit<LegalPageContent, "path"> & { path: string };
