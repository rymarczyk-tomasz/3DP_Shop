# 3DP Shop – sklep internetowy 3DP (Design & 3d print)

Sklep internetowy dla marki **3DP**. Firma projektuje i drukuje w 3D magnetyczne uchwyty na pistolety i magazynki, organizery na amunicję i akcesoria strzeleckie. Do tej pory sprzedaje na Allegro (sprzedawca `3D_P`). Sklep ma być pełnoprawny: katalog, koszyk, kasa, płatności, wysyłka, faktury, konto klienta i panel administratora.

## Najważniejsze założenia

- **Dwa motywy:** ciemny i jasny. Domyślnie strona idzie za ustawieniem systemu, a w nagłówku jest przełącznik słońce/księżyc. Wybór zapisuje się w przeglądarce.
- **Kolor marki:** niebieski z logo. Pozostałe kolory to neutralne grafity i szarości (patrz `docs/DESIGN.md`).
- **Bez dopasowania „pod model broni”.** Uchwyty pasują do wielu modeli, więc kompatybilność jest zwykłym polem tekstowym „Pasuje do” w opisie produktu.
- **Firma wystawia faktury VAT.** W kasie jest opcja „Chcę fakturę na firmę” z NIP-em, a faktury tworzą się automatycznie przez Fakturownię (z obsługą KSeF).
- **Polski rynek:** BLIK i Przelewy24, InPost (Paczkomat i kurier), DPD, ceny brutto w PLN, dyrektywa Omnibus i prawo konsumenckie.

## Stos technologiczny

| Warstwa | Wybór |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript (strict) |
| UI | Tailwind CSS v4 + tokeny z `design/tokens.css`, Radix UI / shadcn/ui jako dostępne prymitywy, `next-themes` |
| Formularze i walidacja | React Hook Form + Zod |
| Baza danych | PostgreSQL + Prisma 7 (najnowsza stabilna) |
| Logowanie | Better Auth: e-mail + hasło oraz Google, 2FA dla admina; role `CUSTOMER` / `ADMIN` |
| Płatności | Przelewy24 (BLIK, szybkie przelewy, karty) przez interfejs `PaymentProvider`, przelew tradycyjny obsługuje sklep |
| Wysyłka | Furgonetka (InPost Paczkomat, kurier InPost, DPD) przez interfejs `ShippingProvider` |
| Faktury | Fakturownia API (KSeF po stronie Fakturowni) |
| E-maile | React Email + Nodemailer (SMTP) |
| Integracja | Allegro REST API – import zamówień i wspólne wstrzymanie sprzedaży (etap późniejszy) |
| Testy | Vitest (logika), Playwright (ścieżka zakupu) |
| Wdrożenie | Docker Compose na VPS-ie OVH (VPS-1, 4 GB RAM), reverse proxy z HTTPS |

Szczegóły są w `docs/ARCHITECTURE.md`.

## Struktura repozytorium

