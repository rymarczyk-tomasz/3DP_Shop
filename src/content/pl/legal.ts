export type LegalPageContent = {
  path: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  sections: { heading: string; paragraphs: string[] }[];
};

// Templates, shown until the owner publishes the final text in the panel (docs/LEGAL-TODO.md, point
// 12). A place in capitals in square brackets is filled in from the store settings, and a
// paragraph where one stays empty is shown only in the panel (src/lib/legal/documents.ts).
export const legalContent = {
  inForce: (date: string) => `Obowiązuje od ${date}`,
};

export const legalPages = {
  terms: {
    path: "/regulamin",
    title: "Regulamin",
    metaTitle: "Regulamin sklepu | 3DP",
    metaDescription: "Regulamin sklepu internetowego 3DP.",
    sections: [
      {
        heading: "Sprzedawca",
        paragraphs: [
          "Sklep internetowy 3DP prowadzi [NAZWA FIRMY], [ADRES], NIP [NIP].",
          "REGON: [REGON]",
          "E-mail: [E-MAIL]",
          "Telefon: [TELEFON]",
        ],
      },
      {
        heading: "Składanie zamówień",
        paragraphs: [
          "Zamówienie można złożyć bez zakładania konta. Do realizacji potrzebujemy imienia i nazwiska, adresu e-mail, numeru telefonu oraz adresu dostawy albo wybranego paczkomatu.",
          "Umowa sprzedaży zostaje zawarta z chwilą kliknięcia przycisku „Zamawiam i płacę”. Potwierdzenie zamówienia wysyłamy e-mailem.",
          "Ceny podane w sklepie są cenami brutto w złotych polskich i zawierają podatek VAT. Koszt dostawy jest widoczny przed złożeniem zamówienia.",
        ],
      },
      {
        heading: "Płatności",
        paragraphs: [
          "Za zamówienie można zapłacić BLIK-iem, płatnością online (szybki przelew lub karta) za pośrednictwem Przelewy24 (PayPro S.A.) albo przelewem tradycyjnym na rachunek sprzedawcy.",
          "Na płatność online i BLIK masz 30 minut od złożenia zamówienia, a na przelew tradycyjny 3 dni. Po tym czasie nieopłacone zamówienie zostaje anulowane.",
          "Płatność za pobraniem nie jest dostępna.",
        ],
      },
      {
        heading: "Dostawa i czas realizacji",
        paragraphs: [
          "Wysyłamy zamówienia na terenie Polski: do paczkomatu InPost, kurierem InPost albo kurierem DPD.",
          "Produkty gotowe wysyłamy w ciągu 24–48 godzin od zaksięgowania płatności. Produkty „na zamówienie” wysyłamy w czasie podanym przy produkcie. Czas wysyłki zamówienia to najdłuższy czas spośród zamówionych produktów.",
          "Sklep nie prowadzi odbioru osobistego.",
        ],
      },
      {
        heading: "Odstąpienie od umowy i reklamacje",
        paragraphs: [
          "Konsument może odstąpić od umowy w ciągu 14 dni od otrzymania towaru, bez podawania przyczyny. Szczegóły są na stronie „Zwroty i reklamacje”.",
          "[WYŁĄCZENIA PRAWA ODSTĄPIENIA, np. produkty wykonane według specyfikacji klienta – do potwierdzenia przez prawnika]",
        ],
      },
      {
        heading: "Postanowienia końcowe",
        paragraphs: ["[TREŚĆ DO UZUPEŁNIENIA PRZEZ PRAWNIKA]"],
      },
    ],
  },
  privacy: {
    path: "/polityka-prywatnosci",
    title: "Polityka prywatności",
    metaTitle: "Polityka prywatności | 3DP",
    metaDescription: "Jak sklep 3DP przetwarza dane osobowe klientów.",
    sections: [
      {
        heading: "Administrator danych",
        paragraphs: [
          "Administratorem danych jest [NAZWA FIRMY], [ADRES].",
          "W sprawach danych osobowych napisz na [E-MAIL].",
        ],
      },
      {
        heading: "Jakie dane zbieramy i po co",
        paragraphs: [
          "Przy zamówieniu: imię i nazwisko, e-mail, telefon, adres dostawy lub paczkomat, a przy fakturze dane firmy i NIP. Przetwarzamy je, żeby zrealizować umowę (art. 6 ust. 1 lit. b RODO) i wystawić dokumenty księgowe (art. 6 ust. 1 lit. c RODO).",
          "Przy zapytaniu o projekt na wymiar: e-mail, opis oraz opcjonalnie telefon i zdjęcia. Przetwarzamy je, żeby odpowiedzieć i przygotować wycenę (art. 6 ust. 1 lit. b RODO).",
          "Nie pytamy o numer pozwolenia na broń ani o model posiadanej broni.",
          "Newsletter wysyłamy tylko po wyrażeniu zgody, którą można wycofać w każdej chwili.",
        ],
      },
      {
        heading: "Komu przekazujemy dane",
        paragraphs: [
          "Tylko w zakresie potrzebnym do realizacji zamówienia: operatorowi płatności Przelewy24 (PayPro S.A.), firmie wysyłkowej Furgonetka i przewoźnikom (InPost, DPD), dostawcy systemu faktur Fakturownia, dostawcy hostingu i poczty e-mail.",
        ],
      },
      {
        heading: "Jak długo przechowujemy dane",
        paragraphs: [
          "Dane zamówień przez okres wymagany przepisami podatkowymi (5 lat). Nieopłacone koszyki i nieaktywne, niepotwierdzone konta usuwamy po 30 dniach. Zapytania o projekt na wymiar, z których nie powstało zamówienie, usuwamy razem ze zdjęciami po 12 miesiącach.",
        ],
      },
      {
        heading: "Twoje prawa",
        paragraphs: [
          "Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przeniesienia oraz sprzeciwu, a także prawo skargi do Prezesa UODO.",
          "[TREŚĆ DO SPRAWDZENIA PRZEZ PRAWNIKA]",
        ],
      },
    ],
  },
  returns: {
    path: "/zwroty",
    title: "Zwroty i reklamacje",
    metaTitle: "Zwroty i reklamacje | 3DP",
    metaDescription: "Jak zwrócić produkt albo złożyć reklamację w sklepie 3DP.",
    sections: [
      {
        heading: "Zwrot w ciągu 14 dni",
        paragraphs: [
          "Możesz odstąpić od umowy w ciągu 14 dni od otrzymania paczki, bez podawania przyczyny.",
          "Napisz do nas na [E-MAIL], podając numer zamówienia.",
          "Zwracamy pieniądze w ciągu 14 dni od otrzymania oświadczenia, tą samą metodą płatności. Możemy wstrzymać zwrot do czasu otrzymania towaru.",
          "[ADRES DO ZWROTÓW] [KOSZT ODESŁANIA – do decyzji właściciela] [WZÓR FORMULARZA ODSTĄPIENIA – Etap 14]",
        ],
      },
      {
        heading: "Reklamacje",
        paragraphs: [
          "Jeśli produkt ma wadę, złóż reklamację z numerem zamówienia, opisem problemu i zdjęciem. Odpowiemy w ciągu 14 dni.",
          "Napisz na [E-MAIL].",
        ],
      },
    ],
  },
  deliveryAndPayments: {
    path: "/dostawa-i-platnosci",
    title: "Dostawa i płatności",
    metaTitle: "Dostawa i płatności | 3DP",
    metaDescription: "Metody dostawy, czas wysyłki i sposoby płatności w sklepie 3DP.",
    sections: [
      {
        heading: "Metody dostawy",
        paragraphs: [
          "InPost Paczkomat, kurier InPost i kurier DPD. Aktualne ceny widzisz w kasie przed złożeniem zamówienia.",
          "Przy zamówieniu od [PRÓG DARMOWEJ DOSTAWY] dostawa jest darmowa.",
          "Nie prowadzimy odbioru osobistego.",
        ],
      },
      {
        heading: "Czas wysyłki",
        paragraphs: [
          "Produkty gotowe wysyłamy w ciągu 24–48 godzin od zaksięgowania płatności, a produkty „na zamówienie” w czasie podanym przy produkcie.",
        ],
      },
      {
        heading: "Płatności",
        paragraphs: [
          "BLIK, płatność online (szybki przelew lub karta) i przelew tradycyjny. Na płatność online i BLIK masz 30 minut, a na przelew tradycyjny 3 dni od złożenia zamówienia.",
        ],
      },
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
        paragraphs: [
          "E-mail: [E-MAIL]",
          "Telefon: [TELEFON]",
          "[NAZWA FIRMY], [ADRES]",
          "NIP: [NIP]",
        ],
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
        "Napisz, co chcesz przechowywać i ile masz miejsca wewnątrz szafy lub sejfu. Możesz dodać zdjęcia albo szkic z wymiarami.",
      ],
    },
    {
      heading: "Wolisz napisać lub zadzwonić?",
      paragraphs: ["E-mail: [E-MAIL]", "Telefon: [TELEFON]"],
    },
  ],
} satisfies Omit<LegalPageContent, "path"> & { path: string };
