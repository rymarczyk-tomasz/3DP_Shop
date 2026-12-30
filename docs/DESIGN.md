# Design – 3DP Shop

Źródło: projekt na kanwie „Sklep 3DP – propozycje”, strona **„Sklep A5 (wybrany)”** (ciemny i jasny motyw) oraz strony **„Panel klienta”** i **„Panel admina”**. Eksporty PNG ekranów są w `docs/design/screens/`. Gdy ekran różni się od tego dokumentu, wygrywa ten dokument. Różnice są opisane w `docs/design/screens/README.md`.

Tokeny (kolory, fonty, promienie) są w `design/tokens.css`. **Komponenty nie mogą mieć wpisanych hexów.**

## Kontrast (WCAG AA w obu motywach)

| Rola | Klasa | Na czym | Minimum |
|---|---|---|---|
| Tekst główny, opisy, placeholdery | `text-text`, `text-muted` | `bg`, `surface`, `surface-2`, tła panelu admina | 4,5:1 |
| Linki i tekst w kolorze akcentu | `text-accent-text` | jak wyżej | 4,5:1 |
| Tekst statusów | `text-success`, `text-danger`, `text-info` | jak wyżej i własne tła `*-soft` | 4,5:1 |
| Tekst na przycisku głównym | `text-on-accent` | `bg-accent` | 4,5:1 |
| Tekst na plakietce | `text-accent-soft-text` | `bg-accent-soft` | 4,5:1 |
| Granice pól i kontrolek | `border-border-strong` | `bg`, `surface`, `surface-2`, tła panelu admina | 3:1 |
| Paski, radio, switch, focus, aktywne obramowania | `accent-ui` | jak wyżej i `accent-soft` | 3:1 |
| Obramowanie przycisku niebezpiecznego | `border-danger-border` | jak wyżej | 3:1 |

- `subtle` jest tylko dekoracją. Nie używamy go do tekstu, placeholderów ani ikon niosących znaczenie.
- `accent` to wypełnienie z własną etykietą `on-accent` (przycisk główny, aktywna pigułka, okrągły „+”). Samodzielne elementy używają `accent-ui`, a etykieta na nim to `on-accent-ui`.
- `border` to dekoracyjne linie i podziały.

## 1. Charakter

Ciemny i techniczny, ale nie „wojskowy”: grafit, jeden niebieski akcent z logo, duże zaokrąglone kafelki i przyciski-pigułki. Jasny motyw ma ten sam układ, tylko z białymi kartami na jasnoszarym tle. Produkty (czarne wydruki) najlepiej wyglądają na zdjęciach z ciemnym tłem i na packshotach na białym.

## 2. Logo

- `design/logo/logo-3dp-jasne.svg` (jasny zarys pistoletu i „P”, niebieskie „3D”) – na ciemne tło.
- `design/logo/logo-3dp-ciemne.svg` (czarne elementy, niebieskie „3D”) – na jasne tło.
- Wysokość: 64 px w nagłówku desktop, 48 px na mobile, 56 px w sidebarze admina. Pole ochronne co najmniej 8 px.
- Nie zmieniamy kolorów logo i nie rozciągamy go.

## 3. Typografia

| Rola | Font | Rozmiar (desktop / mobile) | Uwagi |
|---|---|---|---|
| H1 hero | Barlow Condensed 700 | 76 / 44 px, line-height 0.95 | WERSALIKI; druga część zdania w kolorze akcentu |
| H1 strony | Barlow Condensed 700 | 44–48 / 32 px | WERSALIKI |
| H2 sekcji | Barlow Condensed 700 | 34–44 / 28 px | WERSALIKI |
| Cena | Barlow Condensed 700 | 24 (karta) / 48 (produkt) px | |
| Tekst | Barlow 400–600 | 16 px (15 w panelach) | line-height 1.5 |
| Etykiety, meta | Barlow 600 | 13–14 px | kolor `muted` |

