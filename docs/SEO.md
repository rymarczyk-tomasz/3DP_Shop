# SEO – 3DP Shop

SEO jest dla tego sklepu priorytetem. Klienci szukają rozwiązań („uchwyt na pistolet do szafy”, „uchwyt na Glocka”), a nie marki 3DP. Każdy etap budowy musi spełniać zasady z tego dokumentu.

## 1. Słowa kluczowe (punkt wyjścia)

To lista startowa. Po starcie weryfikujemy ją w Google Search Console i Google Keyword Planner.

| Grupa | Przykładowe frazy |
|---|---|
| Uchwyty na broń | uchwyt magnetyczny na pistolet, uchwyt na pistolet do szafy, uchwyt na broń do sejfu, wieszak na pistolet, stojak na pistolety |
| Magazynki | uchwyt na magazynki, uchwyt magnetyczny na magazynek, organizer na magazynki, uchwyt na magazynki AR-15 |
| Konkretne modele (z pola „Pasuje do”) | uchwyt na Glock 17, uchwyt na Glock 19, uchwyt na CZ P-10, uchwyt na Walther P99 – tylko tam, gdzie produkt naprawdę pasuje |
| Organizacja | organizer na amunicję, organizacja szafy na broń, przechowywanie broni w domu |
| Akcesoria | uchwyt na słuchawki strzeleckie, uchwyt na latarkę taktyczną |
| Druk 3D | uchwyt druk 3D na zamówienie, projekt uchwytu na wymiar |

Zasada: **jedna strona = jedna główna fraza.** Strona kategorii celuje w frazę ogólną („uchwyty na magazynki”), a karta produktu w szczegółową („uchwyt magnetyczny na 3 magazynki”).

## 2. Struktura adresów i nawigacja

- Adresy: `/kategoria/uchwyty-na-pistolety`, `/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki`, `/poradnik/jak-przechowywac-bron-w-domu`. Małe litery, myślniki, bez polskich znaków, bez ID w adresie.
- Zmiana sluga w panelu admina tworzy trwałe przekierowanie ze starego adresu (tabela `Redirect`, kod 308 z `permanentRedirect()`, który Google traktuje jak 301).
- `/sklep` to lista wszystkich aktywnych produktów. Ma metadane, canonical, dane strukturalne i zasady paginacji takie jak kategoria, a prowadzą do niej hero, menu i stopka.
- Linki kategorii w menu są w HTML-u z serwera także wtedy, gdy są schowane pod „Sklep ▾”.
- Breadcrumbs na kategorii, `/sklep`, produkcie, artykule, stronach prawnych, `/kontakt` i `/na-zamowienie`, razem z danymi strukturalnymi `BreadcrumbList`.
- Linkowanie wewnętrzne: produkt → kategoria → powiązane produkty, artykuł → produkty, kategoria → artykuł poradnika.
- Sortowanie i filtry w parametrach (`?sort=`, filtr dostępności) mają `canonical` na wersję bez parametrów i `noindex`. Paginacja `?page=N` ma własny canonical.

## 3. Wymagania techniczne

- **Renderowanie na serwerze:** wszystkie strony publiczne to Server Components (SSG/ISR). Treść, cena i dostępność są w HTML-u bez JavaScriptu.
- **Metadane** przez `generateMetadata` dla każdej strony:
  - `title` maks. ~60 znaków, wzór: `{Nazwa produktu} – {główna cecha} | 3DP`,
  - `description` 140–160 znaków z korzyścią i wezwaniem do działania,
  - `canonical`, Open Graph i Twitter Card (zdjęcie produktu, kategorii lub okładka artykułu 1200×630, całe na jasnym tle),
    W HTML-u z serwera jest zawsze jeden `canonical`. Gdy ktoś kliknie link, zanim React przejmie stronę, znaczniki pierwszej strony mogą zostać w przeglądarce obok nowych, do przeładowania. To zachowanie Reacta i Next.js; robot, który pobiera adres od nowa, tego nie widzi.
  - pola SEO w panelu admina nadpisują wartości domyślne generowane automatycznie. Kopia produktu ich nie przejmuje, żeby dwie strony nie miały tego samego tytułu i opisu. Opis kopii trzeba zmienić przed publikacją.
- **Dane strukturalne (JSON-LD):**
  - `Product` z `Offer` (cena, waluta PLN, dostępność, `priceValidUntil` przy promocji), `brand: 3DP` i `sku`,
  - `AggregateRating` i `Review` tylko z opublikowanych opinii kupujących i tylko gdy jest co najmniej jedna (nigdy zmyślone, bez oceny z Allegro); opinia bez podpisu liczy się do średniej, ale nie ma jej w `Review`,
  - `ItemList` z adresami produktów na kategorii i `/sklep` (na dalszych stronach numeracja jest ciągła),
  - `BreadcrumbList`, `Organization` (logo, kontakt) na stronie głównej, `Article` w poradniku, `FAQPage` tam, gdzie jest sekcja FAQ,
  - `WebSite` z `SearchAction` dla wyszukiwarki sklepu.
