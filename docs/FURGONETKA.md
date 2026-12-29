# Furgonetka – dostęp do API (instrukcja dla właściciela)

Sklep nadaje paczki przez Furgonetkę: InPost Paczkomat, kurier InPost i DPD. Integracja działa na **sandboxie**, czyli serwisie demonstracyjnym, w którym, jak pisze sama Furgonetka, „funkcje nie realizują zamówień, a dokumenty są jedynie poglądowe”. Dostęp **produkcyjny** jest potrzebny dopiero przed startem sklepu (Etap 15b).

Do czasu otrzymania danych sklep działa na testowym brokerze („mock”), więc nic nie czeka na Ciebie od razu.

## Jak działa połączenie

Furgonetka udostępnia API przez **OAuth2**:
1. Rejestrujesz w swoim koncie **aplikację** i dostajesz **Client ID** oraz **Client Secret**.
2. Sklep raz prosi Cię o zgodę: logujesz się do Furgonetki i zatwierdzasz dostęp aplikacji „3DP Shop”.
3. Sklep dostaje tokeny i przechowuje je w bazie **zaszyfrowane**. Hasło do Furgonetki nigdy nie trafia do sklepu ani do programisty.

Według dokumentacji Furgonetki token dostępu jest ważny 30 dni, a odświeżanie przedłuża autoryzację do 3 miesięcy. Sklep będzie odświeżał tokeny sam i powiadomi Cię e-mailem, jeśli trzeba będzie zatwierdzić dostęp ponownie.

## Krok 1. Konto sandbox (testowe)

