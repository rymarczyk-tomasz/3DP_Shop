import type { RichBlock, RichInline, RichText } from "../src/lib/types/rich-text";

// The first articles of the guide (docs/SEO.md, section 5) as outlines for the owner to write out.
// Drafts, also in production. Every "TODO(owner)" is a question or a fact to settle, and an article
// with one cannot be published (src/lib/guide/ready.ts).

export type GuideDraft = {
  slug: string;
  title: string;
  lead: string;
  topics: string[];
  seoTitle: string;
  seoDescription: string;
  body: RichText;
};

const text = (value: string): RichInline[] => [{ type: "text", text: value }];
const h2 = (value: string): RichBlock => ({
  type: "heading",
  attrs: { level: 2 },
  content: text(value),
});
const h3 = (value: string): RichBlock => ({
  type: "heading",
  attrs: { level: 3 },
  content: text(value),
});
const p = (value: string): RichBlock => ({ type: "paragraph", content: text(value) });
const todo = (value: string): RichBlock => p(`TODO(owner): ${value}`);
const list = (...items: string[]): RichBlock => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [p(item)] })),
});
const customOrderLink: RichBlock = {
  type: "paragraph",
  content: [
    ...text("Potrzebujesz innego wymiaru albo układu? "),
    {
      type: "text",
      text: "Napisz do nas przez stronę „Na zamówienie”",
      marks: [{ type: "link", attrs: { href: "/na-zamowienie" } }],
    },
    ...text("."),
  ],
};
const body = (...content: RichBlock[]): RichText => ({ type: "doc", content });

