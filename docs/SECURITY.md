# Bezpieczeństwo i ochrona danych – 3DP Shop

Sklep przetwarza dane osobowe (imię, nazwisko, e-mail, telefon, adres, NIP), dane logowania i informacje o zakupach. Część klientów to posiadacze pozwoleń na broń, więc informacja „ta osoba kupuje akcesoria do broni” jest wrażliwa wizerunkowo i nie może wyciec. Bezpieczeństwo ma pierwszeństwo przed wygodą i szybkością developmentu.

## 1. RODO i minimalizacja danych

- Zbieramy tylko dane potrzebne do realizacji zamówienia, faktury i konta. Nie pytamy o numer pozwolenia, model posiadanej broni ani datę urodzenia.
- Każda zgoda (regulamin, newsletter, cookies) zapisuje się z datą, wersją dokumentu i źródłem (tabela `Consent`).
- **Newsletter (Etap 14c):**
  - Gość jest zapisany dopiero po potwierdzeniu adresu przyciskiem za linkiem z e-maila (double opt-in), bo w kasie można wpisać cudzy adres. Zaznaczenie w kasie zapisuje `Consent` ze źródłem `checkout`: u gościa to tylko prośba, a dowodem zgody jest dopiero wpis `newsletter-confirmation`. Każdy link działa 7 dni od swojej wysyłki i nowe zamówienie tego nie przedłuża, a niepotwierdzony zapis z adresem potem usuwa `retention`. Konto ma adres potwierdzony przy rejestracji, więc wystarcza zaznaczenie w kasie albo przełącznik.
  - **Zgody sprzed tej zmiany:** zgoda konta obowiązuje dalej. Gość, który zaznaczył newsletter wcześniej, nie potwierdził adresu, więc **nie jest na liście** i nie trafi do eksportu; jego `Consent` zostaje jako zapis. Zapisze się przy następnym zamówieniu.
  - Wypisanie działa bez logowania, linkiem z przyciskiem. Samo otwarcie linku (np. przez skaner poczty) niczego nie zmienia. Link jest zaszyfrowany (AES-256-GCM), nie wygasa, nie pokazuje adresu e-mail, konta ani pseudonimu i umożliwia tylko wypisanie tej jednej osoby. Wiersz z adresem gościa znika od razu, a zgody i ich wycofanie zostają jako dowód.
  - **Eksport listy (Etap 14d):** plik ma tylko adres, datę i źródło zgody oraz link wypisania. POST z panelu, 20 na 15 min, `no-store`, a w dzienniku jest sama liczba wierszy. Fraza wyszukiwania nie trafia do adresu strony.
  - `/newsletter` wysyła link ponownie. Odpowiedź jest zawsze taka sama, a adresu szukamy dopiero po jej wysłaniu. Limity: 3 linki na dobę na adres, 10 na godzinę na IP, przyciski 30 na godzinę na IP.
  - Tokeny nie trafiają do logów aplikacji, a strony z tokenem mają `no-referrer`, `noindex`, nonce w CSP i nie ładują analityki.
- **Opinie (Etap 17):**
  - Zgoda na e-mail z prośbą o opinię jest osobna, niezaznaczona i zapisana w `Consent` z zamówieniem. Wycofanie działa bez logowania, przyciskiem za zaszyfrowanym linkiem; samo otwarcie niczego nie zmienia.
  - Publicznie widać tylko ocenę, tekst, podpis wybrany przez klienta (domyślnie imię) i datę. Numer zamówienia widzi tylko admin.
  - Tekst i podpis to zwykły tekst, bez HTML. Nie trafiają do logów ani do `AuditLog`, który ma tylko status i kod powodu.
  - Eksport danych zawiera opinie klienta. Po usunięciu danych opublikowana opinia zostaje bez podpisu i powiązania z kontem, a pozostałe znikają (`docs/LEGAL-TODO.md`, punkt 15).