1. Załóż konto na [sandbox.furgonetka.pl](https://sandbox.furgonetka.pl) („Załóż konto”), jako firma. To osobne konto, niezależne od produkcyjnego.
2. Zarejestruj aplikację OAuth w narzędziu „Aplikacje oAuth” sandboxa. Dokumentacja demo wskazuje adres [demo.furgonetka.pl/api/aplikacje-oauth](https://demo.furgonetka.pl/api/aplikacje-oauth), a odpowiednik produkcyjny jest pod `furgonetka.pl/api/aplikacje-oauth`.
   - Nazwa: `3DP Shop (sandbox)`.
   - Adres powrotu (redirect URI): `http://localhost:3000/api/integrations/furgonetka/callback`.
3. Zapisz **Client ID** i **Client Secret**.

Jeśli rejestracja aplikacji w sandboxie nie działa albo nie jest dostępna, napisz do pomocy technicznej Furgonetki i poproś o dostęp do sandboxa API. W pomocy Shoper podano kontakt `tech@furgonetka.pl`, ale potwierdź go na stronie Furgonetki.

## Krok 2. Konto produkcyjne (przed startem)

1. Na [furgonetka.pl](https://furgonetka.pl) załóż albo uzupełnij **konto firmowe** na dane firmy.
2. Włącz w koncie usługi, których używa sklep: **InPost Paczkomat**, **kurier InPost** i **DPD**.
3. Ustaw adres nadania i sposób płatności za przesyłki.
4. Włącz **logowanie dwuetapowe (2FA)** na koncie Furgonetki, bo to konto nadaje paczki z danymi klientów.
5. W [Aplikacjach oAuth](https://furgonetka.pl/api/aplikacje-oauth) dodaj aplikację `3DP Shop`. Adres powrotu: `https://<domena sklepu>/api/integrations/furgonetka/callback` (domenę ustalimy w Etapie 15a).
6. Przy stagingu (Etap 15a) załóż na tym koncie firmowym **klucz mapy punktów** („klient mapy” w ustawieniach mapy Furgonetki albo przez API). Dozwolone domeny: adres stagingu, a przed startem także domena sklepu. Klucz jest jawny, bo działa w przeglądarce klienta, i trafia do `NEXT_PUBLIC_FURGONETKA_MAP_KEY`. Konto sandbox jest prywatne, więc tam klucza nie ma: bez niego kasa pokazuje tylko wyszukiwarkę punktów. Z kluczem kasa pokazuje przycisk „Wybierz na mapie” (tylko paczkomaty InPost), a wyszukiwarka zostaje jako „Szukaj na liście”. Sklep czyta klucz przy każdym żądaniu, więc po jego wpisaniu wystarczy restart aplikacji, bez nowego builda.

Na produkcji dostęp zatwierdzasz **samodzielnie** w panelu admina sklepu: Wysyłka i płatności → Integracje → „Połącz z Furgonetką”. Tam też jest „Testuj połączenie”. Na komputerze deweloperskim ten sam przycisk działa z kontem sandbox.

## Krok 3. Ustawienia konta przed pierwszą paczką (sandbox i produkcja)

API pozwala nadać paczkę dopiero wtedy, gdy na koncie są:

1. **Zweryfikowany numer telefonu** (Ustawienia konta → dane konta, weryfikacja SMS).
2. **Zaakceptowane regulaminy:** InPost, InPost Kurier, DPD Domestic, „Oświadczenie o poprawności danych” i „Zgoda na pobieranie środków z salda”.
3. **Saldo** wystarczające na przesyłki. Nadanie pobiera opłatę z salda, a anulowanie ją zwraca.
4. W ustawieniach zaawansowanych: **„Numer referencyjny”** (numer zamówienia na etykiecie) i **„Zamówienie bez podjazdu kuriera”** (kuriera zamawiasz sam w panelu Furgonetki).

Na sandboxie (sprawdzone 4.11.2026) regulaminy i oświadczenia akceptuje się na stronie „Zgody” (`/konto/regulaminy`), telefon w danych konta (`/konto/moje/dane`), a opcje z punktu 4 w ustawieniach zaawansowanych (`/konto/zaawansowane`). Na produkcji adresy są te same, na `furgonetka.pl`. Akceptacja jest też możliwa przez `POST /regulations`, ale to oświadczenie w imieniu konta, więc robi ją właściciel w panelu.

Sklep odczytuje stan punktów 1–3 przez API, a przy nadaniu błąd Furgonetki podaje kod brakującego warunku.

## Co mi przekazać (przed Etapem 9)

- **Client ID** sandboxa. Nie jest tajny, więc może iść zwykłym e-mailem.
- **Client Secret** sandboxa, **tylko jednorazowym linkiem** (sekcja niżej).
- Login i hasło do **konta sandbox**, także jednorazowym linkiem. To konto bez prawdziwych danych i pieniędzy, a potrzebuję go, żeby raz zatwierdzić dostęp aplikacji i sprawdzać testowe przesyłki.
- Potwierdzenie, że redirect URI jest wpisany dokładnie tak jak wyżej.

**Nigdy nie przekazuj hasła do produkcyjnego konta Furgonetki.** Na produkcji połączenie zatwierdzasz sam, a ja dostaję tylko Client ID i Client Secret aplikacji produkcyjnej (przed Etapem 15b, tą samą bezpieczną metodą).

## Jak bezpiecznie przekazać dane

Client Secret razem z dostępem do konta pozwala nadawać paczki na koszt firmy i widzieć adresy klientów.

**Tak:**
1. Użyj jednorazowego, szyfrowanego linku, np. **Bitwarden Send** (darmowy) albo udostępniania elementu w **1Password**. Ustaw:
   - usunięcie po 1 dniu,
   - maksymalnie 1 otwarcie,
   - hasło do linku.
2. Link wyślij jednym kanałem (np. e-mailem), a hasło do linku **innym** (SMS albo telefon).
3. Napisz mi, kiedy wysłałeś link. Ja potwierdzę, że go otworzyłem. Jeśli link okaże się otwarty, zanim do niego wszedłem, wygeneruj nowy Client Secret w Aplikacjach oAuth, zmień hasło do konta sandbox i wyślij dane jeszcze raz.

**Nie:**
- komunikatory (Messenger, WhatsApp, SMS z samym sekretem), zwykły e-mail z sekretem w treści,
- zrzuty ekranu, zdjęcia ekranu, dokumenty Google, notatki współdzielone,
- issue lub komentarze na GitHubie, pliki w repozytorium.

Client ID i Client Secret trafiają wyłącznie do pliku `.env` lokalnie i `app.env` na serwerze. Żaden z nich nigdy nie jest commitowany. Tokeny dostępu trafiają do bazy, zaszyfrowane.

## Dla programisty (Etap 9)

Według dokumentacji OAuth2 Furgonetki:
- tokeny: `https://api.furgonetka.pl/oauth/token`, w sandboxie `https://api.sandbox.furgonetka.pl/oauth/token`; zgoda użytkownika przez `/oauth/authorize`; nagłówek `Authorization: Basic base64(client_id:client_secret)`;
- typy grantów: `authorization_code` (kod ważny 30 s, jednorazowy), `refresh_token` (jednorazowy, zwraca nową parę tokenów), `password` (z obsługą `2fa_required` przez `/oauth/2fa`) oraz `client_credentials` (token na 60 min, bez działania w imieniu użytkownika);
- token dostępu jest JWT i działa 30 dni, odświeżanie do 3 miesięcy, a jedna aplikacja może mieć najwyżej 20 sesji na użytkownika (kolejna unieważnia najstarszą).

Zakres REST API (przesyłki, etykiety, punkty, śledzenie, webhooki i ich podpis) jest w [dokumentacji REST](https://furgonetka.pl/api/rest). Adres powrotu `/api/integrations/furgonetka/callback` to nasza propozycja, którą trzeba zachować przy implementacji.

### Ustalenia z rozpoznania API (3.11.2026)

Źródła: specyfikacja OpenAPI (adres YAML jest w atrybucie `spec-url` strony `/api/rest`, plik ma w nazwie zmienny hash; serwery `https://api.furgonetka.pl` i `https://api.sandbox.furgonetka.pl`), strona mapy oraz notatki z testów na sandboxie w otwartej bibliotece [very-code-com/furgonetka-api-php](https://github.com/very-code-com/furgonetka-api-php/blob/main/docs/FURGONETKA-NOTES.md) (wrzesień 2026). Odpowiedzi nagramy na naszym koncie sandbox po połączeniu konta.

- **Wersje:** wersję wybiera nagłówek `Accept` (i `Content-Type` przy body), np. `application/vnd.furgonetka.v2+json`. Nieznana wersja nie jest błędem, tylko zwraca inny kształt danych, więc każdy endpoint ma w module wersję wpisaną na sztywno. Przesyłki i śledzenie są w v2, reszta w v1.
- **Tokeny:** refresh token jest jednorazowy i rotuje. Udane odświeżenie od razu unieważnia stary access token (401 dla żądania „w locie”, które trzeba raz powtórzyć). Zużyty refresh token zwraca 400 `invalid_grant`, a złe klucze aplikacji 401 `invalid_client`. Na jednego użytkownika i aplikację przypada najwyżej 20 sesji.
- **Komendy:** tworzenie i zamawianie przesyłek, dokumenty oraz test webhooka to `PUT /<x>-command/{uuid}` z UUID wybranym przez nas, a wynik odczytuje się przez `GET` (`queueing`, `running`, `successful`, `partial_success`, `error`, `cancelled`). Powtórzony `PUT` z tym samym UUID daje 400 `commandExists` i nie wykonuje się drugi raz. To nasza idempotencja: UUID liczymy deterministycznie z ID zamówienia.
- **Przesyłka:** `create-package-command` lub `POST /packages` (v2), a potem `order-commands`. Wymagane są `service_id` (umowa z `GET /account/services`, a nie nazwa przewoźnika; InPost Paczkomaty i InPost Kurier to osobne umowy), `pickup` (adres nadania sklepu), `receiver` (dla paczkomatu wystarczy `point`) i `parcels` (cm, kg). `user_reference_number` to numer zamówienia na etykiecie. Zamówienie przesyłki pobiera opłatę z salda konta i wymaga zweryfikowanego telefonu na koncie oraz zaakceptowanych regulaminów przewoźników (inaczej 409 `terms_and_conditions_not_valid`).
- **Koszt:** `POST /packages/calculate-price` wycenia kilku przewoźników naraz. Przewoźnik, który nie przyjmie paczki, wraca z `available: false`, a nie z błędem HTTP.
- **Etykieta:** `GET /packages/{id}/label` zwraca sam plik, 204 dopóki etykiety nie ma, a 404 dla przesyłki anulowanej. Format pliku (PDF, ZPL) ustala się przy zamówieniu albo w ustawieniach konta.
- **Punkty:** `POST /points/map` z `location.search_phrase` i `filters.services` (np. `inpost`, `dpd`), a `filters.point_id` sprawdza jeden punkt. Identyfikatorem punktu jest `code`. Fraza, której Furgonetka nie zlokalizuje, nie jest błędem: wracają punkty z centrum Warszawy.
- **Śledzenie:** `GET /packages/{id}/tracking` (v2) zwraca `parcels` z kluczem po numerze listu. Stany: `waiting`, `ordered`, `collect-problem`, `collected`, `transit`, `ready-for-transport`, `delivery`, `delivery-problem`, `waiting-for-receiver`, `delivered`, `unexpected-situation`, `canceled`, `returned`. W sandboxie `PUT /packages/tracking/simulate` symuluje zmiany stanu.
- **Webhook:** jeden adres na konto, ustawiany w panelu Furgonetki (albo przez `POST /account/settings/notification`, które nadpisuje wszystkie ustawienia powiadomień). Zapis wymaga udanego testu adresu. Odbiorca musi odpowiedzieć HTTP 200 z `{"status":"OK"}`, inaczej Furgonetka uznaje dostarczenie za błąd. Treść: `package_id`, `package_no`, `partner_order_id`, `tracking.{state,description,datetime,branch}`, `control`. `control` to `md5(package_id . package_no . partner_order_id . state . description . datetime . branch . token)`, gdzie `token` ustawia się w ustawieniach webhooka. To nie jest podpis, więc stan i tak pobieramy przez `GET /packages/{id}/tracking`. Powiadomienie przychodzi około minuty po zmianie i tylko dla ostatniego stanu.
- **Mapa punktów:** skrypt `https://furgonetka.pl/js/dist/map/map.js`, `new window.Furgonetka.Map({ apiKey, courierServices, callback, env: "sandbox" }).show()`. Wymaga klucza „klienta mapy” z listą dozwolonych domen (panel albo `POST /ecommerce/map/clients`, tylko właściciel konta firmowego, najwyżej 5 klientów). Klucz jest jawny, bo działa w przeglądarce. Callback zwraca `point.code`, `name` i `type`, ale bez adresu, więc adres pobieramy na serwerze przez `/points/map` z `point_id`.
- **Sprawdzone na naszym koncie sandbox (3.11.2026, tylko odczyty):**
  - Umowy (`GET /account/services`): jedna umowa `inpost` obsługuje i paczkomat (z `receiver.point`), i kuriera InPost (bez punktu), a DPD ma osobną umowę `dpd`. Wszystkie są umowami Furgonetki (`owner: furgonetka`), a ich identyfikatory moduł czyta z API.
  - Walidacja (`POST /packages/validate`, 204 = poprawna): każda paczka wymaga `parcels[].type` (`package`). Pole `name` nadawcy nie może zawierać cyfr (`notAlpha`), więc nazwa sklepu idzie w `company`. Gabaryt C (41 × 38 × 64 cm) przechodzi do paczkomatu, a wyższa paczka dostaje `packageDimensionExceededDomestic`. Nadanie w paczkomacie to `pickup.point`. Zły kod pocztowy daje `cityNotMatchToPostalCode`.
  - Wycena: podanie `value` dolicza ubezpieczenie (`amount_free_insurance: 0`), więc moduł nie deklaruje wartości paczki.
  - Punkty: wyszukiwanie InPost miesza paczkomaty (`type: PACZKOMAT`) i PaczkoPunkty (`POP`), więc dla metody „Paczkomat” filtrujemy `parcel_machine`. Fraza nieznana zwraca punkty z Warszawy, a `point_id` zwraca dokładnie jeden punkt.
  - Etykieta: format strony wybiera się przy zamówieniu (`label.page_format`) albo przy pobraniu (`?label[page_format]=a6`). Startowe przesyłki sandboxa nie mają etykiety (204) ani zdarzeń śledzenia.
  - Pierwsza paczka testowa (4.11.2026, paczkomat, z nadaniem w paczkomacie): komenda tworzenia przechodzi `queueing` → `successful` w około sekundę, a zamówienie `queueing` → `running` → `successful` w około 3 s. Etykieta pobrana z `label[page_format]=a6` ma stronę 297 × 421 pt (A6). `user_reference_number` trafia na przesyłkę, ale `order_number` zostaje `null`, więc `partner_order_id` w webhooku bywa puste i nie może służyć do rozpoznania testu adresu. Moduł rozpoznaje go po tym, że przesyłki z testu nie ma na koncie.
  - Śledzenie: `state` przesyłki zostaje `ordered` także po doręczeniu, więc aktualny stan bierzemy z najnowszego zdarzenia `GET /packages/{id}/tracking`. Zdarzenia przychodzą od najnowszego, z datą ISO 8601 z przesunięciem strefy. `PUT /packages/tracking/simulate` (`packages_id`, `package_no`, `tracking_state`) dopisuje syntetyczne zdarzenia co 10 minut, a `sync-shipments` przestawił po nim przesyłkę i zamówienie na `DELIVERED`.
  - Ustawienia konta: `GET /account` zwraca `phone_verification.phone_verified`, `balance` i `is_send_blocked`, a `GET /regulations` zwraca listę regulaminów z polem `accepted`.

- **Błędy:** walidacja to `{"errors":[{"path","message","details","code"}]}`, autoryzacja `{"code","message","details"}`, a endpoint tokenów zwraca błędy w formacie RFC 6749. Dopasowujemy po `code` i `path`, nigdy po treści komunikatu. Limit wynosi 500 albo 5000 żądań na godzinę, zależnie od endpointu, z nagłówkami `X-RateLimit-*`.

## Źródła (sprawdzone 3.11.2026)

- [Furgonetka – Dokumentacja OAuth2](https://furgonetka.pl/api/oauth?lang=en_GB): rejestracja aplikacji, granty, czasy życia tokenów, 2FA
- [Furgonetka – Dokumentacja OAuth2 (demo/sandbox)](https://demo.furgonetka.pl/api/oauth?lang=en_GB): hosty `api.sandbox.furgonetka.pl`
- [Furgonetka – Aplikacje oAuth](https://furgonetka.pl/api/aplikacje-oauth)
- [Furgonetka – Dokumentacja REST API](https://furgonetka.pl/api/rest)
- [sandbox.furgonetka.pl](https://sandbox.furgonetka.pl): serwis demonstracyjny
- [Furgonetka – Mapa punktów](https://furgonetka.pl/api/mapa): skrypt, opcje i wynik wyboru punktu
- [Furgonetka – Changelog REST API](https://furgonetka.pl/api/rest/changelog?lang=en_GB)
- [very-code-com/furgonetka-api-php – notatki z sandboxa](https://github.com/very-code-com/furgonetka-api-php/blob/main/docs/FURGONETKA-NOTES.md): nieoficjalne, Apache 2.0
- [Shoper – Integracja z Furgonetka.pl (pomoc zewnętrzna, kontakt do wsparcia technicznego)](https://www.shoper.pl/learn/?p=18873)
