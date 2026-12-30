# Wymagania – 3DP Shop

## 1. Sklep (klient niezalogowany i zalogowany)

### Nawigacja i wygląd
- Nagłówek zawiera logo, kategorie z bazy (na start Pistolety, Magazynki, Organizery, Akcesoria), stałe linki „Wszystkie produkty” i „Na zamówienie”, wyszukiwarkę, przełącznik motywu, przycisk „Zaloguj się” lub „Moje konto” oraz koszyk z licznikiem.
- Nad nagłówkiem jest pasek informacyjny: darmowa wysyłka od X zł, czas wysyłki, „Projekt i druk 3D w Polsce”.
- Motyw jasny i ciemny: domyślnie systemowy, z ręczną zmianą (słońce/księżyc) zapamiętywaną w przeglądarce.
- Stopka: linki do sklepu, konta i pomocy, dane kontaktowe, link do sklepu na Allegro.

### Strona główna
- Hero z hasłem „Porządek w szafie na broń. Wszystko na swoim miejscu.”, opisem, przyciskami „Zobacz uchwyty” i „Zamów na wymiar” oraz zdjęciem. Teksty, przyciski i zdjęcie właściciel zmienia w panelu.
- Kafelki kategorii.
- „Najczęściej wybierane”: produkty z flagą `featured`, z filtrem po kategorii.
- Sekcja „Potrzebujesz czegoś innego?” z formularzem zapytania o projekt na zamówienie.
- Ocena sklepu z Allegro (wpisywana ręcznie w ustawieniach).

### Lista produktów i kategoria
- Siatka produktów: zdjęcie, nazwa, cena, plakietka (ręczne: Bestseller, Nowość; automatyczne: Promocja, Na zamówienie, Chwilowo niedostępny).
- Sortowanie: popularne, cena ↑, cena ↓, najnowsze. Filtr „Gotowe do wysyłki”.
- Wyszukiwarka po nazwie i opisie, ignorująca polskie znaki i wielkość liter (`unaccent` z `ILIKE`, `docs/ARCHITECTURE.md`, sekcja 8).
- Paginacja albo „Pokaż więcej”.

### Karta produktu
- Galeria zdjęć z miniaturami. Zdjęcie otwiera się na cały ekran: strzałki, przesuwanie palcem, powiększanie dwoma palcami.
- Nazwa, cena; przy promocji cena przekreślona i informacja Omnibus („Najniższa cena z 30 dni przed obniżką: X zł”).
- Sklep nie liczy stanów magazynowych: każdy produkt można kupić, chyba że ma wstrzymaną sprzedaż.
- Czas wysyłki: „Gotowy do wysyłki: 24–48 h” albo „Na zamówienie: wysyłka w X dni”.
- Wstrzymana sprzedaż: produkt jest widoczny z informacją „Chwilowo niedostępny”, bez możliwości zakupu.
- Pole „Pasuje do” (tekst z panelu admina).
- Wybór ilości (limit na zamówienie, domyślnie 10; powyżej komunikat „Większa ilość? Napisz do nas” z linkiem do formularza) i przycisk „Dodaj do koszyka” (z potwierdzeniem i skrótem do koszyka).
- Opis (rich text), specyfikacja (materiał, kolor, mocowanie, wymiary, waga).
- „Bezpieczeństwo produktu” (GPSR): producent wspólny dla całego sklepu, ostrzeżenia i bezpieczne używanie z formularza produktu. Klient widzi tylko to, co jest wpisane, a panel przypomina o brakach.
- „Pasuje do zestawu”: produkty powiązane wybrane ręcznie albo z tej samej kategorii.
- **Opinie klientów** (gdy są włączone i jest co najmniej jedna opublikowana): średnia i liczba pod nazwą, a na dole strony lista z informacją, że opinie są od kupujących. Reguły są w części „Opinie”.
- Dane strukturalne `Product` (schema.org) i meta OG.

