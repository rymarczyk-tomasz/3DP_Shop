# Furgonetka – dostęp do API (instrukcja dla właściciela)

Sklep nadaje paczki przez Furgonetkę: InPost Paczkomat, kurier InPost i DPD. Integrację programista robi w Etapie 9, najpierw na **sandboxie**, czyli serwisie demonstracyjnym, w którym, jak pisze sama Furgonetka, „funkcje nie realizują zamówień, a dokumenty są jedynie poglądowe”. Dostęp **produkcyjny** jest potrzebny dopiero przed startem sklepu (Etap 15b).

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

Na produkcji dostęp zatwierdzasz **samodzielnie** w panelu admina sklepu: przycisk „Połącz z Furgonetką” dochodzi w Etapie 12.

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

Client ID i Client Secret trafiają wyłącznie do pliku `.env`, który nigdy nie jest commitowany. Tokeny dostępu trafiają do bazy, zaszyfrowane.

## Dla programisty (Etap 9)

Według dokumentacji OAuth2 Furgonetki:
- tokeny: `https://api.furgonetka.pl/oauth/token`, w sandboxie `https://api.sandbox.furgonetka.pl/oauth/token`; zgoda użytkownika przez `/oauth/authorize`; nagłówek `Authorization: Basic base64(client_id:client_secret)`;
- typy grantów: `authorization_code` (kod ważny 30 s, jednorazowy), `refresh_token` (jednorazowy, zwraca nową parę tokenów), `password` (z obsługą `2fa_required` przez `/oauth/2fa`) oraz `client_credentials` (token na 60 min, bez działania w imieniu użytkownika);
- token dostępu jest JWT i działa 30 dni, odświeżanie do 3 miesięcy, a jedna aplikacja może mieć najwyżej 20 sesji na użytkownika (kolejna unieważnia najstarszą).

Zakres REST API (przesyłki, etykiety, punkty, śledzenie, webhooki i ich podpis) jest w [dokumentacji REST](https://furgonetka.pl/api/rest). Strona renderuje treść w przeglądarce, więc w Etapie 9 sprawdzimy ją na żywo, razem z adresem bazowym REST w sandboxie i mapą punktów ([Furgonetka Mapa](https://furgonetka.pl/api/mapa)). Adres powrotu `/api/integrations/furgonetka/callback` to nasza propozycja, którą trzeba zachować przy implementacji.

## Źródła (sprawdzone 3.11.2026)

- [Furgonetka – Dokumentacja OAuth2](https://furgonetka.pl/api/oauth?lang=en_GB): rejestracja aplikacji, granty, czasy życia tokenów, 2FA
- [Furgonetka – Dokumentacja OAuth2 (demo/sandbox)](https://demo.furgonetka.pl/api/oauth?lang=en_GB): hosty `api.sandbox.furgonetka.pl`
- [Furgonetka – Aplikacje oAuth](https://furgonetka.pl/api/aplikacje-oauth)
- [Furgonetka – Dokumentacja REST API](https://furgonetka.pl/api/rest)
- [sandbox.furgonetka.pl](https://sandbox.furgonetka.pl): serwis demonstracyjny
- [Shoper – Integracja z Furgonetka.pl (pomoc zewnętrzna, kontakt do wsparcia technicznego)](https://www.shoper.pl/learn/?p=18873)
