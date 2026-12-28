# CLAUDE.md – instrukcje dla Claude Code w projekcie 3DP Shop

Budujesz sklep internetowy marki **3DP** (Design & 3d print): magnetyczne uchwyty na pistolety i magazynki, organizery i akcesoria strzeleckie z druku 3D. Odbiorcy to polscy klienci, a sklep działa po polsku.

Przed każdą większą zmianą przeczytaj odpowiedni dokument:
- `docs/REQUIREMENTS.md` – co ma działać,
- `docs/ARCHITECTURE.md` – stos, model danych, integracje, konwencje,
- `docs/DESIGN.md` + `design/tokens.css` + `docs/design/screens/*.png` – jak ma wyglądać,
- `docs/SEO.md` – **SEO jest priorytetem.** Każda publiczna strona musi spełniać zasady z tego pliku (renderowanie na serwerze, metadane, JSON-LD, canonical, wydajność, alty zdjęć),
- `docs/LEGAL-TODO.md` – sprawy prawne i księgowe, które blokują część funkcji.

Jeśli dokumenty i kod się różnią, zapytaj, zamiast zgadywać.

## Sposób pracy

- Pracuj **etapami** z `docs/PROMPTS.md`. Nie wybiegaj poza bieżący etap.
- Zanim zaczniesz pisać kod, przedstaw krótki plan: listę plików i decyzji. Przy dużych zmianach poczekaj na akceptację.
- Po każdym etapie uruchom `npm run lint`, `npm run typecheck` i `npm test`. Etap jest skończony dopiero wtedy, gdy wszystkie przechodzą.
- **Testy w trakcie pracy:** uruchamiaj tylko testy zmienianego obszaru: unit i integracyjne dla zmienionych modułów, e2e dla zmienionych stron w projekcie `desktop` (Chromium). Przed pushem uruchom całe testy unit i integracyjne, a z e2e tylko pliki dodane lub zmienione w tym PR-ze, we wszystkich 4 projektach. CI na PR-ze robi to samo. Pełny zestaw e2e uruchamiamy osobno, ręcznie („Run workflow” w Actions), przed startem sklepu (decyzja właściciela, 28.12.2026).
- **Lokalnie nigdy nie uruchamiaj testów unit, integracyjnych i e2e równolegle**, tylko po kolei. Równoległe przebiegi przeciążają maszynę i dają fałszywe błędy e2e (issue #13).
- Nie powtarzaj pełnego e2e z powodu pojedynczego niestabilnego testu. Powtórz tylko ten test. Trace nieudanego lokalnego przebiegu są w katalogu obok repozytorium (README, „Znane problemy w testach e2e”).
- Po pushu nie czekaj na CI. Wynik sprawdza właściciel.
- Raporty pisz zwięźle.
- Na koniec etapu podsumuj, co zrobiłeś, co zostało i jakie zmienne `.env` są potrzebne.
- W PR-ze etapu, przed merge'em, oznacz ten etap w `docs/PROMPTS.md` jako zrobiony, z numerem PR-a: „(zrobione – PR #…)”.
- Nie dodawaj zależności bez uzasadnienia. Wybieraj dojrzałe i utrzymywane biblioteki.
- Gdy czegoś nie wiesz (np. ceny dostawy, danych firmy), wstaw wyraźny placeholder `TODO(owner): …` i wypisz go w podsumowaniu.

## Język: kod po angielsku, strona po polsku

- **Wszystko w kodzie jest po angielsku:** nazwy zmiennych, funkcji, plików, tabel i kolumn, komentarze, JSDoc, komunikaty w logach i błędach technicznych, testy (`describe`/`it`), README w podfolderach kodu, nazwy branchy, commity i opisy PR.
- **Po polsku jest tylko to, co widzi klient i admin:** teksty interfejsu, e-maile, komunikaty walidacji pokazywane użytkownikowi, treści SEO i stron prawnych. Trzymaj je w plikach z tekstami per moduł (np. `src/content/pl/cart.ts`), nie rozsypane po komponentach.
- Adresy URL widoczne dla klienta są po polsku (`/koszyk`, `/produkt/...`), ale nazwy folderów tras mogą być po polsku tylko tam, gdzie wymusza to URL.
- Dokumenty w `docs/` mogą zostać po polsku.

## Git i GitHub

- **Commity są autorstwa właściciela repozytorium, nie Claude Code.** Nie zmieniaj `git config user.name/user.email`, nie dodawaj trailerów `Co-Authored-By`, „Generated with Claude Code” ani żadnych wzmianek o AI w commitach, opisach PR, komentarzach i kodzie. (Wyłączone też w `.claude/settings.json`.)
- Commity w formacie Conventional Commits po angielsku: `feat(cart): add discount codes`, `fix(checkout): validate NIP checksum`, `chore(deps): …`. Małe, logiczne commity zamiast jednego wielkiego.
- **Do pierwszego pushu na GitHub** pracujemy na `main`.
- **Po pierwszym pushu każda funkcja, etap albo poprawka powstaje na osobnej branchy z `main`:**
  - nazwy: `feature/<krótki-opis>`, `fix/<opis>`, `chore/<opis>`, `docs/<opis>`, np. `feature/stage-05-cart`;
  - przed rozpoczęciem pracy: `git switch main && git pull && git switch -c feature/...`;
  - na koniec push branchy i Pull Request do `main` przez `gh pr create` (tytuł i opis po angielsku: co, dlaczego, jak przetestować);
  - merge dopiero po zielonym CI i akceptacji właściciela, metodą squash; potem usuń branchę lokalnie i zdalnie;
  - **nigdy nie pushuj bezpośrednio na `main`, nie używaj `--force` na `main` i nie przepisuj historii już wypchniętej.**
- Lokalne commity w trakcie etapu rób bez pytania o zgodę, a po każdym zakończonym kroku pokaż krótkie podsumowanie.
- Zanim zrobisz push, PR albo merge, pokaż, co zamierzasz zrobić, i poczekaj na „ok”.
- Nigdy nie commituj `.env`, kluczy, zrzutów bazy ani danych klientów.

## Bezpieczeństwo danych użytkowników – priorytet

Pełne zasady są w `docs/SECURITY.md`. Przestrzegaj ich w każdym etapie, a przy każdej zmianie dotykającej danych osobowych, logowania, płatności lub panelu admina dopisz w podsumowaniu sekcję „Security notes”. Najważniejsze:
- dane osobowe tylko w niezbędnym zakresie (RODO), nigdy w logach, URL-ach, analityce ani komunikatach błędów;
- każda akcja serwerowa sprawdza uwierzytelnienie, rolę **i** to, czy zasób należy do użytkownika (brak IDOR);
- zamówienia gości dostępne tylko przez losowy token, nie przez ID;
- admin z obowiązkowym 2FA, sesje httpOnly/Secure/SameSite, rate limiting logowania i formularzy;
- sekrety tylko w zmiennych środowiskowych, tokeny integracji w bazie szyfrowane;
- zależności sprawdzane (`npm audit`, Dependabot), żadnych podejrzanych lub porzuconych paczek.

## Konwencje kodu

- Nie wpisuj w kod nazwy marki, domeny, danych firmy ani treści branżowych. Trzymaj je w tokenach (`design/tokens.css`), w `src/content/pl` i w ustawieniach sklepu (`StoreSetting`), żeby projekt dało się później użyć jako szablon kolejnych sklepów (`docs/PROMPTS.md`, etap „Szablon sklepu”).
- TypeScript `strict`, bez `any`. Typy domenowe trzymaj w `src/lib/types`.
- **Pieniądze zawsze w groszach (`Int`)**, nigdy we floatach. Formatowanie wyłącznie przez `formatPLN()` z `src/lib/money.ts`.
- Ceny przechowujemy jako brutto, a stawkę VAT na produkcie (domyślnie 23%).
- Server Components domyślnie, `"use client"` tylko tam, gdzie potrzebna jest interakcja.
- **Komponenty wielokrotnego użytku:** zanim napiszesz nowy fragment interfejsu, sprawdź `src/components/ui` i listę w `docs/DESIGN.md` (sekcja 4). Kod powtórzony drugi raz w tym samym znaczeniu wydziel do wspólnego komponentu, hooka albo funkcji. Nie łącz rzeczy, które tylko podobnie wyglądają.
- Mutacje rób przez Server Actions albo Route Handlers. Każde wejście waliduj przez Zod po stronie serwera.
- Stos: Next.js 16 (`proxy.ts` zamiast `middleware.ts`), Better Auth, Prisma przypięta do najnowszej stabilnej wersji 7.x (nie RC, nie tag `latest`).
- Dostęp do bazy tylko przez `src/lib/db.ts` (singleton Prisma). Operacje wieloetapowe, np. złożenie zamówienia z użyciem kodu rabatowego, wykonuj w `prisma.$transaction`.
- Sekrety tylko w `.env`, nigdy w kodzie. Każdą nową zmienną dopisz do `.env.example`.
- Płatności i wysyłki tylko przez interfejsy `PaymentProvider` i `ShippingProvider` (`docs/ARCHITECTURE.md`, sekcja 4), nigdy przez konkretnego operatora. Webhooki muszą weryfikować podpis i być idempotentne.
- Sklep nie ma odbioru osobistego. Przelew tradycyjny obsługuje sam sklep, bez operatora.

## Design – zasady, których nie łamiemy

- Kolory, fonty i promienie bierz **wyłącznie z tokenów** (`design/tokens.css` → zmienne CSS → klasy Tailwinda). Żadnych wpisanych na sztywno hexów w komponentach.
- `subtle` służy tylko do dekoracji. Paski, radio, switch, focus i aktywne obramowania używają `accent-ui`, a granice pól `border-strong`.
- Dwa motywy: `dark` i `light`. Domyślny jest systemowy, a przełącznik (słońce/księżyc) jest w nagłówku sklepu. Używaj `next-themes` z `attribute="class"`. Strona nie może mrugać przy ładowaniu.
- Logo: `design/logo/logo-3dp-jasne.svg` w ciemnym motywie, `logo-3dp-ciemne.svg` w jasnym. Kopie trzymaj w `public/brand/`.
- Nagłówki: Barlow Condensed 700, wersaliki. Tekst: Barlow. Fonty ładuj przez `next/font/google`.
- Zaokrąglone karty (20–28 px), przyciski w kształcie pigułki (`rounded-full`), pola formularzy 12–14 px.
- Dostępność: kontrast WCAG AA w obu motywach, cel dotyku min. 44 px, prawdziwe `<button>` i `<a>`, etykiety pól, widoczny focus i `aria-label` przy ikonach.
- Mobile first. Każdy ekran ma działać od 360 px szerokości.

## Safari / iOS

Klienci często kupują z iPhone'a. Te zasady obowiązują w każdym etapie:

- Pola formularzy mają `font-size` min. 16 px, także w panelach, żeby iOS nie powiększał strony przy focusie.
- Wysokości ekranu podajemy przez `dvh`/`svh` (`min-h-dvh`, `h-dvh`), nigdy przez `100vh` ani `h-screen`.
- `viewport-fit=cover` jest włączone, więc nagłówek, szuflada, dolne paski i przyciski przyklejone do dołu uwzględniają `env(safe-area-inset-*)`.
- Blokada przewijania tła przy otwartej szufladzie lub dialogu ma działać na iOS: używamy Radix Dialog albo równie sprawdzonego rozwiązania.
- Style hover tylko w `@media (hover: hover)` (Tailwind v4 robi to sam w wariancie `hover:`), a focus zawsze widoczny przez `:focus-visible`.
- `theme-color` jest osobno dla jasnego i ciemnego motywu i idzie za przełącznikiem. Do tego apple-touch-icon z logo i `format-detection: telephone=no`.
- Autofill ma poprawnie wyglądać w ciemnym motywie, a prefiksy `-webkit-` dodajemy tam, gdzie są potrzebne (np. `backdrop-filter`).
- Nie używamy funkcji CSS ani JS bez wsparcia w Safari 17+. W razie wątpliwości sprawdzamy caniuse.
- Nowe ekrany testujemy w Playwrighcie także w projektach „Desktop Safari” i „iPhone 15”.

## Domena – ważne reguły

- Statusy zamówienia: `NEW` → `AWAITING_PAYMENT` → `PAID` → `IN_PROGRESS` → `SHIPPED` → `DELIVERED`, oraz `CANCELLED` i `REFUNDED`. Przejścia dozwolone tylko według mapy w `src/lib/orders/status.ts`.
- Zamówienie przechowuje **snapshot** produktów (nazwa, cena, VAT, rabat na pozycji), więc późniejsza zmiana produktu nie zmienia historii.
- **Sklep nie liczy stanów magazynowych i nie rezerwuje towaru.** Produkt ma `availability` (`READY`: wysyłka w 24–48 h, `MADE_TO_ORDER`: wysyłka w `leadTimeDays` dni), `salesPaused` (widoczny, bez zakupu) i `maxQuantityPerOrder` (domyślnie 10). Czas wysyłki pokazujemy przy produkcie, w koszyku (najdłuższy z pozycji) i w e-mailu potwierdzenia.
- Nieopłacone zamówienie jest anulowane po 3 dniach przy przelewie tradycyjnym i po 30 minutach przy płatności online.
- Opłacenie zawsze przechodzi przez `markOrderPaid()`, zarówno z webhooka, jak i z panelu. Spóźniona płatność przywraca anulowane zamówienie do `PAID`, z wpisem w `OrderEvent` i e-mailem do admina.
- **Rabaty:** jeden kod na zamówienie, kod nie obniża produktów w promocji, a próg darmowej dostawy (`StoreSetting`) liczymy po rabacie. Rabat rozbijamy na pozycje. Kwoty rabatu zaokrąglamy do grosza matematycznie (half-up), także przy rozbiciu na pozycje i na fakturach.
- **Omnibus:** przy każdej obniżce pokazuj najniższą cenę z 30 dni przed obniżką. `PriceHistory` to oś czasu ceny efektywnej z zakresami `validFrom`/`validTo` i źródłem; zapisuj ją przez `rebuildPriceTimeline()`.
- Plakietki produktów: Bestseller i Nowość oraz automatyczne Promocja, Na zamówienie i Chwilowo niedostępny.
- Kompatybilność to tylko pole tekstowe `fitsText` („Pasuje do”). Nie budujemy wyszukiwarki po modelach broni.
- Teksty o przechowywaniu mówią o montażu wewnątrz szafy lub sejfu (`docs/LEGAL-TODO.md`, punkt 9).
- Panel admina jest dostępny tylko dla roli `ADMIN`. Sprawdzaj to w `proxy.ts` **i** w każdej akcji serwerowej.

## Polecenia

```bash
npm run dev         # serwer deweloperski
npm run build       # build produkcyjny
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # Vitest
npm run test:integration  # Vitest na bazie _test (TEST_DATABASE_URL)
npm run test:e2e    # Playwright
npm run db:seed     # dane przykładowe
npx prisma studio   # podgląd bazy
```