- Klient może pobrać swoje dane (eksport JSON) i usunąć konto. Zamówienia, które musimy przechowywać dla celów księgowych (5 lat), są anonimizowane w zakresie niewymaganym przez prawo.
- Usunięcie konta jest twarde i atomowe (`docs/ARCHITECTURE.md`, „Usunięcie konta”): hasło, jednorazowy link ważny 1 h (w bazie tylko HMAC), przycisk potwierdzenia i jedna transakcja z ponownym sprawdzeniem blokad. Zostają: zanonimizowane zamówienia, zgody bez `userId` oraz `emailHmac` (limity kodów rabatowych i przypisanie zgód; podstawa i okres w `docs/LEGAL-TODO.md`). Zastępczy e-mail zamówienia jest w domenie `.invalid` i nic nie może na niego zostać wysłane.
- Retencja: koszyki gości 30 dni, nieaktywne konta niepotwierdzone 30 dni, niepotwierdzone zapisy na newsletter 7 dni, odrzucone opinie 12 miesięcy od decyzji, logi aplikacji maks. 30 dni, zapytania „na wymiar” bez zamówienia 12 miesięcy (razem ze zdjęciami; powiązane z zamówieniem zostają, dopóki dane jego klienta), wygasłe sesje od razu po wygaśnięciu, znane urządzenia (tylko HMAC losowego identyfikatora z ciasteczka) 180 dni od ostatniego logowania, dziennik akcji admina (`AuditLog`, z adresem IP) 12 miesięcy. Sesja nie przechowuje adresu IP ani pełnego User-Agenta, tylko ogólny opis urządzenia („Chrome na Windowsie”). Czyszczenie robi zadanie cykliczne. Kopie zapasowe trzymają usunięte dane jeszcze do końca swojej retencji (domyślnie 30 dni, `BACKUP_KEEP_DAYS`), a po odtworzeniu wszyscy są wylogowani, zadania w tle stoją i `restore.sh deleted` pokazuje, kogo trzeba usunąć ponownie.
- Procedura incydentu: wykrycie → zabezpieczenie → ocena → zgłoszenie do UODO w 72 h (jeśli wymagane) → informacja dla klientów. Polecenia i kontakty: `docs/INCIDENT.md`.
- Faktury: PDF tylko dla właściciela zamówienia, posiadacza linku do zamówienia i admina (wpis w `AuditLog`), bez publicznych linków dostawcy i bez kopii w sklepie. NIP, nazwa i adres nabywcy nie trafiają do logów ani audytu.
- Dane firmy po NIP (`/api/gus`): do wykazu podatników VAT idzie tylko NIP, a z odpowiedzi zostają nazwa i adres. Odpowiedzi trzymamy dobę w pamięci serwera, nie w bazie.
- Wybór w banerze cookies: `Consent` ma tylko losowy identyfikator z ciasteczka `__Host-consent`, bez konta, e-maila i IP, więc nie da się go przypisać do klienta i nie ma go w eksporcie danych. Numer wyboru widać w „Ustawieniach cookies”.
- Umowy powierzenia danych z dostawcami (hosting, e-mail, Przelewy24, Furgonetka, Fakturownia) – po stronie właściciela.

## 2. Uwierzytelnianie i sesje

