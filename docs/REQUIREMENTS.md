# Wymagania – 3DP Shop

## 1. Sklep (klient niezalogowany i zalogowany)

### Nawigacja i wygląd
- Nagłówek zawiera logo, kategorie (Pistolety, Magazynki, Organizery, Akcesoria, Na zamówienie), wyszukiwarkę, przełącznik motywu, przycisk „Zaloguj się” lub „Moje konto” oraz koszyk z licznikiem.
- Nad nagłówkiem jest pasek informacyjny: darmowa wysyłka od X zł, czas wysyłki, „Projekt i druk 3D w Polsce”.
- Motyw jasny i ciemny: domyślnie systemowy, z ręczną zmianą (słońce/księżyc) zapamiętywaną w przeglądarce.
- Stopka: linki do sklepu, konta i pomocy, dane kontaktowe, link do sklepu na Allegro.

### Strona główna
- Hero z hasłem „Porządek w szafie na broń. Wszystko na swoim miejscu.”, opisem, przyciskami „Zobacz uchwyty” i „Zamów na wymiar” oraz zdjęciem.
- Kafelki kategorii.
- „Najczęściej wybierane”: produkty z flagą `featured`, z filtrem po kategorii.
- Sekcja „Potrzebujesz czegoś innego?” z formularzem zapytania o projekt na zamówienie.
- Ocena sklepu z Allegro (wpisywana ręcznie w ustawieniach).

### Lista produktów i kategoria
- Siatka produktów: zdjęcie, nazwa, cena, plakietka (ręczne: Bestseller, Nowość, Na zamówienie; automatyczne: Promocja, Ostatnie sztuki).
- Sortowanie: popularne, cena ↑, cena ↓, najnowsze. Filtr dostępności.
- Wyszukiwarka pełnotekstowa po nazwie i opisie (Postgres `tsvector` albo `ILIKE` na start).
- Paginacja albo „Pokaż więcej”.

### Karta produktu
- Galeria zdjęć z miniaturami.
- Nazwa, cena; przy promocji cena przekreślona i informacja Omnibus („Najniższa cena z 30 dni przed obniżką: X zł”).
- Dostępność i czas wysyłki. Produkt „druk na zamówienie” pokazuje swój czas realizacji przy produkcie i w koszyku.
- Pole „Pasuje do” (tekst z panelu admina).
- Wybór ilości i przycisk „Dodaj do koszyka” (z potwierdzeniem i skrótem do koszyka).
- Opis (rich text), specyfikacja (materiał, kolor, mocowanie, wymiary, waga).
- „Pasuje do zestawu”: produkty powiązane wybrane ręcznie albo z tej samej kategorii.
- Dane strukturalne `Product` (schema.org) i meta OG.

### Koszyk
- Koszyk działa dla gości (cookie + baza). Po zalogowaniu łączy się z koszykiem konta.
- Zmiana ilości, usuwanie produktów, pasek „Brakuje X zł do darmowej dostawy”.
- Kod rabatowy: jeden na zamówienie, nie obniża produktów w promocji; walidacja (ważność, limit użyć, minimalna wartość koszyka, zakres) i czytelny komunikat błędu.
- Próg darmowej dostawy liczony po rabacie.
- Podsumowanie: produkty, rabat, „dostawa w następnym kroku”, do zapłaty.

### Kasa (checkout)
- Etapy: 1 Koszyk → 2 Dostawa i płatność → 3 Potwierdzenie.
- Zakup jako gość albo po zalogowaniu (wtedy dane uzupełniają się same).
- Dane kontaktowe: imię i nazwisko, e-mail, telefon (potrzebny do SMS z InPost).
- Dostawa:
  - InPost Paczkomat z wyborem punktu na mapie (Geowidget),
  - kurier InPost z adresem,
  - kurier DPD z adresem,
  - opcjonalnie odbiór osobisty.
  - Ceny pochodzą z ustawień admina, z uwzględnieniem progu darmowej dostawy.
- Płatność: BLIK (pole na kod, przez P24), Przelewy24 (przekierowanie), przelew tradycyjny (dane do przelewu na stronie potwierdzenia i w e-mailu, rezerwacja 3 dni, potem anulowanie i zwolnienie stanu). Pobranie wyłączone na start.
- Faktura VAT na firmę: przełącznik, a po jego włączeniu NIP z przyciskiem „Pobierz z GUS” (API GUS/REGON albo biała lista VAT), nazwa firmy i adres.
- Wymagane zgody: regulamin i polityka prywatności. Opcjonalny newsletter.
- Przycisk „Zamawiam i płacę” musi mieć taką treść, bo wymaga tego prawo.
- Strona potwierdzenia z numerem zamówienia oraz e-mail z potwierdzeniem.

### Zapytanie „na wymiar”
- Formularz: opis potrzeby, model lub sprzęt, zdjęcia (upload), e-mail i telefon.
- Zapytanie trafia do panelu admina („Zapytania na wymiar”), a admin dostaje powiadomienie e-mailem.

## 2. Konto klienta