### Koszyk
- Koszyk działa dla gości (cookie + baza). Po zalogowaniu łączy się z koszykiem konta.
- Zmiana ilości, usuwanie produktów, pasek „Brakuje X zł do darmowej dostawy”.
- Kod rabatowy: jeden na zamówienie, nie obniża produktów w promocji; walidacja (ważność, limit użyć, minimalna wartość koszyka, zakres) i czytelny komunikat błędu.
- Próg darmowej dostawy liczony po rabacie.
- Podsumowanie: produkty, rabat, „dostawa w następnym kroku”, czas wysyłki zamówienia (najdłuższy z pozycji), do zapłaty.
- Produkt ze wstrzymaną sprzedażą blokuje przejście do kasy, dopóki nie zostanie usunięty z koszyka.

### Kasa (checkout)
- Etapy: 1 Koszyk → 2 Dostawa i płatność → 3 Potwierdzenie.
- Zakup jako gość albo po zalogowaniu (wtedy dane uzupełniają się same).
- Dane kontaktowe: imię i nazwisko, e-mail, telefon (potrzebny do SMS z InPost).
- Dostawa:
  - InPost Paczkomat z wyborem punktu na mapie (mapa Furgonetki),
  - kurier InPost z adresem,
  - kurier DPD z adresem.
  - Ceny pochodzą z ustawień admina, z uwzględnieniem progu darmowej dostawy.
- Płatność: Przelewy24 z przekierowaniem (BLIK, szybkie przelewy, karty; pole na kod BLIK w kasie później, po potwierdzeniu usługi przez P24), przelew tradycyjny (dane do przelewu na stronie potwierdzenia i w e-mailu, termin 3 dni, potem anulowanie). Płatność, która dotrze po anulowaniu, przywraca zamówienie do statusu „Opłacone” i powiadamia admina. Pobranie wyłączone na start.
- Faktura VAT na firmę: przełącznik, a po jego włączeniu NIP z przyciskiem „Pobierz z GUS” (API GUS/REGON albo biała lista VAT), nazwa firmy i adres.
- Wymagane zgody: regulamin i polityka prywatności. Opcjonalny newsletter: gość trafia na listę dopiero po potwierdzeniu adresu linkiem z e-maila.
- Osobna, niezaznaczona zgoda na e-mail z prośbą o opinię. Widać ją tylko wtedy, gdy admin włączył zbieranie zgód.
- Przycisk „Zamawiam i płacę” musi mieć taką treść, bo wymaga tego prawo.
- Strona potwierdzenia z numerem zamówienia i czasem wysyłki oraz e-mail z potwierdzeniem, także z czasem wysyłki. E-mail zawiera zaakceptowaną wersję regulaminu, pouczenie o odstąpieniu obowiązujące w dniu zakupu i wzór formularza.
- **Kasa działa także bez operatora:** gdy Furgonetka nie odpowiada albo nie jest połączona, kurierów nadal można wybrać (cena jest ze sklepu), a paczkomat jest niedostępny z wyjaśnieniem. Bez operatora płatności zostaje przelew. Gdy nic nie da się zamówić, kasa pokazuje dane kontaktowe.
- **Strona zamówienia gościa** pokazuje postęp i numer przesyłki tak jak konto. Podziękowanie jest tylko zaraz po zakupie i tylko wtedy, gdy zamówienie jest opłacone albo czeka na przelew. Po nieudanej płatności strona mówi, że zamówienie jest zapisane, ale nieopłacone.
- **Zgubiony link:** na `/znajdz-zamowienie` gość podaje numer zamówienia i e-mail, a link przychodzi na adres z zamówienia. Odpowiedź jest zawsze taka sama.
- **Anulowanie:** klient sam anuluje nieopłacone zamówienie, w koncie i na stronie zamówienia.

### Zapytanie „na wymiar”
- Formularz: opis potrzeby, co klient chce przechowywać (opcjonalnie, bez pytania o model broni), do 5 zdjęć, e-mail i opcjonalny telefon.
- Zapytanie trafia do panelu admina („Zapytania na wymiar”), a admin dostaje powiadomienie e-mailem.