- Hasła hashowane przez **argon2id** (`@node-rs/argon2`) z parametrami OWASP Password Storage Cheat Sheet: m=19 MiB, t=2, p=1, w formacie PHC, więc parametry da się później podnieść. Weryfikacja w stałym czasie. Hashe starszego formatu (scrypt Better Auth) i ze słabszymi parametrami są przehaszowywane przy najbliższym poprawnym logowaniu. W jednym procesie liczą się naraz najwyżej 4 hashe, a logowanie na nieistniejący e-mail też liczy hash, więc czas odpowiedzi nie zdradza, czy konto istnieje. Minimum 10 znaków i sprawdzenie na liście wycieków (Have I Been Pwned, k-anonymity) przy rejestracji i zmianie hasła.
- Sesje w ciasteczkach `httpOnly`, `Secure`, `SameSite=Lax`, z rotacją po zalogowaniu i wylogowaniem na wszystkich urządzeniach.
- **Konto admina: obowiązkowe 2FA (TOTP)**, krótsza sesja (np. 8 h), powiadomienie e-mail o logowaniu z nowego urządzenia.
- **Blokada logowania społecznościowego dla admina:** konto `ADMIN` loguje się wyłącznie e-mailem, hasłem i 2FA, bo logowanie przez Google omijałoby wymagane 2FA i uzależniało panel od zewnętrznego konta. Serwer odrzuca sesję `ADMIN` z callbacku OAuth i każde łączenie konta społecznościowego z `ADMIN`, a nadanie tej roli usuwa istniejące połączenia. Blokadę pokrywa test automatyczny (Etap 8).
- **Zmiana e-maila admina (Etap 12b-2)** ma własną ścieżkę w panelu (`src/lib/auth/admin-email-change.ts`), bo link z `/change-email` w Better Auth loguje bez drugiego składnika. `/change-email` dalej odrzuca rolę `ADMIN`. Kolejno: hasło i kod TOTP, link na nowy adres i powiadomienie na obecny, potem potwierdzenie przyciskiem w zalogowanej sesji tego samego admina. Link sam nie loguje i nie zmienia niczego po otwarciu. Token (32 losowe bajty, w bazie tylko HMAC, w linku po `#`, więc nie trafia do logów serwera, refererów ani adresu logowania) działa godzinę i raz, a nowa prośba unieważnia poprzednią. Zmiana kończy pozostałe sesje i kasuje niewykorzystane tokeny konta (np. resetu hasła), a oba adresy dostają e-mail.
- **Ponowne potwierdzenie tożsamości** (`src/lib/admin/confirm-admin.ts`): zmiana konta do przelewów i e-maila admina oraz usunięcie danych klienta wymaga hasła **i** kodu TOTP, mimo aktywnej sesji. Limit to 5 prób na 15 min na admina, wspólny dla wszystkich tych akcji. Kod działa raz we wszystkich potwierdzeniach w panelu (kod użyty wcześniej do samego logowania przejdzie, dopóki jest ważny; potrzebne jest też hasło). Odpowiedź nie mówi, która część była zła.
- **Usunięcie danych klienta w panelu** (Etap 12c) też wymaga hasła i kodu TOTP, z tym samym limitem, bo nie da się go cofnąć. Eksport danych klienta działa jak eksport CSV zamówień: POST z panelu, 20 na 15 min, wpis w dzienniku. Dziennik ma identyfikator konta albo numer zamówienia gościa i liczbę zamówień, bez danych osobowych.
- **Konto do przelewów:** o każdej zmianie sklep pisze na e-mail admina i na adresy powiadomień. Wiadomość i dziennik mają tylko 4 ostatnie cyfry.
- **Adresy powiadomień** dostają też kopie wiadomości do klientów, więc o ich zmianie sklep pisze do admina i na poprzednie adresy.
- **Zmiana e-maila klienta:** hasło (jeśli konto je ma), link na obecny adres, potem na nowy; po zmianie koniec wszystkich pozostałych sesji i e-mail na stary adres.
- Cookie cache sesji Better Auth zostaje wyłączony: usunięcie konta, wylogowanie wszędzie i zmiana hasła działają na innych urządzeniach od razu.
- Automatyczne łączenie z Google tylko po zweryfikowanym e-mailu po obu stronach, także w sklepie (`docs/ARCHITECTURE.md`, sekcja „Logowanie Google”). Tej ochrony nie wyłączamy.
- Rate limiting: logowanie (np. 5 prób na 15 min na konto i IP), rejestracja, reset hasła, formularze kontaktowe, kody rabatowe, BLIK. Po przekroczeniu limitu blokada czasowa, nie trwała. Od Etapu 15b także koszyk (300 zmian na 15 min i 100 nowych koszyków gości na godzinę z IP) i wyszukiwarka (120 na minutę z IP).
- **Znane urządzenie:** przeglądarka, z której to konto już się logowało, ma osobny licznik błędnych haseł, więc obca osoba, która zna e-mail admina, nie zablokuje mu logowania.
- Reset hasła: jednorazowy token ważny 30 min, przechowywany jako hash; odpowiedź zawsze taka sama („jeśli konto istnieje, wysłaliśmy e-mail”), żeby nie zdradzać, czy e-mail jest w bazie.
- Weryfikacja e-maila przed pierwszym logowaniem hasłem.