```
3DP_Shop/
├─ CLAUDE.md                 ← instrukcje dla Claude Code (czytane automatycznie)
├─ README.md
├─ docs/
│  ├─ PROMPTS.md             ← kolejne prompty do wklejania w VS Code
│  ├─ REQUIREMENTS.md        ← co sklep ma umieć (sklep, klient, admin, prawo)
│  ├─ ARCHITECTURE.md        ← stos, model danych, integracje, wdrożenie
│  ├─ DESIGN.md              ← design system i opis ekranów
│  ├─ SEO.md                 ← frazy, wymagania techniczne SEO, poradnik
│  ├─ SECURITY.md            ← bezpieczeństwo i ochrona danych (RODO)
│  ├─ GOOGLE-LOGIN.md        ← konfiguracja logowania Google dla dewelopera i właściciela
│  ├─ INSTRUKCJA.md          ← prowadzenie sklepu krok po kroku, dla właściciela
│  ├─ DEPLOYMENT.md          ← serwer: instrukcja dla właściciela i opis wdrożenia
│  ├─ LAUNCH.md              ← lista „przed startem” i wszystkie otwarte TODO(owner)
│  ├─ INCIDENT.md            ← co robić przy wycieku, ataku i awarii
│  ├─ SECURITY-REVIEW.md     ← przegląd bezpieczeństwa (OWASP ASVS, poziom 1)
│  ├─ PRZELEWY24.md, FURGONETKA.md, FAKTUROWNIA.md  ← konta i klucze operatorów
│  ├─ LEGAL-TODO.md          ← sprawy prawne i księgowe do zamknięcia przed startem
│  └─ design/screens/        ← PNG-i ekranów wyeksportowane z projektu
├─ design/
│  ├─ tokens.css             ← kolory, fonty i promienie (ciemny + jasny)
│  └─ logo/                  ← logo-3dp-jasne.svg (na ciemne tło), logo-3dp-ciemne.svg (na jasne)
├─ prisma/                   ← schema.prisma, migracje, seed
├─ src/
│  ├─ app/(shop)/…           ← sklep: strona główna, kategorie, produkt, konto klienta
│  ├─ app/(checkout)/…       ← koszyk, kasa, strona zamówienia
│  ├─ app/admin/…            ← panel administratora
│  ├─ app/api/…              ← webhooki (Przelewy24, Furgonetka), zadania cykliczne, endpointy pomocnicze
│  ├─ components/            ← ui/ (prymitywy), shop/, admin/…
│  ├─ content/pl/            ← teksty dla klienta i admina
│  └─ lib/                   ← logika: zamówienia, ceny, logowanie, e-maile, integracje
├─ tests/                    ← Vitest + Playwright
├─ docker-compose.yml        ← baza i Mailpit do pracy lokalnej
├─ Dockerfile, docker-compose.prod.yml, deploy/  ← serwer (docs/DEPLOYMENT.md)
└─ .env.example
```

## Jak zacząć

1. Zainstaluj Node.js 24 LTS (22.16+ jeszcze działa), Git, Docker Desktop (do lokalnego Postgresa) i rozszerzenie Claude Code do VS Code.
2. Otwórz ten folder w VS Code.
3. Wyeksportuj ekrany z projektu (kanwa „Sklep 3DP – propozycje”, strony „Sklep A5”, „Panel klienta” i „Panel admina”) jako PNG do `docs/design/screens/`. Claude Code potrafi czytać obrazy i będzie się na nich wzorował.
4. Wklejaj do Claude Code prompty z `docs/PROMPTS.md` po kolei, jeden etap naraz. Po każdym etapie sprawdź wynik, uruchom aplikację i zrób commit.

## Uruchomienie lokalne

```bash
cp .env.example .env          # uzupełnij zmienne
docker compose up -d db mailpit   # PostgreSQL i Mailpit (e-maile: http://localhost:8025)
npm install
npx prisma migrate dev
npm run db:seed               # przykładowe produkty, konto admina i szkice poradnika
npm run dev                   # http://localhost:3000
```

Dane katalogu są w cache Next.js w `.next/cache` do 5 minut i ten cache przetrwa `npm run build`. Po zmianie danych bezpośrednio w bazie, np. po `npm run db:seed`, usuń `.next/cache` albo odczekaj ten czas, zanim uruchomisz `npm run dev`.

## Serwer

Staging i produkcja działają w kontenerach. Instrukcja krok po kroku i codzienne polecenia są w `docs/DEPLOYMENT.md`. Obrazy sprawdzisz lokalnie na Linuksie (potrzebne `bash`, `curl`, `openssl` i `flock`):

```bash
docker build --target app -t shop:check . && docker build --target tools -t shop-tools:check . && docker build --target backup -t shop-backup:check .
deploy/smoke-test.sh shop check   # cały sklep z wylosowanymi sekretami, kopia i odtworzenie, sprząta po sobie
```

## Testy integracyjne

Testy (Vitest i Playwright) zawsze działają na dostawcach „mock”: konfiguracje nadpisują `PAYMENT_PROVIDER`, `SHIPPING_PROVIDER` oraz klucze P24 i Furgonetki z `.env`, a zapytanie testu do hostów P24 lub Furgonetki kończy się błędem, chyba że świadomie ustawisz `ALLOW_SANDBOX_TESTS=1`. Odpowiedzi sandboxa nagrywają osobne skrypty (`npm run p24:record`, `npm run furgonetka:record`).