### Opinie
- **Kto:** kupujący, po dostarczeniu zamówienia, także bez zgody na e-mail i także po zwrocie towaru (pominięcie takich osób zawyżałoby oceny). Wejście: strona zamówienia gościa, „Moje zamówienia” albo link z e-maila. Jedna opinia na produkt w zamówieniu.
- **Co:** 1–5 gwiazdek, opcjonalny tekst (do 2000 znaków) i podpis, domyślnie samo imię. Po wysłaniu nie da się jej zmienić. Kto chce ją poprawić albo usunąć, pisze do sklepu.
- **Publikacja:** dopiero po akceptacji w panelu. Klient widzi przy zamówieniu status opinii i powód odrzucenia.
- **Karta produktu:** średnia, liczba, 5 najnowszych opinii, a po rozwinięciu do 50. Ocena sklepu z Allegro jest osobno, na stronie głównej, i nie wchodzi do średniej.
- **E-mail z prośbą:** jeden na zamówienie, 7 dni po dostawie, bez przypomnień, tylko za zgodą z kasy. Nie wychodzi, gdy: wszystko jest już ocenione, jest otwarty zwrot lub reklamacja, towar wrócił, zamówienie jest anulowane, zwrócone albo zanonimizowane, klient wycofał zgodę lub opinie są wyłączone. Produkty zwrócone w całości są pomijane. Sklep sprawdza to jeszcze raz tuż przed wysyłką.
- **Bez zaległych e-maili:** prośbę dostają tylko zamówienia, którym 7 dni od dostawy minęło po włączeniu opinii, i najpóźniej 30 dni po dostawie.
- **Wycofanie zgody:** link i jeden przycisk, bez logowania. Link z e-maila obejmuje wszystkie dotychczasowe zamówienia z tego adresu, a link przy zamówieniu tylko to zamówienie, bo w kasie można wpisać cudzy adres.
- **Dwa przełączniki w ustawieniach, oba na start wyłączone:** „Zgoda w kasie” i „Opinie w sklepie”. Zgody można zbierać od pierwszego zamówienia, zanim ruszą opinie.

## 2. Konto klienta

- Rejestracja, logowanie (e-mail + hasło, Google), reset hasła i weryfikacja e-maila.
- **Logowanie przez Google** działa tylko dla klientów (rola `CUSTOMER`). Konto `ADMIN` loguje się wyłącznie e-mailem, hasłem i kodem 2FA, a próba wejścia na nie przez Google jest odrzucana. Konfigurację opisuje `docs/GOOGLE-LOGIN.md`.
- **Łączenie kont jest automatyczne** po zweryfikowanym e-mailu: gdy klient loguje się przez Google na adres istniejącego konta, a oba adresy są potwierdzone, konta się łączą. Przy niepotwierdzonym e-mailu w sklepie konta się nie łączą, a klient widzi prośbę o potwierdzenie adresu.
- **„Zaloguj się przez Apple”** to opcja na później, bez implementacji w Etapie 8.
- **Moje zamówienia:** lista z numerem, datą, kwotą i statusem. Po rozwinięciu widać pasek postępu (Złożone → Opłacone → W realizacji → Wysłane → Dostarczone), produkty, dostawę, numer przesyłki z linkiem do śledzenia, fakturę PDF do pobrania oraz przyciski „Zamów ponownie”, „Anuluj zamówienie” (przed opłaceniem), „Odstąp od umowy” i „Zgłoś reklamację”.
- Adresy i ulubiony paczkomat.
- Dane do faktury (zapisane NIP-y).
- Zwroty i reklamacje: formularz odstąpienia od umowy i status zgłoszenia. Odstąpienie ma dwa kroki: oświadczenie i osobne potwierdzenie; potwierdzenie z treścią, datą i godziną przychodzi od razu e-mailem. Gość zaczyna na `/odstap-od-umowy`. Oświadczenie po 14 dniach sklep też przyjmuje i oznacza w panelu jako spóźnione, a decyduje właściciel.
- Ustawienia: zmiana hasła, zgody marketingowe, usunięcie konta (RODO).
- Z newslettera wypisuje się każdy, z kontem i bez: linkiem i przyciskiem, bez logowania. Kto nie ma linku, prosi o niego na `/newsletter` (link w stopce). Sam sklep nie wysyła kampanii.

## 3. Panel administratora (`/admin`)