- Rejestracja, logowanie (e-mail + hasło, Google), reset hasła i weryfikacja e-maila.
- **Moje zamówienia:** lista z numerem, datą, kwotą i statusem. Po rozwinięciu widać pasek postępu (Złożone → Opłacone → W realizacji → Wysłane → Dostarczone), produkty, dostawę, numer przesyłki z linkiem do śledzenia, fakturę PDF do pobrania oraz przyciski „Zamów ponownie” i „Zgłoś zwrot”.
- Adresy i ulubiony paczkomat.
- Dane do faktury (zapisane NIP-y).
- Zwroty i reklamacje: formularz odstąpienia od umowy w ciągu 14 dni i status zgłoszenia.
- Ustawienia: zmiana hasła, zgody marketingowe, usunięcie konta (RODO).

## 3. Panel administratora (`/admin`)

### Pulpit
- KPI: sprzedaż z 30 dni (z porównaniem), zamówienia do wysłania, liczba zamówień i średni koszyk, produkty z niskim stanem.
- Wykres sprzedaży dziennej, lista ostatnich zamówień, produkty kończące się na stanie.
- Szybkie akcje: dodaj produkt, nowy kod rabatowy.

### Zamówienia
- Lista z zakładkami statusów i licznikami, wyszukiwarką (numer, klient, e-mail) i eksportem do CSV.
- Szczegóły: klient, dostawa, płatność (status z P24), produkty, kwoty.
- Akcje: zmiana statusu (z e-mailem do klienta), nadanie paczki InPost (etykieta PDF i numer przesyłki), wystawienie faktury (Fakturownia), wiadomość do klienta, zwrot pieniędzy (P24 refund), notatka wewnętrzna.
- Historia zmian zamówienia (kto, co, kiedy).

### Produkty
- Lista: miniatura, nazwa, SKU, kategoria, cena (i promocja), stan z oznaczeniem niskiego, przełącznik widoczności, edycja i usuwanie (z potwierdzeniem i opcją cofnięcia albo miękkim usunięciem).
- Filtry: kategoria, stan, widoczność. Import z Allegro (etap późniejszy).
- Formularz dodawania i edycji:
  - nazwa, slug, opis (rich text),
  - zdjęcia (upload, kolejność przeciągnięciem, zdjęcie główne),
  - specyfikacja: „Pasuje do”, materiał, kolor, wymiary,
  - publikacja: status (widoczny, szkic, ukryty), kategoria, „Najczęściej wybierane”,
  - cena brutto i stawka VAT, cena promocyjna z datami od/do (informacja Omnibus liczona automatycznie),
  - magazyn: SKU, stan, waga, gabaryt InPost (A/B/C), synchronizacja z Allegro, „druk na zamówienie”,
  - SEO: tytuł i opis meta.

### Kategorie
- CRUD, kolejność, zdjęcie kafelka, opis.

### Promocje i kody
- Kody rabatowe: procentowe, kwotowe i na darmową dostawę. Do tego minimalna wartość koszyka, limit użyć (łącznie i na klienta), daty ważności oraz zakres (cały sklep, kategoria, produkty). Lista pokazuje statystyki użyć.
- Promocje automatyczne: darmowa dostawa od progu, rabat na zestaw (np. pistolet + magazynki −10%), promocje zaplanowane w czasie (np. Black Friday −15%).

### Klienci
- Lista klientów, szczegóły z historią zamówień, eksport. Obsługa żądań RODO (eksport i usunięcie danych).

### Zapytania „na wymiar”
- Lista zapytań ze statusami (nowe, w wycenie, wysłano wycenę, przyjęte, odrzucone), odpowiedź e-mailem i notatki.

### Wysyłka i płatności
- Metody dostawy: włączanie i wyłączanie, cena, opis, próg darmowej dostawy, czas realizacji pokazywany w sklepie.
- Metody płatności: włączanie i wyłączanie.
- Integracje: Allegro (OAuth), InPost ShipX, Fakturownia, SMTP. Panel pokazuje stan i przycisk „Testuj połączenie”. Klucze są w `.env`, a tokeny OAuth Allegro szyfrowane w bazie.

### Ustawienia sklepu
- Dane firmy (do stopki, faktur i e-maili), pasek informacyjny, ocena z Allegro, adresy e-mail powiadomień, treści regulaminu i polityk.

### Raporty
- Sprzedaż w okresie, najlepiej sprzedające się produkty, użycie kodów rabatowych, eksport CSV.

## 4. Wymagania prawne i jakościowe (Polska / UE)

- Regulamin, polityka prywatności, polityka cookies z banerem zgód (Consent Mode), informacja o prawie odstąpienia od umowy (14 dni) i wzór formularza odstąpienia.
- Omnibus: najniższa cena z 30 dni przy każdej obniżce.
- Ceny brutto z dopiskiem „zawiera VAT”. Na kasie widać pełny koszt dostawy przed złożeniem zamówienia.
- RODO: minimalizacja danych, eksport i usunięcie danych, rejestr zgód.
- Dostępność WCAG 2.1 AA (Europejski Akt o Dostępności obejmuje sklepy internetowe).
- Wydajność: LCP < 2,5 s na mobile, obrazy w `next/image` (AVIF/WebP).
- SEO: przyjazne URL-e (`/produkt/uchwyt-magnetyczny-na-pistolet`), sitemap, robots, kanoniczne adresy, dane strukturalne.
- Bezpieczeństwo: hasła w argon2/bcrypt, rate limiting logowania i formularzy, CSRF (Server Actions), nagłówki bezpieczeństwa, weryfikacja podpisów webhooków, kopie zapasowe bazy.