## 3. Autoryzacja

- Każda Server Action i każdy Route Handler sprawdza: czy użytkownik jest zalogowany, czy ma właściwą rolę **i czy zasób należy do niego**. Ochrona w `proxy.ts` to tylko pierwsza warstwa.
- Brak IDOR: zapytania o zamówienia, adresy i faktury klienta zawsze filtrowane po `userId` z sesji, nigdy po ID z parametru.
- Zamówienia gości: dostęp do `/zamowienie/...` tylko przez losowy token (min. 128 bitów, porównanie w stałym czasie), z datą wygaśnięcia; po zalogowaniu zamówienie można przypiąć do konta.
- **Ponowne wysłanie linku** (`/znajdz-zamowienie`, `/odstap-od-umowy`): odpowiedź i jej czas nie zależą od tego, czy zamówienie istnieje, bo szukanie dzieje się po odpowiedzi. Link idzie tylko na adres z zamówienia. Limity: 5 na dobę na parę numer i e-mail, 10 na godzinę na IP, w kluczach tylko HMAC. Numer i e-mail nie trafiają do adresów ani logów.
- **Anulowanie przez klienta:** tylko nieopłacone zamówienie, właściciel z sesji albo token. Limity na godzinę: 20 na konto, 10 na token, 30 na IP. Wpis w historii zamówienia ma aktora `customer:<id>` albo `guest`.
- **Opinie:** tylko dostarczone zamówienie, do którego klient ma token albo które należy do konta z sesji, i tylko produkty z tego zamówienia. Limity: 30 na dobę na konto, 20 na token, 40 na IP; wycofanie zgody 30 na godzinę na IP. Publikuje wyłącznie admin.
- **Poprawienie e-maila w zamówieniu (Etap 14d):** potwierdzenie mogło trafić do obcej osoby, więc zamówienie dostaje nowy token, a stary link przestaje działać od razu. Konto, które widziało zamówienie tylko dzięki adresowi, też traci dostęp. Dziennik i historia mają nazwy zmienionych pól, bez wartości.
- **Podgląd produktu (Etap 14d):** szkic widać tylko pod adresem w `/admin`, po `requireAdmin()`, z `no-store` i `noindex`. Nie ma tajnego linku, który można by przekazać, a adres w sklepie odpowiada 404. Zdjęcia szkicu, tak jak wszystkie zdjęcia produktów, są pod losową nazwą pliku.
- **Przyciski strony głównej** prowadzą tylko do stron sklepu, więc przejęta sesja panelu nie zrobi z nich przekierowania na obcą stronę.
- Wszystkie akcje admina zapisują się w dzienniku (`AuditLog`: kto, co, kiedy, IP, przed/po). Dziennika nie da się edytować z panelu. Zapisuje pełny adres IP admina (wyjątek od zasady „IP tylko jako HMAC”, bo służy do wykrycia przejęcia konta), a w polach przed/po tylko statusy, kwoty i flagi, bez danych klientów. Wiersze starsze niż 12 miesięcy usuwa zadanie `retention`. Każda akcja serwerowa panelu przechodzi przez `runAdminAction()` (`src/lib/admin/action.ts`): rola `ADMIN` z 2FA i sesją młodszą niż 8 h, limit 300 zmian na 15 min (odczyty, np. wyszukiwarka zamówień, mają osobny licznik), Zod. Eksport CSV zamówień działa tylko przez POST z panelu, ma limit 20 na 15 min, zabezpiecza komórki przed formułami i zawsze zostawia wpis w dzienniku. Eksport raportów ma te same zasady i osobny limit 20 na 15 min; zawiera tylko sumy, bez danych klientów, a w dzienniku zostaje rodzaj raportu, okres i liczba wierszy. Etykieta przesyłki (imię, adres, telefon) ma te same zasady co eksport, z limitem 60 na 15 min. „Napisz do klienta” ma limit 30 na 15 min, a treści wiadomości sklep nie zapisuje ani nie loguje. Test połączenia i łączenie z Furgonetką mają wspólny limit 10 na 15 min; panel, logi i dziennik dostają tylko wynik (np. „złe klucze”) i nazwy brakujących zmiennych, nigdy klucz ani jego część. Przy danych nadawcy i ustawieniach sklepu dziennik zapisuje tylko nazwy zmienionych pól.