- **sitemap.xml** generowana dynamicznie (produkty, kategorie, `/sklep`, opublikowane artykuły, `/na-zamowienie`, opublikowane dokumenty prawne i `/kontakt`, gdy ma dane kontaktowe; `lastModified`), **robots.txt** blokujący `/admin`, `/konto`, `/koszyk`, `/kasa`, `/zamowienie` i `/api`.
- `/zamowienie` ma dodatkowo `noindex`, a `/szukaj` ma `noindex, follow` bez blokady w `robots.txt`, bo Google musi móc odczytać tę dyrektywę.
- **Wydajność (Core Web Vitals) na mobile:** LCP < 2,5 s, CLS < 0,1, INP < 200 ms. Zdjęcia przez `next/image` (AVIF/WebP, wymiary, `priority` tylko dla zdjęcia LCP), fonty przez `next/font`, minimum JavaScriptu po stronie klienta. Zdjęcie hero z panelu jest elementem LCP: ładuje się z preload, `sizes="(min-width: 768px) 50vw, 100vw"` i w kadrze o stałych proporcjach.
- **Zdjęcia:** obowiązkowy `alt` przy każdym zdjęciu (pole wymagane w panelu admina, także dla zdjęcia hero). Nazwy plików są losowe, bo tak wymaga `docs/SECURITY.md`, a zdjęcie opisują `alt`, nazwa produktu i dane strukturalne.
- **Nagłówki:** dokładnie jeden `h1` na stronę, logiczna hierarchia `h2`/`h3`.
- **Język i region:** `<html lang="pl">`, `og:locale = pl_PL`.
- Strony 404 z wyszukiwarką i linkami do kategorii; brak „miękkich 404”.
- `availability` w JSON-LD: `InStock` dla produktu gotowego, `MadeToOrder` dla produktu na zamówienie. Produkt ze wstrzymaną sprzedażą dalej jest zaindeksowany z dostępnością `OutOfStock` (chyba że zostanie usunięty – wtedy trwałe przekierowanie do kategorii).

## 4. Treści

- **Opisy produktów pisane od nowa**, nie kopiowane z Allegro (duplikacja treści). Minimum 150–300 słów: do czego służy, gdzie się montuje, do czego pasuje, z czego jest zrobiony, co jest w zestawie, wymiary.
- Pole **„Pasuje do”** z konkretnymi modelami (tylko prawdziwymi). Ta treść trafia do opisu i do meta description.
- **Opis kategorii:** 2–3 zdania nad siatką produktów i dłuższy tekst z FAQ pod siatką.
- **FAQ** na kartach produktów i kategorii, np. „Czy magnes nie porysuje broni?”, „Jak zamontować uchwyt w szafie?”.
- **Opinie klientów** są w kodzie strony produktu, renderowane na serwerze. Włącza je właściciel (`docs/REQUIREMENTS.md`, „Opinie”). Strony formularza i rezygnacji mają `noindex`.

## 5. Poradnik (blog)

Sekcja `/poradnik`: artykuły przyciągające ruch z wyszukiwania informacyjnego, z linkami do produktów.

Pierwsze tematy:
1. Jak przechowywać broń w domu – przepisy i praktyka.
2. Jak zorganizować szafę na broń (sejf) – pomysły i uchwyty.
3. Uchwyt magnetyczny czy tradycyjny – co wybrać do szafy na broń.
4. Gdzie trzymać magazynki – organizacja w domu i na strzelnicy.
5. Co zabrać na strzelnicę – checklista dla początkujących.
6. Jak powstają nasze uchwyty – projekt i druk 3D (treść o marce, linki do „Na zamówienie”).

Teksty prawne (przechowywanie broni) muszą zgadzać się z aktualnymi przepisami. Najlepiej, żeby przed publikacją przeczytała je osoba z pozwoleniem albo prawnik.

Funkcje poradnika:
- artykuły w bazie (`Article`: tytuł, slug, lead, treść rich text, okładka, autor, daty, SEO, powiązane produkty), edytowane w panelu admina,
- lista z kategoriami lub tagami, strona artykułu ze spisem treści, `Article` JSON-LD, sekcją „Produkty z artykułu” i linkami do podobnych tekstów,
- artykuły w sitemap i w RSS (`/poradnik/rss.xml`).

Zasady (Etap 14b):
- Sześć pierwszych tematów czeka w panelu jako szkice z konspektem. Szkicu nie widzi nikt poza panelem, a artykułu z dopiskiem „TODO” nie da się opublikować.
- Lista z tematem (`?temat=`) ma `noindex` i canonical na `/poradnik`, a dalsze strony (`?page=N`) własny canonical. Pusty poradnik ma `noindex` i nie ma go w mapie strony ani w stopce.
- Kategoria pokazuje do 3 najnowszych artykułów o swoich produktach („Z poradnika”), tylko na pierwszej stronie listy, tak jak dłuższy opis i FAQ.
- Opisy w panelu nie są sprawdzane co do długości 140–160 znaków, bo pole ma tylko podpowiedź. Teksty w kodzie pilnuje test.

## 6. Po starcie

- Google Search Console: weryfikacja domeny, zgłoszenie sitemap i co tydzień przegląd fraz, CTR i błędów indeksowania.
- Profil firmy w Google (jako firma bez lokalu dla klientów, bo sklep nie ma odbioru osobistego).
- Google Merchant Center: darmowe wyświetlanie produktów w zakładce Zakupy. **Wstrzymane** do czasu sprawdzenia konta (`docs/LEGAL-TODO.md`, punkt 13). Feed `/feed/google.xml` powstanie po tej decyzji, a produkty na magazynki będą z niego wykluczone.
- Analityka (Plausible lub GA4) dopiero po zgodzie z banera cookies.
- Linki zewnętrzne: profil na Allegro z linkiem do sklepu, grupy i fora strzeleckie, kluby strzeleckie, YouTube lub Instagram z filmami z montażu.