export const guideDrafts: readonly GuideDraft[] = [
  {
    slug: "jak-przechowywac-bron-w-domu",
    title: "Jak przechowywać broń w domu – przepisy i praktyka",
    lead: "Co mówią przepisy o przechowywaniu broni w domu i jak ułożyć ją w szafie, żeby porządek trzymał się dłużej niż tydzień.",
    topics: ["Przepisy", "Szafa na broń"],
    seoTitle: "Jak przechowywać broń w domu – przepisy i praktyka",
    seoDescription:
      "Przechowywanie broni w domu krok po kroku: co sprawdzić w przepisach, jaka szafa lub sejf, co z amunicją i jak utrzymać porządek w środku szafy.",
    body: body(
      todo(
        "cały artykuł przed publikacją czyta prawnik albo osoba z pozwoleniem (docs/LEGAL-TODO.md, punkt 9). Podaj datę, na którą sprawdzono przepisy.",
      ),
      h2("Co mówią przepisy"),
      todo(
        "opisz wymagania aktualnego rozporządzenia o przechowywaniu broni i podlinkuj jego tekst: wymagana klasa urządzenia, stan broni i magazynka na czas przechowywania, wyjątki.",
      ),
      h2("Szafa czy sejf"),
      h3("Na co patrzeć przy zakupie"),
      todo(
        "wymień cechy, które warto sprawdzić: klasa i certyfikat, wymiary w środku, waga, sposób kotwienia. Potwierdź każdą z przepisami lub producentem.",
      ),
      h3("Gdzie postawić szafę"),
      todo("miejsce w domu, wilgoć, mocowanie do ściany lub podłogi."),
      h2("Amunicja i magazynki"),
      todo(
        "sprawdź w przepisach, jak przechowuje się amunicję i magazynki, i opisz to z podstawą.",
      ),
      h2("Porządek w środku szafy"),
      p(
        "Stałe miejsce dla każdej rzeczy sprawia, że nic nie leży jedno na drugim, a przy wyjmowaniu nie trzeba przekładać całej zawartości.",
      ),
      todo("dodaj własne zdjęcie szafy i 2–3 rady z praktyki o montażu uchwytów wewnątrz szafy."),
      h2("Kto ma dostęp do szafy"),
      todo("domownicy, dzieci, klucze i kody: opisz praktykę i sprawdź wymagania w przepisach."),
    ),
  },
  {
    slug: "jak-zorganizowac-szafe-na-bron",
    title: "Jak zorganizować szafę na broń – pomysły i uchwyty",
    lead: "Szafa na broń szybko robi się za mała. Zobacz, jak wykorzystać ściany, drzwi i półki, żeby wszystko miało swoje miejsce.",
    topics: ["Szafa na broń", "Uchwyty"],
    seoTitle: "Organizacja szafy na broń – pomysły i uchwyty",
    seoDescription:
      "Jak zorganizować szafę na broń lub sejf: plan, wykorzystanie ścian i drzwi, uchwyty na pistolety i magazynki oraz miejsce na akcesoria. Praktyczne pomysły.",
    body: body(
      h2("Zacznij od wyjęcia wszystkiego"),
      p("Zmierz wnętrze szafy i spisz, co ma się w niej zmieścić. Dopiero potem planuj uchwyty."),
      list(
        "wysokość, szerokość i głębokość w środku",
        "miejsca bez półek i na drzwiach",
        "co wyjmujesz najczęściej",
      ),
      h2("Ściany i drzwi"),
      todo("opisz montaż uchwytów na wkręty i na taśmę wewnątrz szafy, z własnym zdjęciem."),
      todo(
        "sprawdź, czy wiercenie w szafie nie wpływa na jej certyfikat lub gwarancję, i napisz to z podstawą.",
      ),
      h2("Pistolety"),
      todo("ile miejsca potrzebuje jeden uchwyt, jaki odstęp zostawić, przykładowy układ."),
      h2("Magazynki i akcesoria"),
      todo("przykładowy układ magazynków, narzędzi i środków do czyszczenia."),
      h2("Przykładowe układy"),
      h3("Mały sejf"),
      todo("układ z wymiarami i zdjęciem."),
      h3("Wysoka szafa"),
      todo("układ z wymiarami i zdjęciem."),
      customOrderLink,
    ),
  },
  {
    slug: "uchwyt-magnetyczny-czy-tradycyjny",
    title: "Uchwyt magnetyczny czy tradycyjny – co wybrać do szafy",
    lead: "Magnes, haczyk czy półka? Porównujemy sposoby na pistolet wewnątrz szafy na broń i podpowiadamy, kiedy który ma sens.",
    topics: ["Uchwyty", "Szafa na broń"],
    seoTitle: "Uchwyt magnetyczny czy tradycyjny do szafy na broń",
    seoDescription:
      "Uchwyt magnetyczny czy tradycyjny do szafy na broń? Porównanie montażu, miejsca, wygody i ochrony powierzchni oraz podpowiedź, co wybrać do swojej szafy.",
    body: body(
      h2("Jak działa uchwyt magnetyczny"),
      todo("opisz budowę naszego uchwytu: magnes, osłona, materiał, sprawdzony udźwig."),
      h2("Jak działa uchwyt tradycyjny"),
      todo("opisz haczyki, półki i pręty: co trzyma broń i czego dotyka."),
      h2("Porównanie"),
      h3("Miejsce w szafie"),
      todo("porównaj zajmowane miejsce na podstawie własnych pomiarów."),
      h3("Montaż"),
      todo("wkręty, taśma, własny magnes: co pasuje do jakiej ściany szafy."),
      h3("Ochrona powierzchni"),
      todo("czy magnes lub tworzywo może zostawić ślad: opisz tylko to, co sprawdziliście."),
      h2("Co wybrać"),
      todo("2–3 krótkie rekomendacje w zależności od szafy i liczby pistoletów."),
    ),
  },
  {
    slug: "gdzie-trzymac-magazynki",
    title: "Gdzie trzymać magazynki – w domu i na strzelnicy",
    lead: "Magazynki lubią znikać na dnie szafy i torby. Oto kilka sposobów, żeby zawsze było wiadomo, gdzie są i który jest który.",
    topics: ["Magazynki", "Szafa na broń", "Strzelnica"],
    seoTitle: "Gdzie trzymać magazynki – w domu i na strzelnicy",
    seoDescription:
      "Gdzie trzymać magazynki w domu i na strzelnicy? Organizacja w szafie na broń, opisywanie magazynków i pakowanie torby, żeby każdy był pod ręką.",
    body: body(
      h2("W domu"),
      todo(
        "sprawdź w przepisach, jak przechowuje się magazynki i amunicję, i podaj podstawę (docs/LEGAL-TODO.md, punkt 9).",
      ),
      h3("Uchwyty na ścianie szafy"),
      todo("jak rozmieścić uchwyty na magazynki wewnątrz szafy, ze zdjęciem."),
      h3("Pudełko lub szuflada"),
      todo("kiedy wystarczy pudełko i jak je podzielić."),
      h2("Na strzelnicy"),
      todo("ładownice, torba, stół na stanowisku: co sprawdza się w praktyce."),
      h2("Jak oznaczać magazynki"),
      p(
        "Numer lub kolor na stopce pomaga od razu rozpoznać magazynek, który się zacina, i odłożyć go do sprawdzenia.",
      ),
      todo("dodaj własny sposób oznaczania i zdjęcie."),
    ),
  },
  {
    slug: "co-zabrac-na-strzelnice",
    title: "Co zabrać na strzelnicę – lista dla początkujących",
    lead: "Pierwsza wizyta na strzelnicy? Sprawdź, co spakować, czego nie trzeba kupować od razu i co zwykle jest na miejscu.",
    topics: ["Strzelnica"],
    seoTitle: "Co zabrać na strzelnicę – lista dla początkujących",
    seoDescription:
      "Co zabrać na strzelnicę za pierwszym razem? Lista dla początkujących: dokumenty, ochrona oczu i słuchu, ubranie, broń i magazynki oraz rzeczy po strzelaniu.",
    body: body(
      h2("Dokumenty"),
      todo(
        "jakie dokumenty są potrzebne przy własnej broni, a jakie przy broni strzelnicy. Podaj podstawę i odeślij do regulaminu strzelnicy.",
      ),
      h2("Ochrona oczu i słuchu"),
      p(
        "Okulary i ochronniki słuchu to podstawa. Wiele strzelnic wypożycza je na miejscu, ale własne lepiej pasują.",
      ),
      todo("potwierdź, co zwykle zapewnia strzelnica, i dodaj radę o doborze."),
      h2("Ubranie"),
      todo("buty, czapka z daszkiem, bluza bez szerokiego dekoltu: krótko, dlaczego."),
      h2("Broń, magazynki i amunicja"),
      todo("transport broni i amunicji: opisz według aktualnych przepisów, z podstawą."),
      h2("Przydatne drobiazgi"),
      list(
        "ładowarka do magazynków",
        "marker do opisania tarcz i magazynków",
        "ręcznik lub mata na stół",
        "woda",
      ),
      todo("uzupełnij listę z własnej praktyki."),
      h2("Po strzelaniu"),
      todo("mycie rąk, czyszczenie, odłożenie wszystkiego na miejsce w szafie."),
    ),
  },
  {
    slug: "jak-powstaja-nasze-uchwyty",
    title: "Jak powstają nasze uchwyty – projekt i druk 3D",
    lead: "Od pomysłu, przez kolejne prototypy, po gotowy uchwyt w paczce. Zajrzyj do naszego warsztatu druku 3D.",
    topics: ["Druk 3D", "Uchwyty"],
    seoTitle: "Jak powstają nasze uchwyty – projekt i druk 3D",
    seoDescription:
      "Jak powstają nasze uchwyty: pomysł, projekt 3D, prototypy, wybór materiału, druk i kontrola przed wysyłką. Zobacz, jak zamówić uchwyt na wymiar.",
    body: body(
      h2("Pomysł i pomiary"),
      todo("skąd biorą się pomysły na nowe uchwyty i jak mierzycie broń oraz szafę."),
      h2("Projekt i prototypy"),
      todo("program, liczba prób, co zwykle się zmienia. Dodaj zdjęcie prototypów."),
      h2("Materiał"),
      todo(
        "z czego drukujecie i dlaczego. Tylko właściwości, które potwierdza producent materiału.",
      ),
      h2("Druk"),
      todo("ile trwa wydruk jednego uchwytu, jakie macie drukarki, zdjęcie z warsztatu."),
      h2("Kontrola i pakowanie"),
      todo("co sprawdzacie przed wysyłką."),
      h2("Uchwyt na wymiar"),
      customOrderLink,
      todo("jeden przykład zamówienia na wymiar, za zgodą klienta i bez jego danych."),
    ),
  },
];
