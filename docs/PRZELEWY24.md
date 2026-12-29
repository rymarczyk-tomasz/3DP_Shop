# Przelewy24 – dostęp do API (instrukcja dla właściciela)

Sklep przyjmuje płatności online i BLIK przez Przelewy24 (P24). Przelew tradycyjny obsługujemy sami, bez P24. Integracja działa na **sandboxie** (środowisku testowym bez prawdziwych pieniędzy), a dane **produkcyjne** są potrzebne dopiero przed startem sklepu (Etap 15b).

Do czasu otrzymania danych sandbox sklep działa na testowym operatorze („mock”), więc nic nie czeka na Ciebie od razu.

## Krok 1. Konto firmowe w Przelewy24

1. Na [przelewy24.pl](https://www.przelewy24.pl) zarejestruj konto firmowe na dane firmy i zaakceptuj umowę.
2. Po rejestracji P24 wyśle e-mail „Ważne informacje”. Jest w nim **numer ID**, który jest też loginem do panelu. Zachowaj tę wiadomość.
3. P24 weryfikuje firmę i stronę sklepu, zanim włączy płatności produkcyjne. Strona musi być wtedy dostępna z regulaminem, danymi firmy i polityką prywatności. To będzie gotowe po Etapie 14, więc weryfikację produkcyjną kończymy przed startem. Do sandboxa nie jest potrzebna.

## Krok 2. Konto sandbox (testowe)

1. Zaloguj się do panelu transakcyjnego Przelewy24.
2. W zakładce **„Moje dane”** wybierz konto w **Sandbox**, żeby je utworzyć.
3. Dane logowania do panelu sandbox przyjdą **osobnym e-mailem**. Panel sandbox jest pod [sandbox.przelewy24.pl](https://sandbox.przelewy24.pl).

Jeśli opcji sandbox nie ma w panelu, P24 podaje jako alternatywę formularz kontaktowy na stronie pomocy (link w źródłach).

## Krok 3. Dane do integracji

Zaloguj się do panelu **sandbox** i wejdź w **Moje konto → Moje dane → Ustawienia → Dane API i konfiguracja**. Jeśli masz kilka kont, najpierw wybierz właściwe.

| Dana | Skąd | Uwagi |
|---|---|---|
| ID sprzedawcy (Merchant ID) | e-mail „Ważne informacje” albo login do panelu sandbox | |
| ID sklepu (POS ID) | ta sama sekcja panelu | zwykle taki sam jak ID sprzedawcy |
| Klucz CRC | Dane API i konfiguracja | **sekret** |
| Klucz API („klucz do raportów”) | Dane API i konfiguracja | **sekret** |

W tej samej sekcji jest pole **„Adres IP”**. Wpisz w nim adres serwera, który podam przed Etapem 7 (staging), i kliknij „Zachowaj”. Bez tego klucz API może nie działać.

**Dane z sandboxa i z produkcji są różne.** Nie mieszaj ich i przekazuj osobno.

## Krok 4. BLIK z kodem w sklepie

Na start klient płaci BLIK-iem na stronie P24. Kasa może mieć własne pole na 6-cyfrowy kod, wtedy klient nie wychodzi ze sklepu (u operatorów nazywa się to zwykle „BLIK level 0”). Pole dodamy, gdy P24 potwierdzi usługę. Napisz do opiekuna albo pomocy technicznej P24 i poproś o włączenie **BLIK z kodem wpisywanym na stronie sklepu przez API** na koncie sandbox, a później produkcyjnym. W odpowiedzi zapisz, czy usługa jest włączona i czy wymaga osobnego aneksu.

TODO(owner): potwierdź u P24, że BLIK level 0 jest dostępny na Twoim koncie.

## Co mi przekazać (przed Etapem 7)

- ID sprzedawcy i ID sklepu (POS) z sandboxa. Nie są tajne, więc mogą iść zwykłym e-mailem.
- Klucz CRC i klucz API z sandboxa, **tylko jednorazowym linkiem** (sekcja niżej).
- Informację, czy BLIK z kodem w sklepie jest włączony.

**Nie przekazuj hasła do panelu P24**, ani sandbox, ani produkcyjnego. Do integracji wystarczą klucze.

Dane produkcyjne przekażesz przed startem (Etap 15b) tą samą metodą. Najlepiej wpisz je wtedy sam do pliku `app.env` na serwerze (`docs/DEPLOYMENT.md`, „Produkcja”).

## Jak bezpiecznie przekazać klucze

Klucze CRC i API pozwalają tworzyć transakcje i zwroty w imieniu sklepu, więc traktuj je jak hasło do konta bankowego.

**Tak:**
1. Użyj jednorazowego, szyfrowanego linku, np. **Bitwarden Send** (darmowy) albo udostępniania elementu w **1Password**. Ustaw:
   - usunięcie po 1 dniu,
   - maksymalnie 1 otwarcie,
   - hasło do linku.
2. Link wyślij jednym kanałem (np. e-mailem), a hasło do linku **innym** (SMS albo telefon).
3. Napisz mi, kiedy wysłałeś link. Ja potwierdzę, że go otworzyłem. Jeśli link okaże się otwarty, zanim do niego wszedłem, wygeneruj w panelu P24 nowe klucze i wyślij je jeszcze raz.

**Nie:**
- komunikatory (Messenger, WhatsApp, SMS z samym kluczem), zwykły e-mail z kluczem w treści,
- zrzuty ekranu, zdjęcia ekranu, dokumenty Google, notatki współdzielone,
- issue lub komentarze na GitHubie, pliki w repozytorium.

Klucze trafiają wyłącznie do pliku `.env` lokalnie i `app.env` na serwerze. Żaden z nich nigdy nie jest commitowany.

## Dla programisty (Etap 7)

Moduł: `src/lib/integrations/p24` (`PaymentProvider`). Ustalenia ze specyfikacji OpenAPI P24 (`developers.przelewy24.pl/yaml/pl_documentation_1.0.yaml`, sprawdzone 4.11.2026):

- Adresy: sandbox `https://sandbox.przelewy24.pl/api/v1`, produkcja `https://secure.przelewy24.pl/api/v1`, strona płatności `/trnRequest/{token}`. Basic Auth: login to POS ID, hasło to klucz API. Test połączenia: `GET /testAccess`.
- Podpis `sign` to SHA-384 (hex) z JSON-a o stałej kolejności kluczy, zakończonego `crc`:
  - `transaction/register`: `sessionId, merchantId, amount, currency, crc`;
  - powiadomienie o płatności (`urlStatus`): `merchantId, posId, sessionId, amount, originAmount, currency, orderId, methodId, statement, crc`;
  - `transaction/verify` (PUT): `sessionId, orderId, amount, currency, crc`;
  - powiadomienie o zwrocie: `orderId, sessionId, refundsUuid, merchantId, amount, currency, status, crc`.
- P24 wysyła powiadomienie **tylko o udanej płatności** i ponawia je po 3, 5, 15, 30, 60, 150 i 450 minutach, dopóki sklep nie wykona `transaction/verify`. O płatności nieudanej lub przerwanej P24 nie informuje.
- Zwroty: `POST /transaction/refund` z `requestId` (do 45 znaków), `refundsUuid` (do 35 znaków), `urlStatus` i pozycjami (`orderId` P24, `sessionId`, kwota, tytuł do 35 znaków). P24 `orderId` moduł bierze z `GET /transaction/by/sessionId/{sessionId}`. Wynik przychodzi powiadomieniem (`status` 0: wykonany, 1: odrzucony).
- BLIK level 0 (na później, po potwierdzeniu usługi): `register` z obiektem `additional.PSU` (IP i User-Agent klienta, wymagane), potem `POST /paymentMethod/blik/chargeByCode` (`token`, `blikCode`). Kody sandboxa: `777XXX` daje sukces, każdy inny kod daje błąd. O odrzuceniu informuje tylko opcjonalne dodatkowe powiadomienie BLIK (`urlCardPaymentNotification`).
- Adresy IP serwerów P24 dla powiadomień: `5.252.202.254`, `5.252.202.255`, `20.215.81.124`, `193.178.213.0/24`, `91.220.177.0/24`, `20.215.183.48/28`, `134.112.88.8/29`.

## Wyniki testu na sandboxie (4.11.2026)

- Płatność online przez stronę P24 (metoda testowa 102): powiadomienie dotarło przez tunel, podpis i `transaction/verify` się zgadzały, zamówienie przeszło w `PAID`, a e-maile wyszły (zamówienia 1090 i 1091).
- Przerwana płatność (zamówienie 1093): P24 nie wysłało żadnego powiadomienia, zamówienie czeka w `AWAITING_PAYMENT`, a strona zamówienia po minucie pokazuje „Zapłać ponownie”.
- Zwrot 1 zł z zamówienia 1091 przyjęty, powiadomienie o zwrocie (`status` 0) z poprawnym podpisem.
- P24 odrzuca powtórzony `requestId` albo `refundsUuid` odpowiedzią 400 „Request already exists”, więc ponowione wywołanie nie zwraca pieniędzy drugi raz.
- `GET /refund/by/orderId/{orderId}` zwraca na koncie sandbox 401 (Incorrect authentication), mimo że inne metody działają. Moduł z niego nie korzysta.
- Nieopłaconej transakcji `GET /transaction/by/sessionId` nie znajduje (404), dopóki klient nie zacznie płacić.
- Bez parametru `encoding` P24 zapisało opis „Zamówienie” jako „ZamĂłwienie”. Moduł wysyła `encoding: "UTF-8"`. Potwierdzone przez API po teście właściciela (zamówienie 1331): `transaction/by/sessionId` zwraca `description` „Zamówienie 1331”. Strona płatności P24 opisu nie pokazuje.

## Źródła (sprawdzone 3.11.2026)

- [Przelewy24 – Jak założyć środowisko testowe?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/jak-zalozyc-srodowisko-testowe)
- [Przelewy24 – Gdzie znajdę klucz do API dla środowiska produkcyjnego / sandbox?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/gdzie-znajde-klucz-do-api-dla-srodowiska-produkcyjnego-sandbox)
- [Przelewy24 – Gdzie znaleźć dane do podpięcia płatności na stronie sklepu?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/gdzie-znalezc-dane-do-podpiecia-platnosci-na-stronie-sklepu)
- [Przelewy24 – dokumentacja REST API](https://developers.przelewy24.pl/index.php?pl=) (adresy API, BLIK, `testAccess`)
- [node-przelewy24 (biblioteka zewnętrzna, tylko pomocniczo)](https://github.com/ingameltd/node-przelewy24): opis kluczy i potwierdzania transakcji