## 4. Komponenty

- **Przycisk główny:** `bg-accent text-on-accent`, rounded-full, wysokość 44–56 px, font 700.
- **Przycisk drugorzędny:** `bg-surface` albo `bg-border` (w ciemnym motywie #262A31), tekst `text`.
- **Przycisk niebezpieczny:** obramowanie `danger-border`, tekst `danger`.
- **Pigułka filtra / zakładka:** aktywna `bg-accent text-on-accent`, nieaktywna z obramowaniem `border-strong`.
- **Plakietki produktów:** ręczne Bestseller i Nowość oraz automatyczne Promocja, Na zamówienie i Chwilowo niedostępny. Karta pokazuje jedną, w kolejności: Chwilowo niedostępny (neutralna, `surface-2` / `text`), Promocja, Na zamówienie, plakietka ręczna.
- **Karta produktu:** `bg-surface`, radius 20, padding 14; zdjęcie 1:1 z radius 14 na `surface-2`; plakietka w lewym górnym rogu (`accent-soft` / `accent-soft-text`, pigułka); nazwa 15 px 600; cena Barlow Condensed 24; okrągły przycisk „+” w kolorze akcentu. Przy wstrzymanej sprzedaży bez przycisku „+”. Karty w rzędzie dzielą cztery wiersze przez CSS subgrid: zdjęcie, nazwa, cena z „+” oraz cena przekreślona z informacją Omnibus. Dzięki temu cena i „+” są w jednej linii we wszystkich kartach rzędu.
- **Brak zdjęcia:** komponent `ImagePlaceholder` z tłem `surface-2` i ikoną `subtle` w obu motywach, także w hero, galerii i kafelkach kategorii. Nie używamy plików graficznych z kolorami wpisanymi na sztywno.
- **Nagłówek sklepu:** przyklejony do góry (`sticky`), a pasek informacyjny nad nim normalnie odjeżdża. Po przewinięciu o 40 px przechodzi w wersję kompaktową: logo 64 → 40 px od 1280 px i 48 → 36 px poniżej, wysokość 96 → 56 px i 64 → 52 px, pełne tło `surface` bez przezroczystości, dolna krawędź `border`. Układ pod spodem się nie przesuwa, bo suma wysokości i dolnego marginesu nagłówka jest stała. Stan wykrywa `IntersectionObserver`, a przy `prefers-reduced-motion: reduce` zmiana jest bez animacji. Nagłówek ma `z-30`, a szuflada i dialogi `z-40` i `z-50`. Poniżej 1280 px linki kategorii, wyszukiwarka i logowanie są w szufladzie.
- **Menu kategorii:** kategorie z bazy (`showInNav`, kolejność `sortOrder`), po nich stałe „Wszystkie produkty” i „Na zamówienie”. Odstęp boczny linku w nagłówku to 12 px, żeby cztery kategorie i stałe linki zmieściły się przy 1280 px. Gdy kategorie się nie mieszczą, zastępuje je przycisk „Sklep ▾”: w nagłówku otwiera panel (`surface`, obramowanie `border`, radius 20, wiersze 44 px), w szufladzie rozwija listę w miejscu. Escape zamyka listę i wraca fokusem na przycisk (w szufladzie dopiero drugi Escape zamyka szufladę), a kliknięcie obok ją zamyka. W nagłówku zamyka ją też wyjście klawiszem Tab. Podgląd z dowolną liczbą kategorii: `/dev/ui/menu?kategorie=12`.
- **Kotwice:** nagłówki i elementy z `id` mają `scroll-margin-top` ze zmiennej `--sticky-offset`, ustawianej w layoucie.
- **Linki w stopce:** kolor `muted`, podkreślenie tylko przy hover i `focus-visible`. Linki w treści stron zostają podkreślone.
- **Czas wysyłki:** ikona `Truck` i tekst `success` „Gotowy do wysyłki: 24–48 h” albo `info` „Na zamówienie: wysyłka w X dni”. Przy wstrzymaniu tekst `muted` „Chwilowo niedostępny”.
- **Kafelek kategorii:** `bg-surface`, radius 20, ikona lub zdjęcie 68×68 (radius 14), nazwa 18 px 700 i podpis `muted`.
- **Pole formularza:** wysokość 46–52 px, radius 12, tło `bg`, obramowanie `border-strong`, etykieta nad polem (14 px 600), placeholder `muted`.
- **Przełącznik (switch):** 48×28, aktywny `accent-ui` z gałką `on-accent-ui`, nieaktywny `border-strong`.
- **Opcja radio (dostawa, płatność):** karta 64 px, radius 16 (`rounded-option`), aktywna z obramowaniem 2 px `accent-ui` i tłem `accent-soft`.
- **Focus:** widoczny pierścień `accent-ui`, tylko przez `:focus-visible`: jest przy nawigacji klawiaturą, a nie po kliknięciu myszą.
- **Plakietki statusów zamówień:**
  - Nowe / Oczekuje na płatność / W realizacji → `info-soft` / `info` (oczekiwanie na płatność to nie błąd),
  - Opłacone → `success-soft` / `success`,
  - Wysłane → `accent-soft` / `accent-soft-text`,
  - Dostarczone, Zwrócone → neutralna (`surface-2` / `text`),
  - Anulowane → `danger-soft` / `danger`.
- **Przełącznik motywu:** okrągły przycisk 44×44 w nagłówku, obok koszyka. W ciemnym motywie ma ikonę słońca i etykietę „Włącz jasny motyw”, w jasnym ikonę księżyca i „Włącz ciemny motyw”. Ikony to obrysy (stroke 2) w stylu Lucide.
- **Ikony:** Lucide (`lucide-react`), stroke 2, 18–22 px. Bez emoji.

### Wspólne komponenty w kodzie

Nowe ekrany składamy z tych elementów, zamiast powtarzać klasy. Oprócz podstawowych (`Button`, `Input`, `Select`, `Checkbox`, `Switch`, `RadioCard`, `Card`, `Dialog`, `Badge`) w `src/components/ui` są:

- `PageHeading` (h1; rozmiary `shop`, `panel`, `form`), `SectionHeading` (h2 karty lub sekcji), `LabelHeading` (mały szary nagłówek nad listą),
- `SectionCard`: karta z tytułem i miejscem na przycisk lub przełącznik obok,
- `FormAlert`: komunikat na kolorowym tle; `StatusLine`: wynik formularza zwykłym tekstem; `FieldError`: błąd pola lub grupy pól; `ResultAlert`: wynik, który zastępuje formularz i dostaje focus,
- `Dialog` ma warianty, w tym `screen` na cały ekran (zdjęcia produktu),
- `DownloadButton`: plik z trasy API, z odmową przy przycisku; `ActionStatus`: wynik ostatniej akcji,
- `TextLink`, `NewTabLink`: linki tekstowe o wysokości 44 px, `PageArrow`: strzałka stronicowania, `filterPillStyles()`: pigułka filtra,
- `AddressFields`: ulica, kod i miasto; `CompanyFields`: firma do faktury (NIP z „Pobierz z GUS”, nazwa, adres); `CoverImage`: zdjęcie wypełniające ramkę, `SummaryRow`: wiersz „nazwa – kwota” w podsumowaniu,
- `Stars`: ocena w gwiazdkach z tekstem dla czytników; `StarRatingInput`: wybór 1–5 gwiazdek (pola radio, strzałki na klawiaturze, cel 44 px).

Poza `ui`:

- sklep (`src/components/shop`): `ShopFrame` (pasek, nagłówek i stopka wokół treści) i `ProductView` (karta produktu z miejscem na zakup), oba wspólne z podglądem w panelu, `ProductListing` (strona z listą produktów: kategoria i `/sklep`), `CategoryMenu` („Sklep ▾”), `Breadcrumbs` (ścieżka od „Sklep” razem z `BreadcrumbList`), `FilterLink` (pigułka filtra jako link), `LegalPage` i `ContentShell` (dokument prawny i zwykła strona z tekstem), `AllegroLink`, `FocusedLayout` (układ bez pełnego menu: kasa), `SimpleLayout` (sam nagłówek z logo: logowanie, 2FA, błędy), `MessagePage` (strona z jednym komunikatem: 404) i `FailurePage` (500, dla `error.tsx`), `CartAmounts` (kwoty w podsumowaniu koszyka i kasy), `ProductGallery` i `PhotoViewer` (zdjęcia na cały ekran), `ProductSafety` („Bezpieczeństwo produktu”),
- poradnik (`src/components/guide`): `ArticleGrid` i `ArticleSection` (karty artykułów, także na stronie kategorii), `TableOfContents`,
- zamówienie (`src/components/order`), wspólne dla konta i strony gościa: `OrderProgress` (pasek postępu), `ParcelTracking` (numer i link przesyłki), `CancelOrder` (anulowanie z potwierdzeniem), `OrderLinkForm` (numer i e-mail, link do zamówienia); zgłoszenia (`src/components/returns`): `ReturnForm`, `WithdrawalReview`,
- newsletter (`src/components/newsletter`): `NewsletterLinkPage` (strona za linkiem z e-maila, z jednym przyciskiem) i `UnsubscribeRequestForm`,
- opinie (`src/components/reviews`): `ReviewPage` i `ReviewForm` (wspólne dla konta i gościa), `OrderReviewSection` (na stronie zamówienia), `ProductReviewsSection` (na karcie produktu), `ReviewStatusBadge`, `WithdrawalButton`,
- konto (`src/components/account`): `SavedItemDialog` i `SavedItemCard` (zapisane adresy, punkty, firmy), `SubmitRow` i `useStatusForm()` (formularz, który zostaje na stronie),
- panel (`src/components/admin`): `ListCard`, `FilterTabs`, `Pagination`, `TableHead`, `HeadCell`, `BodyRow`, `DetailsCard`, `Tile`, `ActionDialog`, `ActionToast` (wynik zmiany na liście, przyklejony do dołu), `ListSearch` (wyszukiwarka osób, której fraza nie trafia do adresu) oraz hooki `useAdminAction()` i `useActionDialog()` (akcja z potwierdzeniem),
- lista z wieloma danymi lub zmieniana w miejscu (`src/components/admin/CardTable.tsx`): od 1280 px tabela, niżej karty: `CardTable` (z opcjonalną stopką na sumy), `CardRow`, `CardCell`, `CardNumber` (liczba, w karcie z nazwą kolumny), `CardHeading`, `CardSwitch`, `CardActions`, `CardEditActions` („Edytuj” i „Usuń”),
- `LaunchCard`: „Zanim otworzysz sklep” na pulpicie; tylko pozycje do zrobienia, w 2 kolumnach od `lg`,
- `SalesChart`: wykres słupkowy bez biblioteki, na pulpicie i w raportach, z tabelą dla czytników ekranu,
- formularz strony w panelu (`src/components/admin/form`): `EditForm` z `useSaveForm()` (dwie kolumny, pasek zapisu, wersja), `SlugField`, `RichTextField` (z `kind="article"` także h2 i zdjęcia), `SinglePhoto` (jedno zdjęcie z podglądem), `ProductChoices` (wybór produktów z wyszukiwarką), `FaqFields`, `VatRateSelect`, `SeoSection`, `PhotoUpload` (na wspólnym `PhotoPicker` z `src/components/ui`), `SwitchField`, `MoveButtons`, `OrderButtons` i `ConfirmationFields` (hasło i kod z aplikacji przed wrażliwą zmianą),
- ustawienia (`src/components/admin/settings`): `SettingsPage` (podstrona ustawień z jedną wąską kolumną),
- zgoda na analitykę (`src/components/consent`): `CookieConsent` (baner na dole ekranu, dwa równorzędne przyciski `secondary`) i `CookieSettingsButton`; `PrintButton` z `ui` drukuje stronę, a wydruk jest zawsze w jasnym motywie i bez nagłówka oraz stopki (`print:hidden`),
- formularze: `useRequest()` z `src/lib/use-request.ts` prowadzi jedną akcję serwera (trwa, wynik, błąd), a `fieldProps()` z `src/lib/form-field.ts` podłącza pole do react-hook-form razem z błędem.

## 5. Ekrany sklepu

1. **Strona główna:** pasek informacyjny → nagłówek (logo, kategorie jako pigułki, szukaj, przełącznik motywu, „Zaloguj się”, koszyk) → hero w karcie radius 28 (tekst po lewej, zdjęcie po prawej; hasło „Porządek w szafie na broń. **Wszystko na swoim miejscu.**”, druga część w kolorze akcentu) → 4 kafelki kategorii → „Najczęściej wybierane” z filtrami pigułkowymi i siatką 4 kolumn → dwie karty: niebieska „Potrzebujesz czegoś innego?” i ocena z Allegro → stopka w 4 kolumnach.
2. **Karta produktu:** ścieżka → po lewej galeria (duże zdjęcie, które otwiera się na cały ekran, i 4 miniatury), po prawej karta z plakietką, nazwą, ceną, czasem wysyłki, polem „Pasuje do”, licznikiem ilości z przyciskiem „Dodaj do koszyka” i trzema ikonami (dostawa, 14 dni na zwrot, faktura VAT). Na limicie ilości przycisk „+” jest nieaktywny, a pod licznikiem pojawia się „Większa ilość? Napisz do nas” z linkiem do `/na-zamowienie`. Przy wstrzymanej sprzedaży zamiast licznika i przycisku jest informacja „Chwilowo niedostępny” z tym samym linkiem → pod spodem „Opis” (2 kolumny) i „Specyfikacja” → „Bezpieczeństwo produktu” (tylko gdy jest co pokazać) → „Opinie klientów” (tylko gdy są opublikowane; link ze średnią jest też pod nazwą) → „Pasuje do zestawu”. Na kartach w listach oceny nie ma.
3. **Koszyk:** w nagłówku kroki 1-2-3 → pasek darmowej dostawy → pozycje (zdjęcie, nazwa, cena za sztukę, czas wysyłki, licznik z tym samym limitem i komunikatem co na karcie produktu, suma, kosz) → po prawej podsumowanie z kodem rabatowym, wierszem „Wysyłka zamówienia” (najdłuższy czas z pozycji) i przyciskiem „Przejdź do dostawy i płatności”. Pozycja ze wstrzymaną sprzedażą ma komunikat `danger` „Chwilowo niedostępny – usuń, aby przejść dalej”, a przycisk jest wtedy nieaktywny.
4. **Kasa:** sekcje 1 Dane kontaktowe, 2 Dostawa (karty radio; dla paczkomatu „Wybierz na mapie”, dla kuriera formularz adresu), 3 Płatność (Przelewy24, przelew; BLIK z polem na kod dopiero po potwierdzeniu usługi przez P24), 4 przełącznik „Chcę fakturę VAT na firmę” (NIP z przyciskiem „Pobierz z GUS”, nazwa, adres) → po prawej podsumowanie, zgody i przycisk „Zamawiam i płacę” → ekran podziękowania.
5. **Mobile:** nagłówek z menu, logo 48 px (36 px po przewinięciu), przełącznikiem motywu i koszykiem; hero w karcie; kategorie 2×2; produkty w 2 kolumnach; karta zamówień na wymiar.

6. **Poradnik:** lista z tematami jako pigułkami i kartami w 1, 2 lub 3 kolumnach. Artykuł: tytuł, autor z datą, wstęp, okładka i tekst w kolumnie 48 rem, a spis treści od `lg` jest przyklejony po prawej, niżej stoi nad tekstem. Pod tekstem „Produkty z artykułu” i „Przeczytaj także”.
7. **Layouty:** koszyk, kasa i potwierdzenie mają skrócony nagłówek (logo, kroki 1-2-3, przełącznik motywu), a logowanie i rejestracja logo i „Wróć do sklepu”. Oba są przyklejone do góry, ale nie zmieniają rozmiaru.
8. **Ekrany bez projektu** (kategoria, wyszukiwarka, produkt w promocji z Omnibusem, potwierdzenie zamówienia, oczekiwanie na BLIK, `/na-zamowienie`, reset hasła, reszta panelu klienta i admina, wersje mobilne) budujemy z istniejących komponentów według tego dokumentu.

## 6. Panel klienta

Boczne menu (Zamówienia, Adresy i paczkomaty, Dane i faktury, Zwroty i reklamacje, Ustawienia, Wyloguj). Zamówienia są rozwijanymi kartami z paskiem postępu w 5 krokach, listą produktów, dostawą z numerem przesyłki i przyciskami („Zamów ponownie”, „Pobierz fakturę”, „Zgłoś zwrot”).

## 7. Panel admina

- Układ: sidebar 240 px (logo, pełne menu z ekranów 20–22 z pozycjami „Zapytania na wymiar” i „Raporty”, licznik nowych zamówień, „Podgląd sklepu”) i treść. Sidebar na mobile zwija się do szuflady.
- **Pulpit:** 4 kafelki KPI (czwarty to „Do wydrukowania”: suma sztuk w opłaconych, niewysłanych zamówieniach), wykres słupkowy (14 dni) z listą „Do wydrukowania” (produkt i liczba sztuk, malejąco, link do zamówień), tabela ostatnich zamówień. Tylko gdy jest powód: nad kafelkami „Wymaga uwagi” (awarie na tle `danger-soft` z ikoną, naprawione w jednym wierszu z ikoną `success`), a niżej karta „Paczki do sprawdzenia”.
- **Zamówienia:** zakładki wszystkich statusów z licznikami i wyszukiwarką; tabela po lewej, panel szczegółów po prawej (klient, dostawa, płatność, suma, produkty, zmiana statusu, akcje i notatka). Status zmieniają przyciski dostępne w danym stanie, nie lista „Zmień status” z ekranu 21; zmiany, których nie da się cofnąć, mają dialog potwierdzenia. „Popraw dane” otwiera osobną stronę z `EditForm`, a „Kartka do paczki” stronę do druku: samą kartkę, zawsze jasną, bez menu panelu. Paczka, która wraca albo stoi, ma przy statusie plakietkę `danger`.
- **Produkty:** filtry, tabela z kolumną „Dostępność” zamiast „Stan” (przełącznik jednym kliknięciem Gotowy / Na zamówienie oraz switch „Wstrzymaj sprzedaż”), przełącznik widoczności, przyciski „Edytuj” i „Usuń” (z „Cofnij”). SKU jest pod nazwą. Poniżej 1280 px wiersz staje się kartą z tymi samymi kontrolkami. Wynik zmiany pokazuje pasek przyklejony do dołu ekranu.
- **Edycja produktu:** dwie kolumny. Po lewej nazwa, opis, zdjęcia i specyfikacja; po prawej publikacja, cena (z promocją i informacją Omnibus), dostępność i wysyłka (radio Gotowy / Na zamówienie, czas w dniach, wstrzymanie sprzedaży, limit ilości, SKU, waga, gabaryt) i pola dla Google, a na dole „Utwórz kopię” i „Usuń produkt” (produkt można przywrócić na tej samej stronie). Pod specyfikacją są „Bezpieczeństwo produktu (GPSR)” oraz pytania i odpowiedzi. „Podgląd” i „Zapisz zmiany” są w pasku przyklejonym do dołu, żeby na telefonie były zawsze pod ręką; tam też jest wynik zapisu i „Niezapisane zmiany”. Zdjęcia sortuje się uchwytem albo strzałkami.
- **Promocje:** tabela kodów i tabela promocji automatycznych, obie z tym samym wierszem (`PromotionList`: nazwa z warunkami, rabat, ważność, plakietka stanu, przełącznik, „Edytuj” i „Usuń”), a poniżej `xl` jako karty. Formularze kodu (procent, kwota albo darmowa dostawa), promocji i zestawu są na osobnych stronach, a nie pod tabelą jak na ekranie 24, bo mają wybór produktów i pasek zapisu jak formularz produktu (`EditForm`). Wybór „Cały sklep” albo „Wybrane kategorie i produkty” to wspólna sekcja `ScopeSection` z wyszukiwarką produktów.
- **Poradnik:** lista artykułów (okładka, tytuł z adresem, data, przełącznik „Opublikowany”, „Edytuj”, „Usuń”) i formularz w dwóch kolumnach: po lewej tytuł, adres, wstęp i treść, po prawej publikacja, autor z tematami, okładka, produkty i pola dla Google.
- **Klienci:** wyszukiwarka i tabela (klient z e-mailem, rodzaj: Konto, Konto niepotwierdzone albo Gość, liczba zamówień, ostatnie zamówienie). Strona klienta ma kontakt, historię zamówień, zgody i sekcję „Dane osobowe (RODO)” z pobraniem kopii i usunięciem. Usunięcie ma dialog z hasłem i kodem, a gdy coś je blokuje, zamiast przycisku jest powód.
- **Newsletter:** ramka z zasadami wysyłki, wyszukiwarka, „Pobierz listę (CSV)” i tabela (e-mail, data zgody, skąd zgoda).
- **Zapytania na wymiar:** zakładki według statusu z licznikami i tabela (numer, początek opisu z liczbą zdjęć, e-mail, data, status). Strona zapytania ma kontakt, opis, zdjęcia (otwierają się w nowej karcie), zmianę statusu, „Odpowiedz e-mailem”, usunięcie z potwierdzeniem oraz notatkę z numerem zamówienia.
- **Raporty:** okres z gotowych przycisków (7 i 30 dni, ten i poprzedni miesiąc, ten rok) albo z dwóch dat, 4 kafelki, wykres (dni, tygodnie albo miesiące, zależnie od długości okresu) z rozbiciem „Z czego składa się sprzedaż”, tabela produktów i tabela kodów z wierszem „Razem”, a na dole „Jak liczymy”. Każdy raport ma własny przycisk pobrania CSV.
- **Wysyłka i płatności:** po lewej metody dostawy (nazwa, opis, cena, VAT, przełącznik, kolejność strzałkami) oraz próg darmowej dostawy i czas wysyłki; po prawej przełączniki płatności, skrót do strony „Dane nadawcy” i integracje z plakietką stanu, trybem i przyciskami „Testuj połączenie” i „Połącz z Furgonetką”. Gdy klienci nie mogliby zamówić, na górze jest ostrzeżenie.
- **Ustawienia:** jeden formularz (dane firmy, kontakt, strona sklepu, adresy powiadomień), a po prawej skróty do osobnych stron: pierwsza karta strony głównej, konto do przelewów, dokumenty prawne i login administratora. Strony z hasłem i kodem mają własny przycisk zamiast przyklejonego paska zapisu. Dokument prawny ma szkic, przycisk „Opublikuj” z potwierdzeniem i listę wersji.
- Panel admina też obsługuje oba motywy (te same tokeny, tło `admin-bg`, sidebar `admin-sidebar`).