## 4. Dane wejściowe i wyjściowe

- Walidacja każdego wejścia przez Zod na serwerze (typy, długości, formaty: e-mail, telefon, kod pocztowy, NIP z sumą kontrolną).
- Prisma z parametrami – zero zapytań sklejanych ze stringów (`$queryRawUnsafe` zabronione).
- Rich text (opisy produktów, artykuły) sanityzowany po stronie serwera przed zapisem i renderowaniem (allowlista tagów). Opis produktu i treść artykułu są zapisane jako JSON edytora, nie HTML: `cleanRichText()` buduje go od nowa z dozwolonych elementów i adresów, a sklep renderuje go elementami React. Zdjęcie w artykule może pochodzić tylko z własnego storage. Żadnego `dangerouslySetInnerHTML` z niesanityzowaną treścią.
- Upload plików (zdjęcia produktów, załączniki do zapytań): sprawdzanie typu po zawartości (magic bytes), limit rozmiaru, losowe nazwy, usuwanie metadanych EXIF (w tym GPS), przetwarzanie przez `sharp`, przechowywanie poza katalogiem kodu. Zdjęcia produktów i kategorii wgrywa tylko admin (`POST /api/admin/media`, 120 na 15 min, wpis w `AuditLog`); zapisujemy wyłącznie nowo zakodowany WebP, a `/media` podaje pliki z `nosniff` i pustym CSP. Zdjęcia do zapytań „na wymiar” wysyła każdy (`POST /api/inquiries`): najwyżej 5 po 10 MB, razem 25 MB, wysyłanie do 3 minut, 10 formularzy na godzinę z adresu i 60 w całym sklepie, 4 naraz; treść żądania czytamy tylko do limitu, a zapisujemy dopiero, gdy wszystkie zdjęcia przejdą przez `sharp`. Leżą w folderze `inquiries`, którego `/media` nie zna. Widzi je tylko admin z 2FA (`GET /api/admin/inquiries/photos/<id>`, `no-store`, sprawdzane przy każdym odczycie, więc bez podpisanych linków, które działałyby dla każdego, kto je dostanie).
- Caddy przyjmuje do 30 MB tylko na dwóch trasach z plikami (`/api/inquiries`, `/api/admin/media`), a wszędzie indziej do 2 MB.
- Komunikaty błędów dla użytkownika ogólne; szczegóły tylko w logach serwera.

## 5. Płatności i integracje

- Sklep nigdy nie przetwarza ani nie zapisuje danych kart płatniczych – robi to Przelewy24.
- Webhooki (Przelewy24, Furgonetka): weryfikacja podpisu, idempotencja, sprawdzenie kwoty i waluty z zamówieniem w bazie, odrzucanie powtórek.
- Kwoty zawsze liczone na serwerze; wartości z formularza ignorowane.
- Klucze API tylko w zmiennych środowiskowych. Tokeny OAuth (Allegro) w bazie szyfrowane (AES-256-GCM, klucz w `ENCRYPTION_KEY`).
- Wywołania zewnętrzne z timeoutem i bez logowania pełnych odpowiedzi zawierających dane osobowe.

## 6. Nagłówki i konfiguracja