Testy z `tests/integration` działają na osobnej bazie, której nazwa musi kończyć się na `_test`, bo zapisują w niej dane. Jednorazowo utwórz bazę i dodaj `TEST_DATABASE_URL` do `.env`:

```bash
docker exec 3dp-shop-db-1 createdb -U shop shop_3dp_test
```

Po każdej nowej migracji zaktualizuj bazę testową i uruchom testy (PowerShell):

```powershell
$env:DATABASE_URL = "postgresql://shop:shop@localhost:5432/shop_3dp_test"; npx prisma migrate deploy; Remove-Item Env:DATABASE_URL
npm run test:integration
```

W CI to samo robi job `db`: migracje, sprawdzenie zgodności ze schematem, seed dwa razy i testy integracyjne.

Dane z `prisma/seed-data.ts` są przykładowe i służą tylko do developmentu. Ponowny seed nie nadpisuje metod dostawy ani ustawień sklepu zapisanych w panelu, tylko uzupełnia brakujące, także te celowo wyczyszczone. W produkcji seed tworzy konto admina (tylko wtedy, gdy żadnego jeszcze nie ma) i raz dodaje sześć szkiców poradnika, a prawdziwy katalog wprowadza właściciel w panelu.

## Konta i logowanie (Etap 8a)

- Logowanie działa na Better Auth (`src/lib/auth`). Potrzebne zmienne: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (adres sklepu, np. `http://localhost:3000`) i `NEXT_PUBLIC_SITE_URL`, które jest jedynym zaufanym originem.
- Rejestracja wymaga potwierdzenia e-maila. Link przychodzi do Mailpit (`http://localhost:8025`) i jest ważny 24 h.
- Przycisk Google pokazuje się tylko przy ustawionych `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET` (projekt `3DP Shop (dev)` według `docs/GOOGLE-LOGIN.md`).
- Konto admina z seeda po pierwszym logowaniu trafia na `/admin/zabezpieczenia`, gdzie musi włączyć 2FA (aplikacja TOTP). Kody zapasowe pokazują się raz.
- Limity prób są w tabeli `RateLimit` (klucze `auth:*`). Jeśli zablokujesz się lokalnie, usuń je: `docker exec 3dp-shop-db-1 psql -U shop -d shop_3dp -c "DELETE FROM \"RateLimit\" WHERE key LIKE 'auth:%'"`.
- Po dodaniu migracji z tego etapu uruchom `npx prisma migrate deploy` także na bazie testowej (`DATABASE_URL=<TEST_DATABASE_URL>`), bo testy integracyjne jej nie migrują.

## Płatności i wysyłki w development

Do czasu kluczy sandbox Przelewy24 i Furgonetki sklep używa dostawców „mock” (`PAYMENT_PROVIDER=mock`, `SHIPPING_PROVIDER=mock` i `MOCK_PAYMENT_SECRET` w `.env`):
- płatność online przekierowuje na `/dev/platnosc/...` z przyciskami „Płatność udana”, „Płatność odrzucona” i „Udana, ale z inną kwotą”, które wysyłają podpisany webhook tą samą ścieżką co prawdziwy operator;
- BLIK przyjmuje tylko kod `777123` i po ok. 2 s sam potwierdza płatność;
- paczkomaty to stała lista fikcyjnych punktów (`MCK01A`…), a etykieta to PDF-atrapa.

E-maile zamówień (potwierdzenie, „Opłacone”, „Anulowane”) trafiają do Mailpit: skrzynka jest pod `http://localhost:8025`. Jeśli Mailpit nie działa, e-mail czeka w tabeli `Notification` na zadanie `retry-post-payment`.

Zadania cykliczne uruchamiasz ręcznie przy działającym `npm run dev`, np. `npm run cron -- expire-unpaid-orders` (także `reconcile-payments`, `revalidate-prices`, `retention`, `retry-post-payment`, `send-alerts`, `refresh-integration-tokens`, `sync-shipments` i `request-reviews`). Skrypt bierze `CRON_SECRET` z `.env`.

Na serwerze produkcyjnym mock jest wyłączony, a aplikacja nie wystartuje z `PAYMENT_PROVIDER=mock` ani `SHIPPING_PROVIDER=mock`.