### Pulpit
- KPI: sprzedaż z 30 dni (z porównaniem), zamówienia do wysłania, liczba zamówień i średni koszyk, „Do wydrukowania” (suma sztuk w opłaconych, niewysłanych zamówieniach).
- Wykres sprzedaży dziennej, lista ostatnich zamówień, lista „Do wydrukowania” z rozbiciem na produkty.
- Szybkie akcje: dodaj produkt, nowy kod rabatowy.
- **Wymaga uwagi:** co przestało działać (e-maile, zadania w tle, płatności, Furgonetka, faktury, nieudane logowania) i co z tym zrobić. Po naprawie przez 3 dni widać „znów działa”. O tym samym rodzaju awarii przychodzi najwyżej jeden e-mail dziennie.
- **Paczki do sprawdzenia:** paczki, które wracają do nadawcy albo od 5 dni nie zmieniły statusu.
- **Zanim otworzysz sklep:** lista tego, czego brakuje do startu (dane firmy i producenta, dokumenty, konto, płatności, dostawa, nadawca, produkty bez zdjęć i informacji o bezpieczeństwie, dane przykładowe), policzona ze stanu sklepu, z linkami. Znika, gdy wszystko wymagane jest gotowe. Niczego nie blokuje.

### Zamówienia
- Lista z zakładkami statusów i licznikami, wyszukiwarką (numer, klient, e-mail) i eksportem do CSV.
- Szczegóły: klient, dostawa, płatność (status z P24), produkty, kwoty.
- Akcje: zmiana statusu (z e-mailem do klienta), nadanie paczki przez Furgonetkę (etykieta PDF i numer przesyłki), wystawienie faktury (Fakturownia), wiadomość do klienta, zwrot pieniędzy (P24 refund), notatka wewnętrzna.
- Historia zmian zamówienia (kto, co, kiedy).
- **E-mail o nowym zamówieniu** do właściciela: po opłaceniu online albo od razu po złożeniu zamówienia z przelewem. Tylko numer, kwota i link do panelu. Można go wyłączyć w ustawieniach.
- **Popraw dane:** do nadania paczki właściciel poprawia odbiorcę, telefon, e-mail, adres albo paczkomat, a do wystawienia faktury także dane do faktury. Sposobu dostawy i cen nie zmienia. Po zmianie e-maila stary link przestaje działać, a klient dostaje potwierdzenie z nowym linkiem.
- **Kartka do paczki:** numer, data, produkty z ilością i SKU, dostawa i odbiorca, bez cen.
- **Paczka wraca / Paczka stoi:** znacznik na liście i jeden e-mail do właściciela.

### Produkty
- Lista: miniatura, nazwa, SKU, kategoria, cena (i promocja), dostępność (Gotowy / Na zamówienie) i wstrzymanie sprzedaży przełączane jednym kliknięciem, przełącznik widoczności, edycja i usuwanie (z potwierdzeniem i opcją cofnięcia albo miękkim usunięciem).
- Filtry: kategoria, dostępność, wstrzymana sprzedaż, widoczność.
- Formularz dodawania i edycji:
  - nazwa, slug, opis (rich text),
  - zdjęcia (upload, kolejność przeciągnięciem, zdjęcie główne),
  - specyfikacja: „Pasuje do”, materiał, kolor, wymiary,
  - publikacja: status (widoczny, szkic, ukryty), kategoria, „Najczęściej wybierane”,
  - cena brutto i stawka VAT, cena promocyjna z datami od/do (informacja Omnibus liczona automatycznie),
  - dostępność i wysyłka: Gotowy (24–48 h) albo Na zamówienie (czas w dniach), wstrzymanie sprzedaży, limit ilości na zamówienie, SKU, waga, gabaryt InPost (A/B/C),
  - SEO: tytuł i opis meta.
- **Kopia:** „Utwórz kopię” tworzy szkic z opisem, specyfikacją, zdjęciami, ceną i dostawą, z nowym adresem i SKU, bez promocji, historii cen, plakietki i tekstów SEO.
- **Podgląd:** nieopublikowany produkt wyglądający jak w sklepie, tylko dla admina, bez możliwości zakupu.

### Kategorie
- Lista w kolejności z menu: liczba produktów, przesuwanie przyciskami, widoczność w menu i na stronie głównej jednym kliknięciem.
- Formularz: nazwa, adres, podpis i zdjęcie kafelka, krótki i dłuższy opis, FAQ, SEO. Zmiana adresu tworzy przekierowanie.
- Usunąć można tylko kategorię bez produktów. Jej adres i usunięte wcześniej produkty przejmuje wybrana kategoria.
- Panel uprzedza, kiedy menu sklepu zwinie się w „Sklep ▾”.