- HTTPS wszędzie, HSTS (rok, bez `includeSubDomains` do czasu, aż każda subdomena ma HTTPS), przekierowanie z HTTP.
- Nagłówki: `Content-Security-Policy` (dozwolone tylko potrzebne domeny: P24, mapa punktów Furgonetki, analityka po zgodzie; nonce na stronach dynamicznych z danymi użytkownika, czyli kasa, zamówienie, konto, logowanie i admin, a statyczna polityka na stronach katalogu, bo nonce wyłącza ISR wymagane przez `docs/SEO.md`; szczegóły w `docs/ARCHITECTURE.md`, sekcja 8), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `frame-ancestors 'none'`.
- Ciasteczka wyłącznie niezbędne bez zgody; analityka i marketing dopiero po zgodzie.
- Panel admina z nagłówkiem `X-Robots-Tag: noindex`.

## 7. Logi i monitoring

- Logi strukturalne bez danych osobowych: zamiast e-maila i adresu ID zamówienia albo hash.
- Monitoring błędów (np. Sentry) z wyłączonym wysyłaniem danych użytkownika i treści formularzy.
- **Alerty (Etap 14d):** piąte nieudane hasło lub kod do konta `ADMIN` w ciągu godziny, nieudane e-maile, stojące zadania cykliczne, nieudana kopia zapasowa i awarie P24, Furgonetki i Fakturowni trafiają na pulpit i e-mailem do właściciela, najwyżej raz dziennie na rodzaj. Wiadomość nie ma danych osobowych, adresu IP ani e-maila konta.
- `GET /api/health/background` jest publiczny i mówi tylko `ok`, `attention` albo `unavailable`, bez nazwy awarii.
- Alertu o nietypowej liczbie zamówień jeszcze nie ma. Zastępuje go częściowo e-mail o każdym nowym zamówieniu.

## 8. Infrastruktura

- Baza dostępna tylko z sieci kontenerów (bez portu na zewnątrz). Osobny użytkownik bazy dla aplikacji z minimalnymi uprawnieniami: `shop_app` nie zmieni struktury ani historii migracji, migruje `shop_migrator`, a kopię robi `shop_backup`, który tylko czyta.
- Limity i dziennik używają adresu IP połączenia: Caddy zastępuje `X-Forwarded-For`, a aplikacja nie czyta żadnego innego nagłówka (`docs/DEPLOYMENT.md`).
- Klucz SSH GitHub Actions umie tylko wdrożyć wersję z naszego rejestru, a do publicznych logów Actions trafiają same kroki, bez komunikatów bazy i aplikacji. Akcje spoza GitHuba nie są używane.
- Caddy nie prowadzi logu dostępu, a błędy zapisuje bez adresu żądania i IP, bo adres może mieć token zamówienia. Logi kontenerów są ograniczone do 50 MB na usługę.
- Kopie zapasowe codziennie, **szyfrowane** kluczem publicznym (serwer nie odczyta własnych starych kopii, a klucz prywatny ma tylko właściciel), przechowywane poza serwerem 30 dni (siedem najnowszych zawsze), z próbą raz w miesiącu (`docs/DEPLOYMENT.md`, „Kopie zapasowe”).
- Serwer: logowanie SSH kluczem, wyłączone logowanie hasłem i roota, aktualizacje bezpieczeństwa, firewall.
- Staging nigdy nie używa prawdziwych danych klientów (seed z danymi fikcyjnymi).
- Obraz Dockera uruchamiany jako użytkownik bez uprawnień roota.

## 9. Zależności i kod

- Nowa paczka tylko po sprawdzeniu: popularność, data ostatniego wydania, utrzymanie, licencja. Bez paczek „na jedną funkcję”.
- `package-lock.json` w repo, `npm ci` w CI.
- GitHub: Dependabot (zależności i Actions), secret scanning, ochrona brancha `main` (wymagany PR i zielone CI).
- `npm audit --audit-level=high` w CI.
- Przegląd całej aplikacji według OWASP ASVS, poziom 1, z dowodami i otwartymi punktami: `docs/SECURITY-REVIEW.md`. Powtórz go przed dużą zmianą logowania, płatności albo panelu.