### Furgonetka (sandbox)

Szczegóły są w `docs/FURGONETKA.md`.

- `npm run furgonetka:connect` wypisuje link do jednorazowego zatwierdzenia dostępu (to samo robi przycisk „Połącz z Furgonetką” w panelu, `/admin/wysylka`). Przed jego otwarciem musi działać `npm run dev`, bo kod z Furgonetki trafia na `/api/integrations/furgonetka/callback` i jest ważny 30 s.
- `SHIPPING_PROVIDER=furgonetka` przełącza kasę i nadawanie na sandbox. Adres nadania, paczkomat nadawczy i format etykiety ustawiasz w panelu (`/admin/wysylka/nadawca`; w seedzie dane fikcyjne).
- `npm run ship -- <numer zamówienia>` nadaje opłacone zamówienie przez skonfigurowanego brokera, tak jak „Nadaj paczkę” w panelu, ale bez logowania (tylko development). `npm run ship -- <numer> --manual <numer przesyłki> [link]` zapisuje przesyłkę nadaną poza brokerem. Na sandboxie nadanie pobiera opłatę z salda testowego.
- `npm run furgonetka:record` odświeża nagrane odpowiedzi sandboxa w `tests/fixtures/furgonetka` (tylko odczyty, bez danych osobowych).
- Webhook statusów: w panelu Furgonetki ustaw adres `https://<domena>/api/webhooks/shipping/furgonetka`, format JSON i token, a token wpisz do `FURGONETKA_WEBHOOK_TOKEN`. Lokalnie Furgonetka nie dotrze do `localhost`, więc statusy pobiera `npm run cron -- sync-shipments`.

### Przelewy24 (sandbox)

Szczegóły są w `docs/PRZELEWY24.md`.

- `PAYMENT_PROVIDER=p24` i klucze `P24_*` w `.env` przełączają płatność online na Przelewy24. Bez `P24_SANDBOX=false` moduł zawsze łączy się z sandboxem.
- BLIK z kodem w kasie (level 0) czeka na potwierdzenie usługi przez P24. Do tego czasu kasa nie pokazuje pola na kod, a klient płaci BLIK-iem na stronie P24 w ramach płatności online.
- **Adres powiadomień (`urlStatus`)** sklep wysyła przy każdej transakcji i zwrocie: `<PAYMENT_NOTIFY_BASE_URL albo NEXT_PUBLIC_SITE_URL>/api/webhooks/payments/p24`. W panelu P24 nie trzeba go ustawiać. Na stagingu i produkcji `NEXT_PUBLIC_SITE_URL` to publiczny adres HTTPS, a `PAYMENT_NOTIFY_BASE_URL` zostaje pusty.
- **Adres IP serwera:** w panelu P24 (Moje dane → Ustawienia → Dane API i konfiguracja, pole „Adres IP”) wpisz publiczny adres IP serwera stagingu albo produkcji i kliknij „Zachowaj”. Bez tego klucz API odpowiada 401. Wartość `%` zdejmuje ograniczenie i nadaje się tylko do sandboxa.
- **Powiadomienia przychodzące:** sklep sprawdza podpis CRC i potwierdza każdą płatność przez `transaction/verify`. Jeśli chcesz dodatkowo filtrować ruch po IP w Caddy, P24 podaje zakresy: `5.252.202.254`, `5.252.202.255`, `20.215.81.124`, `193.178.213.0/24`, `91.220.177.0/24`, `20.215.183.48/28`, `134.112.88.8/29` (sprawdź aktualną listę w dokumentacji P24 przed włączeniem).
- Lokalnie P24 nie dotrze do `localhost`. Do testu z prawdziwym powiadomieniem uruchom tunel (`cloudflared tunnel --url http://localhost:3000`) i na czas testu ustaw `PAYMENT_NOTIFY_BASE_URL` na adres tunelu. Po teście zamknij tunel i wyczyść zmienną.
- P24 nie wysyła powiadomień o nieudanych ani przerwanych płatnościach. Strona zamówienia czeka na potwierdzenie, a po minucie pokazuje „Zapłać ponownie”. Nieopłacone zamówienie anuluje po 30 minutach `expire-unpaid-orders`, ale najpierw pyta P24, czy płatność nie przyszła.
- Zgubione powiadomienie nadrabiają `npm run cron -- reconcile-payments` i sama strona zamówienia, która pyta P24 najwyżej raz na 15 s. Lokalnie płatność przejdzie więc w „Opłacone” także bez tunelu.
- `npm run p24:record [-- <sessionId opłaconej transakcji>]` odświeża nagrane odpowiedzi sandboxa w `tests/fixtures/p24`, bez danych osobowych.

