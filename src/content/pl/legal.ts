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
    metaDescription:
      "Regulamin sklepu internetowego 3DP: składanie zamówień, płatności, dostawa, odstąpienie od umowy i reklamacje. Przeczytaj, zanim złożysz zamówienie.",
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
    metaDescription:
      "Jak sklep 3DP przetwarza dane osobowe: jakie dane zbieramy przy zamówieniu, komu je przekazujemy, jak długo je trzymamy i jakie masz prawa. Sprawdź.",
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
          "Newsletter wysyłamy tylko po wyrażeniu zgody. Przy zakupie bez konta trzeba jeszcze potwierdzić adres linkiem z e-maila. Zgodę można wycofać w każdej chwili: linkiem w newsletterze, na stronie „Rezygnacja z newslettera” albo w ustawieniach konta.",
          "E-mail z prośbą o opinię o kupionych produktach wysyłamy tylko po wyrażeniu osobnej zgody. Zgodę można wycofać linkiem w tej wiadomości. Jeśli wystawisz opinię, pokażemy w sklepie ocenę, treść i podpis, który podasz.",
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
          "Dane zamówień przez okres wymagany przepisami podatkowymi (5 lat). Nieopłacone koszyki i nieaktywne, niepotwierdzone konta usuwamy po 30 dniach. Zapytania o projekt na wymiar, z których nie powstało zamówienie, usuwamy razem ze zdjęciami po 12 miesiącach. Adres podany do newslettera, ale niepotwierdzony, usuwamy po 7 dniach. Odrzucone opinie usuwamy po 12 miesiącach, a opublikowane zostają w sklepie; po usunięciu danych klienta są bez podpisu.",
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
    metaDescription:
      "Jak zwrócić produkt kupiony w sklepie 3DP albo złożyć reklamację: terminy, adres, zwrot pieniędzy i wzór formularza odstąpienia. Sprawdź, co zrobić.",
    sections: [
      {
        heading: "Zwrot w ciągu 14 dni",
        paragraphs: [
          "Możesz odstąpić od umowy w ciągu 14 dni od otrzymania paczki, bez podawania przyczyny.",
          "Kliknij „Odstąp od umowy” pod tym tekstem, na dole każdej strony albo przy zamówieniu na koncie. Konto nie jest potrzebne. Potwierdzenie wyślemy od razu e-mailem.",
          "Możesz też napisać do nas na [E-MAIL], podając numer zamówienia.",
          "Zwracamy pieniądze w ciągu 14 dni od otrzymania oświadczenia, tą samą metodą płatności. Możemy wstrzymać zwrot do czasu otrzymania towaru.",
          "Oświadczenie możesz napisać własnymi słowami albo na wzorze formularza odstąpienia, który znajdziesz pod tym tekstem.",
          "[ADRES DO ZWROTÓW] [KOSZT ODESŁANIA – do decyzji właściciela]",
        ],
      },
      {
        heading: "Reklamacje",
        paragraphs: [
          "Jeśli produkt ma wadę, otwórz swoje zamówienie i kliknij „Zgłoś reklamację”. Zamówienie znajdziesz na koncie albo przez link z e-maila. Nie masz linku? Kliknij „Znajdź zamówienie” pod tym tekstem.",
          "Opisz wadę. Odpowiemy w ciągu 14 dni.",
          "Możesz też napisać na [E-MAIL] i dołączyć zdjęcia.",
        ],
      },
    ],
  },
  cookies: {
    path: "/polityka-cookies",
    title: "Polityka cookies",
    metaTitle: "Polityka cookies | 3DP",
    metaDescription:
      "Jakich plików cookies używa sklep 3DP, do czego są potrzebne i jak długo działają. Sprawdź listę i zmień swój wybór w dowolnej chwili na tej stronie.",
    sections: [
      {
        heading: "Czym są pliki cookies",
        paragraphs: [
          "To małe pliki, które strona zapisuje w Twojej przeglądarce. Podobnie działa pamięć lokalna przeglądarki. Poniżej opisujemy jedno i drugie.",
        ],
      },
      {
        heading: "Niezbędne",
        paragraphs: [
          "Bez nich sklep nie działa, dlatego nie pytamy o zgodę. Nie służą do śledzenia.",
          "Koszyk (__Host-cart): pamięta zawartość koszyka przez 30 dni.",
          "Nieopłacone zamówienie (__Host-pending-order): pozwala wrócić do płatności online przez 24 godziny.",
          "Logowanie (nazwy zaczynające się od __Secure-better-auth): utrzymują zalogowanie i chronią logowanie, także przez Google i z kodem z aplikacji.",
          "Znane urządzenie (__Host-device): przez rok pozwala rozpoznać logowanie z nowego urządzenia i ostrzec o nim e-mailem.",
          "Motyw (pamięć lokalna, theme): pamięta wybór jasnego albo ciemnego motywu.",
          "Twój wybór w sprawie cookies (__Host-consent): przez 6 miesięcy pamięta, czy zgadzasz się na [NARZĘDZIE ANALITYCZNE].",
        ],
      },
      {
        heading: "Analityczne",
        paragraphs: [
          "Za Twoją zgodą używamy narzędzia [NARZĘDZIE ANALITYCZNE], żeby wiedzieć, które strony sklepu są odwiedzane. Bez zgody jego skrypt w ogóle się nie ładuje. Nie mierzymy koszyka, kasy, zamówień, logowania ani konta.",
          "Zgodę na [NARZĘDZIE ANALITYCZNE] możesz wycofać w każdej chwili przyciskiem „Ustawienia cookies” pod tym tekstem albo w stopce. To tak samo proste jak jej udzielenie.",
        ],
      },
      {
        heading: "Mapa paczkomatów",
        paragraphs: [
          "Jeśli w kasie albo na koncie klikniesz „Wybierz na mapie”, wczytamy mapę z serwisu furgonetka.pl. Dopiero wtedy Twoja przeglądarka łączy się z tym serwisem i może on zapisać własne dane w przeglądarce. Paczkomat możesz też wybrać z listy, bez mapy.",
        ],
      },
      {
        heading: "Ustawienia przeglądarki",
        paragraphs: [
          "Pliki cookies możesz usunąć albo zablokować w ustawieniach przeglądarki. Bez niezbędnych nie zadziałają koszyk ani logowanie.",
          "[TREŚĆ DO SPRAWDZENIA PRZEZ PRAWNIKA]",
        ],
      },
    ],
  },
  deliveryAndPayments: {
    path: "/dostawa-i-platnosci",
    title: "Dostawa i płatności",
    metaTitle: "Dostawa i płatności | 3DP",
    metaDescription:
      "Paczkomat InPost, kurier InPost i DPD oraz płatność BLIK, online lub przelewem. Sprawdź metody dostawy, czas wysyłki i płatności w sklepie 3DP.",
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
    metaDescription:
      "Masz pytanie o uchwyt, zamówienie albo projekt na wymiar? Napisz lub zadzwoń do sklepu 3DP. Tu znajdziesz e-mail, telefon i dane firmy sprzedawcy.",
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

export const contactContent = {
  // In the footer.
  linkLabel: "Dane kontaktowe",
  // Below the details, which may still be missing.
  aboutOrder:
    "Pytanie o zamówienie? Otwórz je: sprawdzisz tam status, dokończysz płatność i zgłosisz zwrot.",
  aboutProject: "Pytanie o projekt na wymiar albo większą ilość? Wyślij zapytanie.",
};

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
