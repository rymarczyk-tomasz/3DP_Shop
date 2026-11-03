# Przelewy24 – dostęp do API (instrukcja dla właściciela)

Sklep przyjmuje płatności online i BLIK przez Przelewy24 (P24). Przelew tradycyjny obsługujemy sami, bez P24. Integrację programista robi w Etapie 7, najpierw na **sandboxie** (środowisku testowym bez prawdziwych pieniędzy), a dane **produkcyjne** są potrzebne dopiero przed startem sklepu (Etap 15b).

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

Kasa ma pole na 6-cyfrowy kod BLIK, więc klient nie wychodzi ze sklepu (u operatorów nazywa się to zwykle „BLIK level 0”). Napisz do opiekuna albo pomocy technicznej P24 i poproś o włączenie **BLIK z kodem wpisywanym na stronie sklepu przez API** na koncie sandbox, a później produkcyjnym. W odpowiedzi zapisz, czy usługa jest włączona i czy wymaga osobnego aneksu.

TODO(owner): potwierdź u P24, że BLIK level 0 jest dostępny na Twoim koncie.

## Co mi przekazać (przed Etapem 7)

- ID sprzedawcy i ID sklepu (POS) z sandboxa. Nie są tajne, więc mogą iść zwykłym e-mailem.
- Klucz CRC i klucz API z sandboxa, **tylko jednorazowym linkiem** (sekcja niżej).
- Informację, czy BLIK z kodem w sklepie jest włączony.

**Nie przekazuj hasła do panelu P24**, ani sandbox, ani produkcyjnego. Do integracji wystarczą klucze.

Dane produkcyjne przekażesz przed startem (Etap 15b) tą samą metodą. Najlepiej wpisz je wtedy sam do pliku `.env` na serwerze, kiedy pokażę Ci, gdzie to zrobić.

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

Klucze trafiają wyłącznie do pliku `.env` (lokalnie i na serwerze), który nigdy nie jest commitowany.

## Dla programisty (Etap 7)

Do sprawdzenia w aktualnej dokumentacji REST P24 przed implementacją:
- adresy API: sandbox `https://sandbox.przelewy24.pl/api/v1`, produkcja `https://secure.przelewy24.pl/api/v1`;
- uwierzytelnianie Basic Auth (POS ID i klucz API), test połączenia przez `testAccess`;
- rejestracja transakcji z podpisem (`sign`) liczonym z kluczem CRC, powiadomienie na `urlStatus`, weryfikacja podpisu powiadomienia i obowiązkowe potwierdzenie przez `transaction/verify` (bez niego środki nie trafią na konto sklepu);
- BLIK: endpointy `paymentMethod/blik` (np. `chargeByCode`);
- adresy IP serwerów P24 dla powiadomień.

Szczegóły (algorytm podpisu, pola, kody BLIK w sandboxie) potwierdzamy w Etapie 7 w oficjalnej dokumentacji, a nie w bibliotekach zewnętrznych.

## Źródła (sprawdzone 3.11.2026)

- [Przelewy24 – Jak założyć środowisko testowe?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/jak-zalozyc-srodowisko-testowe)
- [Przelewy24 – Gdzie znajdę klucz do API dla środowiska produkcyjnego / sandbox?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/gdzie-znajde-klucz-do-api-dla-srodowiska-produkcyjnego-sandbox)
- [Przelewy24 – Gdzie znaleźć dane do podpięcia płatności na stronie sklepu?](https://www.przelewy24.pl/centrum-pomocy/wsparcie-techniczne-api/gdzie-znalezc-dane-do-podpiecia-platnosci-na-stronie-sklepu)
- [Przelewy24 – dokumentacja REST API](https://developers.przelewy24.pl/index.php?pl=) (adresy API, BLIK, `testAccess`)
- [node-przelewy24 (biblioteka zewnętrzna, tylko pomocniczo)](https://github.com/ingameltd/node-przelewy24): opis kluczy i potwierdzania transakcji