### Faktury: Fakturownia i KSeF

Bez kluczy działa atrapa: faktury mają numery `TEST-FV/…`, a PDF to tylko strona testowa. Zaległe dokumenty ponawia `npm run cron -- retry-post-payment`.

Prawdziwe konto (do prób osobne, darmowe konto, nigdy firmowe):

1. W `.env` ustaw `INVOICE_PROVIDER=fakturownia`, `FAKTUROWNIA_DOMAIN` i `FAKTUROWNIA_API_TOKEN` (Ustawienia → Ustawienia konta → Integracja).
2. Uruchom sklep ponownie i w panelu, „Wysyłka i płatności”, kliknij „Testuj połączenie”.

Wysyłka do KSeF:

1. W Fakturowni: Ustawienia → Integracje i dodatki → KSeF (do prób KSeF DEMO), aktywuj i autoryzuj certyfikatem albo plikiem autoryzacyjnym.
2. W `.env` ustaw `FAKTUROWNIA_KSEF=true` (do prób z KSeF DEMO: `demo`) i uruchom sklep ponownie. Sklep prosi wtedy Fakturownię o wysłanie każdego dokumentu, pokazuje jego stan przy zamówieniu, a klientowi daje PDF dopiero z numerem KSeF.

„Pobierz z GUS” (dane firmy po NIP) pyta w produkcji wykaz podatników VAT, bez klucza. Lokalnie działa atrapa z NIP-em `1234563218`, a prawdziwy wykaz włącza `COMPANY_LOOKUP_PROVIDER=vat-register`.

Pełna instrukcja, tabela stanów i lista rzeczy do sprawdzenia: `docs/FAKTUROWNIA.md`.

## Testy w przeglądarkach

```bash
npx playwright install chromium webkit   # jednorazowo
npm run test:e2e                         # Chromium i WebKit: desktop oraz telefon
npx playwright test --project="iPhone 15"
```

Projekty WebKit działają na silniku Safari, ale nie zastępują prawdziwego iPhone'a, zwłaszcza przy pasku adresu, wycięciu ekranu, klawiaturze i autofillu.

**Testy działają przez HTTPS i wymagają `openssl` w PATH.** Playwright buduje aplikację, uruchamia `next start` na porcie 3101, a przed nim `scripts/e2e-https-proxy.mjs` wystawia ją pod `https://localhost:3100`, tak jak Caddy na produkcji. Powód: koszyk trzyma token w ciasteczku `__Host-cart` z flagą `Secure`, a WebKit zapisuje takie ciasteczko na `http://localhost`, ale nigdy go nie odsyła, więc w projektach Safari koszyk byłby zawsze pusty. Aplikacja nie ma żadnego przełącznika dla testów: e2e sprawdza dokładnie produkcyjne ciasteczko, a test „e2e transport” pilnuje, że adres zaczyna się od `https://` i że ciasteczko z `Secure` wraca do serwera.