### Promocje i kody
- Kody rabatowe: procentowe, kwotowe i na darmową dostawę. Do tego minimalna wartość koszyka, limit użyć (łącznie i na klienta), daty ważności oraz zakres (cały sklep, kategoria, produkty). Lista pokazuje użycia i stan (działa, zaplanowane, zakończone, wyczerpane, wyłączone). Użytego kodu nie da się usunąć ani zmienić jego rabatu, tylko wyłączyć.
- Promocje automatyczne: darmowa dostawa od progu, rabat na zestaw (np. pistolet + magazynki −10%), promocje zaplanowane w czasie (np. Black Friday −15%) na cały sklep albo wybrane kategorie i produkty. Promocje się nie sumują, a kod nie obniża pozycji z zestawu.

### Klienci
- Lista klientów z kontem i gości z wyszukiwarką (imię, nazwisko, e-mail), szczegóły z historią zamówień i zgodami. Obsługa żądań RODO: eksport i usunięcie danych (hasło i kod admina), także klientów bez konta.

### Newsletter
- Lista adresów, które można teraz mailować (konta ze zgodą i goście z potwierdzonym adresem), z wyszukiwarką, oraz eksport CSV: e-mail, data i źródło zgody, link wypisania. Plik trzeba pobrać przed każdą wysyłką. Kampanie wysyła zewnętrzny program.

### Opinie
- Lista ze statusami, najpierw czekające. Admin publikuje, odrzuca albo wycofuje opublikowaną opinię. Odrzucenie i wycofanie wymagają powodu z listy. Niska ocena nie jest powodem i panel o tym przypomina.
- Pulpit pokazuje, ile opinii czeka na decyzję.

### Zapytania „na wymiar”
- Lista zapytań ze statusami (nowe, w wycenie, wysłano wycenę, przyjęte, odrzucone), odpowiedź e-mailem, notatki, powiązanie z zamówieniem i usunięcie razem ze zdjęciami.

### Wysyłka i płatności
- Metody dostawy: włączanie i wyłączanie, cena, opis, próg darmowej dostawy, czas realizacji pokazywany w sklepie.
- Metody płatności: włączanie i wyłączanie.
- Integracje: Przelewy24, Furgonetka (OAuth), Fakturownia, Allegro (OAuth), SMTP. Panel pokazuje stan i przycisk „Testuj połączenie”. Klucze są w zmiennych środowiskowych, a tokeny OAuth Furgonetki i Allegro szyfrowane w bazie.

### Ustawienia sklepu
- Dane firmy (do stopki, faktur i e-maili), pasek informacyjny, ocena z Allegro, adresy e-mail powiadomień, producent (GPSR), pierwsza karta strony głównej, opinie klientów (dwa przełączniki), treści regulaminu i polityk.

### Raporty
- Sprzedaż w okresie, najlepiej sprzedające się produkty, użycie kodów rabatowych, eksport CSV. Sprzedaż to opłacone zamówienia w dniu wpłaty minus zwroty w dniu wypłaty, z dostawą, brutto; te same zasady ma pulpit, a strona je opisuje.

## 4. Wymagania prawne i jakościowe (Polska / UE)

- Regulamin, polityka prywatności, polityka cookies z banerem zgód (Consent Mode), informacja o prawie odstąpienia od umowy (14 dni) i wzór formularza odstąpienia.
- Omnibus: najniższa cena z 30 dni przy każdej obniżce.
- Ceny brutto z dopiskiem „zawiera VAT”. Na kasie widać pełny koszt dostawy przed złożeniem zamówienia.
- RODO: minimalizacja danych, eksport i usunięcie danych, rejestr zgód.
- Dostępność WCAG 2.1 AA (Europejski Akt o Dostępności obejmuje sklepy internetowe).
- Wydajność: LCP < 2,5 s na mobile, obrazy w `next/image` (AVIF/WebP).
- SEO: przyjazne URL-e (`/produkt/uchwyt-magnetyczny-na-pistolet`), sitemap, robots, kanoniczne adresy, dane strukturalne.
- Bezpieczeństwo: hasła w argon2id (`docs/SECURITY.md`), rate limiting logowania i formularzy, CSRF (Server Actions), nagłówki bezpieczeństwa, weryfikacja podpisów webhooków, szyfrowane kopie zapasowe bazy i zdjęć.