**Osobna baza e2e.** Testy e2e nigdy nie używają bazy deweloperskiej. Działają na bazie z `E2E_DATABASE_URL`, a bez tej zmiennej na adresie z `DATABASE_URL` z dopiskiem `_e2e` w nazwie bazy (`shop_3dp` → `shop_3dp_e2e`, na tym samym serwerze). Skrypt i pomocnicze funkcje testów odmawiają działania, jeśli nazwa bazy nie kończy się na `_e2e` albo host nie jest lokalny (`localhost`, `127.0.0.1`, `::1`). Przed buildem Playwright uruchamia `scripts/e2e-database.mts` (w poleceniu serwera, bo Playwright startuje serwer przed `global-setup`, a build prerenderuje katalog z bazy). Skrypt zakłada bazę, jeśli jej nie ma (użytkownik bazy potrzebuje uprawnienia `CREATEDB`, które ma użytkownik z `docker compose`), dokłada brakujące migracje (`prisma migrate deploy`, bez usuwania danych), czyści wszystkie tabele aplikacji (`TRUNCATE … RESTART IDENTITY CASCADE`, bez `_prisma_migrations`) i uruchamia seed, a na koniec usuwa cache danych Next.js (`.next/cache/fetch-cache`), bo seed nadaje produktom nowe ID, a cache przetrwałby build. Każdy przebieg startuje więc od tego samego stanu, lokalnie i w CI. Seed bierze konto admina z `ADMIN_EMAIL` i `ADMIN_PASSWORD` z `.env`, a admin w bazie e2e nie ma 2FA. Do bazy e2e piszą też `global-setup` i `tests/e2e/rate-limits.ts` (czyszczą liczniki `RateLimit`). Ręcznie przygotujesz ją poleceniem `npx tsx scripts/e2e-database.mts`. Skrypt nigdy nie usuwa bazy ani nie używa `prisma migrate reset`: jeśli migracja nie da się nałożyć na bazę e2e, reset to ręczna decyzja właściciela.

Certyfikat self-signed powstaje przy pierwszym uruchomieniu w `.e2e-cert/` (poza repozytorium) i jest ważny 30 dni. Po tym czasie usuń ten folder. `openssl` jest w Git for Windows (`C:\Program Files\Git\mingw64\bin`), na macOS i w Ubuntu w CI.

### Znane problemy w testach e2e

- **Trace nieudanych przebiegów:** Playwright czyści `test-results/` na początku każdego przebiegu. Po nieudanym lokalnym przebiegu reporter `tests/e2e/keep-traces-reporter.ts` kopiuje ten katalog obok repozytorium, do `../<nazwa folderu repo>-e2e-traces/<data-godzina>/` (albo do `E2E_TRACES_DIR`), i zostawia 10 najnowszych kopii. Trace otworzysz przez `npx playwright show-trace <ścieżka>/trace.zip`. W CI artefakty zapisuje workflow.
- **Jeden rodzaj testów naraz:** lokalnie nie uruchamiaj testów unit, integracyjnych i e2e równolegle. E2E działa lokalnie na jednym workerze, a dodatkowe obciążenie kończy się przekroczonymi czasami ładowania stron.

- **Niestabilne testy WebKit** ([issue #13](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/13)): czasem zawodzą testy przyklejonego nagłówka (`layout-polish.spec.ts`) i sortowania (`catalog.spec.ts`) w Desktop Safari, a po ponownym uruchomieniu przechodzą. Nowe przypadki dopisuj w issue.
- **Strona bez CSS przy lokalnym przebiegu** (desktop i mobile Chromium, od 5.11.2026): trace pokazały `net::ERR_TOO_MANY_RETRIES` na arkuszu stylów. Z samym `ignoreHTTPSErrors` Chromium odrzucał certyfikat proxy przy każdym nowym połączeniu i ponawiał zapytanie. Projekty Chromium startują teraz z `--ignore-certificate-errors` (`playwright.config.ts`), więc ponowień nie ma. Gdyby błąd wrócił, dopisz wynik z trace do issue #13.
- **`iPhone 15` na `/dev/ui` pod Windows** ([issue #5](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5)): stare style `body` w emulacji WebKit na Windowsie, dlatego `body-styles.spec.ts` pomija ten przypadek lokalnie. Linux WebKit w CI tego nie odtwarza. Prawdziwy iPhone sprawdza właściciel przed startem (`docs/LAUNCH.md`).
- **Limity z jednego IP:** wszystkie testy e2e łączą się z aplikacją przez jedno proxy, więc `global-setup` i testy, które zakładają konta albo składają zamówienia (`tests/e2e/rate-limits.ts`, w `beforeEach`), czyszczą liczniki `RateLimit` logowania, kasy (30 zamówień na godzinę z jednego IP), zgłoszeń zwrotów i konta. Same limity sprawdzają testy integracyjne.

## Test na prawdziwym iPhonie w sieci lokalnej

1. Podłącz komputer i iPhone'a do tej samej sieci Wi-Fi.
2. Uruchom serwer dostępny w sieci lokalnej:

   ```bash
   npx next dev -H 0.0.0.0
   ```

3. Sprawdź adres IP komputera: `ipconfig` na Windowsie (pole „Adres IPv4”) albo `ipconfig getifaddr en0` na Macu.
4. Na iPhonie otwórz w Safari `http://<adres-IP>:3000`, np. `http://192.168.1.20:3000`.

Jeśli strona się nie otwiera, zezwól Node.js na ruch w sieci prywatnej w Zaporze Windows. Next.js w trybie deweloperskim blokuje żądania z obcych adresów, dlatego `allowedDevOrigins` w `next.config.ts` dopuszcza adresy `192.168.*.*` i `10.*.*.*`. Dla innego zakresu dopisz go tam. To ustawienie nie działa w produkcji.

Na telefonie sprawdź: przełącznik motywu, szufladę menu (tło nie może się przewijać), brak powiększenia przy wejściu w pole formularza oraz układ w poziomie.

### Koszyk i ciasteczka przy teście z iPhone'a

Koszyk gościa trzyma losowy token w ciasteczku `httpOnly` (w bazie jest tylko jego hash). Safari na iPhonie odrzuca ciasteczka `Secure` wysłane przez `http://192.168.x.x`, dlatego nazwa i flagi zależą od trybu:

| Tryb | Ciasteczko | Flagi |
|---|---|---|
| `npm run dev` (`NODE_ENV=development`) | `cart` | `httpOnly`, `SameSite=Lax`, bez `Secure` |
| każdy inny: `next start`, testy, staging, produkcja | `__Host-cart` | `httpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, bez `Domain` |

Wybraliśmy luźniejsze ciasteczko tylko w serwerze deweloperskim, a nie HTTPS w `next dev --experimental-https`. Certyfikat z HTTPS dla dev musiałby zostać zainstalowany i ręcznie zaufany na każdym telefonie (profil w Ustawieniach i „Zaufanie certyfikatom”), a do tego zawiera klucz lokalnego urzędu certyfikacji, który trzeba chronić. Brak `Secure` w development nie obniża bezpieczeństwa produkcji: ścisłe ustawienia włączają się dla każdej wartości `NODE_ENV` innej niż `development`, a test jednostkowy `tests/unit/cart-cookie.test.ts` i test e2e `tests/e2e/cart.spec.ts` sprawdzają, że poza development ciasteczko ma zawsze `__Host-` i `Secure`.

Dlatego koszyk na iPhonie testuj tylko przez `npx next dev -H 0.0.0.0`. Build produkcyjny (`npm run build && npm run start`) otwarty przez `http://192.168.x.x` nie zapamięta koszyka, i to jest zachowanie prawidłowe. Działanie koszyka w produkcyjnym buildzie sprawdzisz na stagingu z HTTPS.

## Do uzupełnienia przez właściciela sklepu

Pełna lista z kolejnością jest w `docs/LAUNCH.md`. Najważniejsze:

- Dane firmy do stopki, regulaminu i faktur (nazwa, NIP, adres, e-mail, telefon).
- Ceny dostaw i próg darmowej dostawy.
- Czas realizacji zamówień.
- Materiał, wymiary i waga każdego produktu (do specyfikacji i wyboru gabarytu paczki).
- Zdjęcia produktów: najlepiej na ciemnym tle oraz packshoty na białym.
- Konta i klucze API: Przelewy24 (sandbox i produkcja, instrukcja w `docs/PRZELEWY24.md`), Furgonetka (sandbox i produkcja, `docs/FURGONETKA.md`), Fakturownia (`docs/FAKTUROWNIA.md`), Allegro, SMTP. Klucze przekazuj wyłącznie jednorazowym linkiem, nigdy komunikatorem ani e-mailem.
- Regulamin, polityka prywatności i polityka zwrotów. Najlepiej, żeby sprawdził je prawnik.
- Sprawy prawne i księgowe z `docs/LEGAL-TODO.md`.
