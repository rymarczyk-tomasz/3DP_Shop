# Prompty do Claude Code (VS Code) – budowa 3DP Shop krok po kroku

Jak tego używać:
- Otwórz folder `3DP_Shop` w VS Code i uruchom Claude Code. Plik `CLAUDE.md` wczyta się automatycznie.
- Wklejaj **jeden prompt naraz**. Najpierw przeczytaj plan, który zaproponuje Claude, zaakceptuj go albo popraw, a potem pozwól mu pisać kod.
- Po każdym etapie uruchom `npm run dev`, przeklikaj zmiany i zrób commit (np. poleceniem „zrób commit tego etapu”).
- Przy etapach z integracjami (płatności, wysyłki, faktury) miej pod ręką klucze **sandbox** wybranych operatorów.
- Jeśli coś wyjdzie źle, opisz problem konkretnie: co klikasz, czego się spodziewasz, co widzisz. Najlepiej dołącz zrzut ekranu.

**Kolejność:** 0 → 1 → 2 → 3 → 4 → 5 → 6 (6a, 6b) → 9 (Furgonetka, sandbox) → 7 (Przelewy24, sandbox) → 8 (8a, 8b) → 10 → 11 → 12 → 13 (Fakturownia) → 14 → 14b → 15a → 14c → 14d (14d-1, 14d-2) → 15b. Etap 9 idzie przed 7, bo klucze sandbox Furgonetki dotarły wcześniej niż klucze Przelewy24. Etapy 16 i 17 są na później. Numery zostały bez zmian, żeby nie gubić odwołań, a etapy są w tym pliku ułożone w kolejności wykonywania.

## Wybrani dostawcy

Właściciel wybrał dostawców: płatności **Przelewy24**, wysyłki **Furgonetka**, faktury **Fakturownia**. Kasa i zamówienia nadal znają tylko interfejsy `PaymentProvider` i `ShippingProvider` (`docs/ARCHITECTURE.md`, sekcja 4), więc każdy dostawca to osobny moduł w `src/lib/integrations/`, bez zmian w kasie. Do czasu kluczy sandbox działa mock. Jak uzyskać dostęp do API i bezpiecznie przekazać dane, opisują `docs/PRZELEWY24.md` i `docs/FURGONETKA.md`.

---

## Etap 0 – Zapoznanie i plan (zrobione)

```
Przeczytaj CLAUDE.md, README.md oraz wszystko w docs/ i design/ (łącznie z obrazami w docs/design/screens, jeśli są).
Nie pisz jeszcze kodu. Podsumuj w punktach, jak rozumiesz projekt, i wypisz pytania lub niejasności.
Zaproponuj, czy kolejność etapów z docs/PROMPTS.md wymaga zmian.
```

## Etap 1 – Szkielet projektu (zrobione)

```
Utwórz szkielet aplikacji zgodnie z docs/ARCHITECTURE.md:
- Next.js 16 (App Router, najnowsza stabilna) + TypeScript strict + ESLint + Prettier, src/ dir, alias @/*.
- Tailwind CSS v4 podpięty pod design/tokens.css (blok @theme jest już w tym pliku, sprawdź, że klasy powstają w obu motywach).
- Fonty Barlow i Barlow Condensed przez next/font/google jako zmienne --font-barlow i --font-barlow-condensed.
- Skrypty npm: dev, build, start, lint, typecheck, test (Vitest), test:e2e (Playwright), db:seed.
- docker-compose.yml z Postgresem do developmentu, .env.example, .gitignore.
- Prisma przypięta do najnowszej stabilnej wersji 7.x (nie RC), z @prisma/adapter-pg i prisma.config.ts, bez modeli domenowych; src/lib/db.ts jako singleton.
- Strona główna z tekstem „3DP – działa” do sprawdzenia, czy wszystko się uruchamia.
- GitHub Actions: lint, typecheck, testy, build i npm audit --audit-level=high na npm ci; Dependabot dla npm i Actions.
Na koniec podaj komendy do uruchomienia i sprawdź, że lint, typecheck i test przechodzą.
```

## Etap 2 – Design system, motywy i layouty (zrobione – PR #6)

```
Zbuduj fundament UI według docs/DESIGN.md i design/tokens.css:
1. next-themes (attribute="class", defaultTheme="system", enableSystem), bez mrugania przy ładowaniu.
2. Komponenty w src/components/ui: Button (primary/secondary/danger/ghost, rozmiary, rounded-full), IconButton, Input, Textarea, Select, Checkbox, Switch, RadioCard, Badge (warianty statusów i plakietek produktów), Card, Dialog, Tabs. Dostępne (Radix tam, gdzie ma to sens), focus-visible, min. 44 px.
3. ThemeToggle: okrągły przycisk z ikoną słońca w ciemnym motywie i księżyca w jasnym (lucide-react), aria-label „Włącz jasny motyw” / „Włącz ciemny motyw”.
4. Logo: skopiuj design/logo/*.svg do public/brand/ i zrób komponent <Logo/>, który pokazuje wersję jasną w ciemnym motywie i ciemną w jasnym (bez JS, przez klasy dark:).
5. Layout sklepu (app/(shop)/layout.tsx): pasek informacyjny, nagłówek (logo, kategorie jako pigułki, szukaj, ThemeToggle, „Zaloguj się”, koszyk z licznikiem), stopka w 4 kolumnach. Na mobile menu w szufladzie. Licznik koszyka i stan logowania jako wyspa kliencka, bez czytania ciasteczek w layoucie.
6. Skrócone layouty (checkout) i (auth) według ekranów 03, 04 i 10.
7. Strona /dev/ui (tylko w development) z podglądem wszystkich komponentów w obu motywach.
8. Test Vitest liczący kontrast par tokenów z tabeli w DESIGN.md (tekst min. 4,5:1, UI min. 3:1).
Porównaj wynik z obrazami w docs/design/screens, jeśli są.
```

## Etap 3 – Baza danych i dane przykładowe (zrobione – PR #9)

```
Na podstawie docs/ARCHITECTURE.md (sekcja 3) napisz prisma/schema.prisma ze wszystkimi modelami, wygeneruj tabele Better Auth przez jego CLI, zrób migrację i napisz prisma/seed.ts:
- 4 kategorie: Pistolety (slug uchwyty-na-pistolety), Magazynki (uchwyty-na-magazynki), Organizery (organizery), Akcesoria (akcesoria-strzeleckie), z podpisami kafelków, opisami i FAQ.
- Około 10 produktów, np. „Uchwyt magnetyczny na pistolet + 2 magazynki” 59,99 zł, „Uchwyt na pistolet do szafy” 55 zł, „Uchwyt magnetyczny na 3 magazynki” 30 zł, „Uchwyt na 4 magazynki” 47 zł, „Stojak na 3 pistolety” 115 zł, „Organizer na amunicję” 40 zł, „Uchwyt na słuchawki ochronne” 35 zł, „Uchwyt na latarkę” 26 zł. Ceny w groszach, dostępność (część READY, część MADE_TO_ORDER z leadTimeDays), kilka z featured=true, placeholdery zdjęć. Opisy mówią o montażu wewnątrz szafy lub sejfu. Produkty na magazynki mają googleFeedExcluded=true. Każdy produkt ma startowy zakres PriceHistory.
- Metody dostawy (InPost Paczkomat, Kurier InPost, DPD) z cenami TODO(owner) i stawką VAT.
- Konto admina z .env (ADMIN_EMAIL, ADMIN_PASSWORD).
- Kody rabatowe WITAJ10 (-10%, pierwsze zamówienie) i DOSTAWA0 (darmowa dostawa).
Dodaj src/lib/money.ts (formatPLN, operacje na groszach) z testami Vitest.
```

## Etap 4 – Katalog: strona główna, kategorie, produkt, wyszukiwarka (zrobione – PR #11)

```
Zbuduj strony sklepu według docs/DESIGN.md (sekcja 5) i docs/REQUIREMENTS.md (sekcja 1):
- Strona główna: hero z hasłem „Porządek w szafie na broń. Wszystko na swoim miejscu.”, kafelki kategorii, „Najczęściej wybierane” z filtrem kategorii, karta „Potrzebujesz czegoś innego?”, ocena z Allegro (ze StoreSetting).
- /kategoria/[slug]: opis nad siatką, siatka produktów, sortowanie, paginacja, tekst i FAQ pod siatką.
- /produkt/[slug]: galeria, cena z obsługą promocji i informacji Omnibus (src/lib/pricing: oś czasu ceny, getEffectivePrice, lowestPrice30d, z testami), czas wysyłki (getDispatchDays z testami), „Chwilowo niedostępny” przy salesPaused, limit ilości z komunikatem „Większa ilość? Napisz do nas”, „Pasuje do”, specyfikacja z mocowaniem, opis, FAQ, „Pasuje do zestawu”, metadane SEO i JSON-LD Product z availability według ARCHITECTURE (sekcja 4). Bez oceny z Allegro na karcie produktu (docs/LEGAL-TODO.md, punkt 11).
- /szukaj?q=: wyszukiwanie po nazwie i opisie, noindex, follow.
- ProductCard zgodny z designem, plakietki ręczne i automatyczne (Promocja, Na zamówienie, Chwilowo niedostępny), bez „+” przy wstrzymanej sprzedaży. Obrazy przez next/image.
- sitemap.xml i robots.txt, obsługa tabeli Redirect (trwałe przekierowanie) na stronach produktu i kategorii.
- Szablony stron prawnych z TODO(owner), bo kasa będzie do nich linkować.
- Wszystko według docs/SEO.md i ARCHITECTURE (sekcja 8): ISR bez bazy przy buildzie, generateMetadata na każdej stronie, canonical, breadcrumbs z BreadcrumbList, jeden h1, obowiązkowe alty zdjęć.
Przycisk „Dodaj do koszyka” na razie tylko wywołuje pustą akcję. Koszyk będzie w następnym etapie.
```

## Etap 5 – Koszyk (zrobione – PR #14)

```
Zaimplementuj koszyk według REQUIREMENTS (sekcja 1, „Koszyk”) i ARCHITECTURE (sekcja 4, „Rabaty i koszyk”):
- Koszyk w bazie, identyfikowany cookie (httpOnly) dla gości. Funkcja scalania koszyków z testami; podłączymy ją do logowania w Etapie 8.
- Server Actions: add, updateQuantity, remove, applyDiscountCode, removeDiscountCode. Wszystko walidowane przez Zod, przeliczane na serwerze, z rate limitingiem kodów. Każda akcja pilnuje salesPaused i maxQuantityPerOrder.
- src/lib/pricing: liczenie sum, jeden kod na zamówienie, kod pomija pozycje w promocji, promocje automatyczne, próg darmowej dostawy (StoreSetting) liczony po rabacie, rozbicie rabatu na pozycje metodą największej reszty, zaokrąglanie half-up do grosza. Do tego testy jednostkowe na przypadki brzegowe (kod wygasły, limit użyć, minimalna wartość, darmowa dostawa, koszyk w całości w promocji, zaokrąglenia).
- Strona /koszyk zgodna z designem (kroki 1-2-3, pasek darmowej dostawy, pozycje z czasem wysyłki, podsumowanie z najdłuższym czasem wysyłki, blokada kasy przy produkcie ze wstrzymaną sprzedażą) oraz licznik w nagłówku.
- Na karcie produktu: wybór ilości, „Dodaj do koszyka”, potwierdzenie i „Przejdź do koszyka”.
```

## Etap 6 – Kasa i składanie zamówień (bez prawdziwych płatności) (zrobione – PR #15, #16)

Etap jest podzielony na dwa PR-y:
- **6a – logika i backend (zrobione – PR #15):** interfejsy dostawców z mockiem, migracja, createOrder, mapa statusów, markOrderPaid(), token dostępu gościa, webhooki, strona symulacji płatności i zadania cykliczne.
- **6b – UI i komunikacja (zrobione – PR #16):** formularz /kasa, strona /zamowienie/[token], e-maile (React Email + Mailpit), szkice stron prawnych, do których linkuje kasa, zadanie retry-post-payment i test e2e.

```
Zbuduj /kasa i proces zamówienia według REQUIREMENTS („Kasa”) i ARCHITECTURE (sekcje 4 i 9):
- Interfejsy PaymentProvider i ShippingProvider według ARCHITECTURE (sekcja 4, „Dostawcy płatności i wysyłki”): rejestr wybierający moduł z .env, implementacje „mock” do developmentu i testów (mock wyłączony w produkcji), wspólny test kontraktu, który później przejdzie też każdy prawdziwy moduł. Kasa, createOrder, webhooki i zwroty korzystają tylko z interfejsów, nigdy z konkretnego operatora. Zmiany w schemacie z tej sekcji jako migracja.
- Formularz (React Hook Form + Zod): dane kontaktowe, dostawa (RadioCard z metod ShippingMethod; punkt odbioru wybierany przez ShippingProvider, w mocku prosta lista punktów; kurier z adresem), płatność (BLIK, płatność online, przelew tradycyjny; pobranie wyłączone), przełącznik „Chcę fakturę VAT na firmę” (NIP z walidacją sumy kontrolnej, nazwa, adres), zgody zapisywane w Consent.
- createOrder w transakcji: ponowne przeliczenie, sprawdzenie salesPaused i maxQuantityPerOrder, snapshot pozycji z rozbiciem rabatu i czasem wysyłki, użycie kodu, OrderEvent, numer zamówienia, losowy token dostępu (w bazie hash i wygaśnięcie).
- Mapa przejść statusów w src/lib/orders/status.ts z testami.
- markOrderPaid() jako wspólna ścieżka, z testami: idempotencja, zła kwota, spóźniona płatność na zamówieniu CANCELLED (powrót do PAID, wpis w OrderEvent, przywrócenie użycia kodu, e-mail do admina).
- Strona /zamowienie/[token] (potwierdzenie; dla przelewu dane do przelewu), noindex, no-referrer.
- E-mail z potwierdzeniem i czasem wysyłki (React Email + Nodemailer; w dev zapis do konsoli albo Mailpit w docker-compose).
- Płatność przez mock PaymentProvider: strona symulacji w development z przyciskami „sukces” i „błąd”, która wysyła podpisany webhook do /api/webhooks/payments/[provider], więc przechodzi tę samą ścieżkę co prawdziwy operator (weryfikacja, WebhookEvent, markOrderPaid()).
- Przesyłka przez mock ShippingProvider: utworzenie przesyłki, etykieta PDF-atrapa i symulowane statusy śledzenia (panel podepniemy w Etapie 10).
- /api/cron/[job] z CRON_SECRET oraz zadania expire-unpaid-orders (przelew 3 dni, online 30 minut), revalidate-prices (ARCHITECTURE, sekcja 9) i retention.
- Test e2e Playwright: produkt → koszyk → kasa → potwierdzenie.
```

## Etap 9 – Furgonetka (paczkomaty, kurierzy) (zrobione – PR #17, #18)

Etap jest podzielony na dwa PR-y:
- **9a – połączenie, moduł i nadawanie (zrobione – PR #17):** OAuth2 i odświeżanie tokenów, `ShippingProvider` Furgonetki, webhook i `sync-shipments`, `shipOrder()` z e-mailem „Wysłane”, ręczny numer przesyłki, ustawienia nadania, testy na nagraniach z sandboxa.
- **9b – mapa w kasie (zrobione – PR #18):** mapa punktów Furgonetki włączana przez `NEXT_PUBLIC_FURGONETKA_MAP_KEY` (bez klucza zostaje wyszukiwarka) i test e2e.

```
Właściciel wybrał Furgonetkę (docs/FURGONETKA.md). Dodaj moduł src/lib/integrations/furgonetka implementujący ShippingProvider z docs/ARCHITECTURE.md (sekcja 4, „Dostawcy płatności i wysyłki”), bez zmian w kasie ani w panelu:
- Autoryzacja OAuth2 według aktualnej dokumentacji Furgonetki: jednorazowe połączenie konta właściciela skryptem npm (Etap 9 jest przed panelem admina; przycisk „Połącz z Furgonetką” i stan połączenia dochodzą w Etapie 12), tokeny zaszyfrowane w IntegrationToken (ENCRYPTION_KEY), odświeżanie przed wygaśnięciem i alert do admina, gdy odświeżenie się nie uda.
- listMethods i quote dla metod z ShippingMethod (paczkomat, kurier InPost, DPD).
- Punkty odbioru: wyszukiwanie i sprawdzenie punktu na serwerze oraz mapa operatora w kasie (np. Geowidget InPost albo mapa brokera), z zapisem kodu i adresu punktu.
- createShipment (paczkomat lub kurier, gabaryt z produktów), getLabel (PDF), getTracking (numer i link do śledzenia).
- Webhook statusów przesyłki: weryfikacja zgodnie z aktualną dokumentacją, idempotencja przez WebhookEvent, aktualizacja Shipment, a przy „dostarczono” status zamówienia DELIVERED.
- Moduł przechodzi wspólny test kontraktu ShippingProvider.
- E-mail „Wysłane” z linkiem do śledzenia.
- Metody, których broker nie obsługuje: ręczne wpisanie numeru przesyłki w panelu.
```

## Etap 7 – Przelewy24 i BLIK (sandbox) (zrobione – PR #19)

```
Właściciel wybrał Przelewy24 (docs/PRZELEWY24.md). Dodaj moduł src/lib/integrations/p24 implementujący PaymentProvider z docs/ARCHITECTURE.md (sekcja 4, „Dostawcy płatności i wysyłki”), bez zmian w kasie ani w createOrder:
- registerPayment: rejestracja transakcji i przekierowanie oraz BLIK level 0 (kod w kasie, ekran oczekiwania), zgodnie z aktualną dokumentacją operatora. Kodu BLIK nie zapisuj ani nie loguj.
- verifyWebhook: weryfikacja podpisu i potwierdzenie transakcji po stronie operatora (jeśli API tego wymaga). Reszta ścieżki, czyli WebhookEvent, markOrderPaid() i e-mail „Opłacone”, już istnieje. Test: webhook po anulowaniu zamówienia przywraca je do PAID z wpisem w OrderEvent i e-mailem do admina.
- refund: zwroty pełne i częściowe, kwoty z pozycji zamówienia.
- Moduł przechodzi wspólny test kontraktu PaymentProvider (na nagranych odpowiedziach sandboxa).
- Strona powrotu ze statusem (oczekuje / opłacone / błąd z możliwością ponowienia płatności), jeśli nie powstała w Etapie 6.
- Zmienne P24_* z .env.example (P24_SANDBOX=true do czasu startu). Opisz w README, jak skonfigurować URL powiadomień (urlStatus) i adres IP serwera w panelu P24 na stagingu.
```

## Etap 8 – Logowanie i panel klienta (8a zrobione – PR #23, 8b-1 zrobione – PR #26, 8b-2 zrobione – PR #33)

Etap jest podzielony na dwa PR-y:
- **8a – logowanie i bezpieczeństwo (zrobione – PR #23):** Better Auth, rejestracja z potwierdzeniem e-maila, reset hasła, Google tylko dla klientów, obowiązkowe 2FA admina z kodami zapasowymi, limity prób, e-mail o nowym urządzeniu, `proxy.ts`, strony `/logowanie`, `/rejestracja`, `/reset-hasla`, `/nowe-haslo`, scalanie koszyka i przypinanie zamówień gościa.
- **8b-1 – panel klienta, część 1 (zrobione – PR #26):** layout `/konto`, zamówienia z paskiem postępu i „Zamów ponownie”, adresy i paczkomaty, dane i firmy (NIP), autouzupełnianie w kasie z „Zapisz … w moim koncie”, osobny klucz `IDENTITY_HMAC_KEY`, `Consent.emailHmac`, e2e na osobnej bazie `*_e2e`.
- **8b-2 – panel klienta, część 2 (zrobione – PR #33):** zwroty i reklamacje (także gość na `/zamowienie/[token]`), `Notification.dedupeKey`, ustawienia (hasło, zgody, sesje, eksport, zmiana e-maila, odłączenie Google) i usunięcie konta z anonimizacją.
- **8b – panel klienta `/konto` (pełny zakres):** zamówienia, adresy i paczkomaty, dane i NIP-y, zwroty, ustawienia (zmiana hasła z HIBP, zgody, wylogowanie wszędzie, eksport, usunięcie konta) oraz autouzupełnianie w kasie.
  - Do zaprojektowania w 8b: zmiana e-maila i usunięcie konta. W 8a endpointy Better Auth `/change-email`, `/delete-user` i `/delete-user/callback` są wyłączone przez `disabledPaths` w `src/lib/auth/index.ts`; włącz je dopiero z własnym przepływem (potwierdzenie, anonimizacja zamówień) i limitem w `src/lib/auth/rate-limits.ts`.
  - Zmiana hasła już w 8a zawsze wylogowuje inne sesje i sprawdza hasło w HIBP; 8b dodaje tylko formularz.
  - TODO(owner): ręczny test „Kontynuuj z Google” po założeniu projektu `3DP Shop (dev)` i wpisaniu `GOOGLE_CLIENT_ID` oraz `GOOGLE_CLIENT_SECRET` do `.env` (`docs/GOOGLE-LOGIN.md`). Testy automatyczne używają atrapy Google.

```
Dodaj Better Auth z adapterem Prisma według docs/SECURITY.md (sekcje 2 i 3):
- Logowanie e-mail + hasło, Google OAuth, rejestracja, weryfikacja e-maila, reset hasła, rate limiting. Hasła w argon2id z parametrami OWASP (w Etapie 8a zamiast domyślnego scrypt Better Auth, z przehaszowaniem starych hashy przy logowaniu). Do tego minimum 10 znaków i lista wycieków.
- Rola jako pole dodatkowe z input: false. Obowiązkowe 2FA (TOTP) i sesja 8 h dla ADMIN, e-mail o logowaniu z nowego urządzenia.
- Google tylko dla CUSTOMER, według docs/GOOGLE-LOGIN.md i ARCHITECTURE („Logowanie Google”): blokada ADMIN, usuwanie kont społecznościowych przy nadaniu roli ADMIN (także w seedzie), automatyczne łączenie tylko po zweryfikowanym e-mailu po obu stronach, komunikat o potwierdzeniu adresu przy account_not_linked. Bez „Zaloguj się przez Apple”.
- Test integracyjny z atrapą odpowiedzi Google, bez prawdziwego konta: admin nie może zalogować się przez Google, ani gdy e-mail Google jest zgodny z kontem admina, ani gdy konto Google połączono przed nadaniem roli. W obu przypadkach nie powstaje sesja, a w pierwszym także wiersz Account. Dodatkowo: niezweryfikowany lokalny e-mail nie łączy się z Google, a zweryfikowany się łączy.
- Strony (auth)/logowanie i rejestracja zgodnie z designem (zakładki Logowanie / Rejestracja, karta „Co daje konto?”), bez linku „wejdź jako administrator” z prototypu.
- Panel /konto: Zamówienia (rozwijane karty z paskiem postępu, produktami, dostawą, numerem przesyłki, przyciskami), Adresy i paczkomaty, Dane i faktury (zapisane NIP-y), Zwroty i reklamacje (formularz odstąpienia 14 dni, ReturnRequest), Ustawienia (hasło, zgody, wylogowanie ze wszystkich urządzeń, eksport danych, usunięcie konta).
- Scalanie koszyków po zalogowaniu i przypięcie zamówienia gościa do konta.
- W kasie autouzupełnianie danych zalogowanego klienta i opcja „Zapisz adres”.
- proxy.ts chroniące /konto i /admin (role ADMIN) jako pierwsza warstwa, a w każdej akcji pełna autoryzacja bez IDOR.
```

## Etap 10 – Panel admina: layout, pulpit i zamówienia (zrobione – PR #35, #37, #44, #46)

Etap jest podzielony na PR-y:
- **10a – layout, pulpit i fundament akcji admina (zrobione – PR #35):** layout z bocznym menu i szufladą, pulpit (KPI, „Przelewy do potwierdzenia”, wykres 14 dni, „Do wydrukowania”, ostatnie zamówienia), `runAdminAction()`, `recordAudit()`, retencja `AuditLog` 12 miesięcy, nagłówek `X-Robots-Tag`.
- **10b – zamówienia bez zwrotów**, w dwóch PR-ach (decyzja właściciela z 26.12.2026):
  - **10b-1 – przeglądanie (zrobione – PR #37):** lista z zakładkami statusów i wyszukiwarką (fraza poza URL-em), szczegóły, historia, notatka, eksport CSV (bez telefonu i adresu). Linki z pulpitu do zamówień i włączenie pozycji „Zamówienia” w menu. Zwykła tabela zamiast TanStack Table.
  - **10b-2 – akcje (zrobione – PR #44):** zmiana statusu, „Potwierdź przelew”, „Nadaj paczkę”, etykieta, ręczny numer przesyłki, „Napisz do klienta”, ponawianie nieudanych e-maili. Audyt w transakcji zmiany.
- **10c – zwroty pieniędzy i zgłoszenia zwrotów (zrobione – PR #46):** `createRefund()` i `settleRefund()`, powiadomienie o zwrocie w webhooku, dialog zwrotu, decyzje o zgłoszeniach, kafelek zgłoszeń na pulpicie.

Ustalenia właściciela z 13.11.2026:
- Licznik przy „Zamówienia” to zamówienia `PAID`.
- E-maile przy zmianie statusu: „Anulowane”, „Wysłane”, „Zwrócone” oraz „W realizacji” tylko dla zamówień z produktem `MADE_TO_ORDER`. „Dostarczone” bez e-maila.
- 10b: „Napisz do klienta” wysyła kopię na `ADMIN_NOTIFY_EMAIL` (w bazie tylko fakt wysłania). Przełączanie statusów mocka przesyłek jest sprawdzane na serwerze (`NODE_ENV` i `SHIPPING_PROVIDER=mock`), w produkcji 404. Eksport CSV tylko przez POST albo z tokenem CSRF.
- 10c: zwrot przy przelewie tradycyjnym zapisuje się jako wykonany po dialogu potwierdzenia z datą przelewu i opcjonalnym numerem albo tytułem przelewu, z wpisem w `AuditLog`. Zwrot `PENDING`, dla którego wywołanie operatora nie doszło do skutku, ponawia też `retry-post-payment` (ten sam `refundId`, „Request already exists” to sukces).
- 10c: przy odstąpieniu panel pokazuje termin zwrotu pieniędzy: 14 dni od otrzymania oświadczenia, z możliwością wstrzymania do otrzymania towaru albo dowodu odesłania. Kafelek zgłoszeń sortuje po tym terminie i wyróżnia zbliżające się. Punkt do `docs/LEGAL-TODO.md` dla prawnika.
- Pełny adres IP w `AuditLog`, retencja 12 miesięcy.
- Zmiana e-maila admina z 2FA przechodzi do Etapu 12.

```
Zbuduj /admin według docs/DESIGN.md (sekcja 7):
- Layout z sidebarem (logo, pełne menu z ekranów 20–22, licznik nowych zamówień, „Podgląd sklepu”), obsługa obu motywów, szuflada na mobile. Nagłówek X-Robots-Tag: noindex.
- Pulpit: KPI z „Do wydrukowania” (suma sztuk w opłaconych, niewysłanych zamówieniach), wykres sprzedaży z 14 dni (prosty SVG albo lekka biblioteka), lista „Do wydrukowania” per produkt, ostatnie zamówienia.
- Zamówienia: zakładki wszystkich statusów z licznikami, wyszukiwarka, tabela (TanStack Table), panel szczegółów, zmiana statusu (z e-mailem do klienta), „Potwierdź przelew” (markOrderPaid), „Nadaj paczkę” i „Pobierz etykietę” (przez ShippingProvider, w development mock), „Napisz do klienta”, „Zwrot pieniędzy” (pełny i częściowy, przez PaymentProvider.refund, w development mock), notatka wewnętrzna, historia OrderEvent, eksport CSV.
- Zwroty (ustalenia z Etapu 7, sandbox P24): kwotę liczy calculateRefund() z pozycji zamówienia. Wiersz Refund (status PENDING) zapisz w transakcji przed wywołaniem PaymentProvider.refund(). Ponowienie zwrotu używa tego samego refundId (Refund.id). Odpowiedź P24 „Request already exists” oznacza przyjęty zwrot, nie błąd (moduł zwraca wtedy pending). Suma zwrotów nie może przekroczyć kwoty wpłaty: sprawdzane na serwerze, w tej samej transakcji, z blokadą wiersza płatności. Wynik końcowy przychodzi powiadomieniem o zwrocie (verifyWebhook zwraca kind: "refund"), które trasa webhooka ma wtedy obsłużyć.
- Każda akcja admina sprawdza rolę po stronie serwera i zapisuje się w AuditLog, a akcje na zamówieniu także w OrderEvent.
```

## Etap 11 – Panel admina: produkty i kategorie (zrobione – PR #49, #50, #51, #52)

Etap jest podzielony na trzy PR-y:
- **11a – nawigacja sklepu z bazy (zrobione – PR #49):** `showInNav` i `showOnHome` w `Category`, menu, stopka, `/szukaj`, kafelki i pigułki z bazy, strona `/sklep` ze wspólnym kodem listy, „Sklep ▾” w nagłówku i w szufladzie.
- **11b – produkty w panelu (zrobione – PR #50 i #51)**, w dwóch PR-ach:
  - **11b-1 (zrobione – PR #50):** magazyn i obróbka zdjęć (`src/lib/storage.ts`), lista produktów z szybkimi zmianami.
  - **11b-2 (zrobione – PR #51):** formularz produktu, promocja z datami, przekierowania.
- **11c – kategorie w panelu (zrobione – PR #52):** CRUD z kolejnością, `showInNav` i `showOnHome`, zdjęciem, FAQ i SEO, zmiana sluga z `Redirect`. Po zapisie rewalidacja tagu `catalog`.

```
Zbuduj zarządzanie katalogiem:
- Lista produktów: filtry, przełącznik widoczności, przełączanie dostępności (Gotowy / Na zamówienie) i wstrzymania sprzedaży jednym kliknięciem, miękkie usuwanie z „Cofnij”.
- Formularz dodawania i edycji według DESIGN (dwie kolumny): nazwa, slug (generowany, zmiana tworzy Redirect), opis (edytor rich text, np. Tiptap, sanityzacja na serwerze), upload zdjęć z sortowaniem przeciąganiem i zdjęciem głównym (src/lib/storage.ts: lokalny dysk w dev, S3-kompatybilny w produkcji; magic bytes, limit, sharp, bez EXIF, alt wymagany), specyfikacja („Pasuje do”, materiał, kolor, mocowanie, wymiary), FAQ, publikacja, plakietka ze stałej listy, cena i VAT, promocja z datami (rebuildPriceTimeline i podgląd najniższej ceny z 30 dni), dostępność z czasem wysyłki (leadTimeDays wymagane przy MADE_TO_ORDER), wstrzymanie sprzedaży, limit ilości na zamówienie, SKU, waga, gabaryt, wykluczenie z feedu Google, SEO.
- CRUD kategorii z kolejnością, zdjęciem, opisami, FAQ i SEO. Zmiana sluga tworzy Redirect.
- Kategoria ma pola showInNav, showOnHome i sortOrder, edytowalne w panelu. Menu główne (desktop i szuflada mobile), linki kategorii w stopce i na stronie /szukaj, kafelki kategorii na stronie głównej i pigułki filtrów przy „Najczęściej wybierane” budują się z bazy (showInNav / showOnHome, kolejność po sortOrder), bez list wpisanych w kod.
- W menu stały link „Wszystkie produkty” do /sklep: wszystkie aktywne produkty z filtrami i sortowaniem jak w kategorii, SEO jak kategoria (metadane, canonical, BreadcrumbList i ItemList JSON-LD, wpis w sitemap).
- Gdy kategorii w menu jest więcej, niż mieści się w nagłówku (desktop i mobile), zamiast przewijania lub łamania wiersza pokazuj „Sklep ▾” z listą wszystkich kategorii: prawdziwy <button> z aria-expanded i aria-controls, obsługa klawiatury (Enter/Spacja otwiera, Escape zamyka i wraca fokusem na przycisk, Tab wychodzi z listy), zamknięcie po kliknięciu poza listą. Przełączenie wynika z liczby i długości pozycji przy danej szerokości, bez pomiarów w JS powodujących mruganie; zachowanie sprawdza Playwright także w projektach „Desktop Safari” i „iPhone 15”.
- Revalidacja stron sklepu po zapisie. Elementy Allegro ukryte do Etapu 16.
```

**Stan przed Etapem 11 (sprawdzone przy planowaniu 8b, zrealizowane w 11a):**
- Wpisane na sztywno: lista `categories` w `src/content/pl/layout.ts`, z której korzystają linki w nagłówku (`Header.tsx`), szuflada (`MobileMenu.tsx`), stopka (`Footer.tsx`, kolumna „Sklep”) i lista kategorii na pustej stronie `/szukaj`. Do tego slug w przycisku hero (`primaryHref` w `src/content/pl/home.ts`).
- Z bazy już teraz: kafelki kategorii (`CategoryTiles`, `getCategories()` posortowane po `sortOrder`) i pigułki filtrów przy „Najczęściej wybierane” (kategorie, które mają produkty polecane).
- Do zmiany: migracja z `showInNav` i `showOnHome` (domyślnie `true`, seed ustawia obecne cztery kategorie), lista w `layout.ts` zastąpiona danymi z cache katalogu (`getCategories()` z tagiem rewalidowanym po zapisie kategorii, layout dalej bez ciasteczek, więc ISR zostaje), filtr `showOnHome` dla kafelków i pigułek, link hero do `/sklep` albo do kategorii wybranej w ustawieniach, nowa trasa `/sklep` z rozszerzeniem `src/lib/catalog` o listę bez kategorii, przełącznik „Sklep ▾” w nagłówku i w szufladzie.

## Etap 12 – Promocje, kody, wysyłka, płatności, raporty i ustawienia (zrobione – PR #53–#57, #58)

Etap jest podzielony na pięć PR-ów:
- **12a – promocje i kody rabatowe (zrobione – PR #53):** lista i formularz kodów, promocja zaplanowana na osi czasu cen, rabat na zestaw w `calculateCart()`, rabaty w koszyku, kasie, zamówieniu, e-mailach i panelu.
- **12b-1 – wysyłka, płatności i integracje (zrobione – PR #54):** metody dostawy i płatności, próg darmowej dostawy, czas wysyłki, pasek nad nagłówkiem, dane nadawcy, stan integracji z „Testuj połączenie”.
- **12b-2 – ustawienia sklepu (zrobione – PR #55):** dane firmy i kontakt, konto do przelewów, treści prawne z wersjami, zmiana e-maila admina z 2FA.
- **12c – klienci i zapytania**, w dwóch PR-ach:
  - **12c-1 – klienci (zrobione – PR #56):** lista kont i gości, szczegóły, eksport i usunięcie danych (RODO).
  - **12c-2 – zapytania „na wymiar” (zrobione – PR #57):** formularz ze zdjęciami, niepubliczne załączniki, panel ze statusami i odpowiedzią e-mailem.
- **12d – raporty (zrobione – PR #58):** sprzedaż, najlepiej sprzedające się produkty, użycie kodów, eksport CSV.

```
Dokończ panel admina:
- Promocje i kody: lista z użyciami, formularz kodu (procent, kwota, darmowa dostawa; min. koszyk, limity, pierwsze zamówienie, daty, zakres), promocje automatyczne (rabat na zestaw BUNDLE, który dochodzi do calculateCart(), oraz promocja zaplanowana z przeliczeniem osi czasu cen).
- Wysyłka i płatności: metody dostawy (cena, VAT, opis, włączanie), próg darmowej dostawy (StoreSetting freeShippingThresholdGross), czas realizacji, metody płatności, integracje ze stanem i przyciskiem „Testuj połączenie” (klucze zostają w .env).
- Pasek informacyjny nad nagłówkiem: kwota darmowej dostawy z `freeShippingThresholdGross` (formatPLN) i czas wysyłki z ustawień wysyłki, czytane przez cache katalogu (layout bez ciasteczek, ISR zostaje) i rewalidowane po zapisie. Do tego czasu `src/content/pl/layout.ts` ma `freeShipping` i `dispatch` równe null, a pasek pokazuje tylko „Projekt i druk 3D w Polsce” (od 8b-1, bez placeholderów w sklepie). Brak wartości w ustawieniach dalej ukrywa dany fragment.
- Ustawienia sklepu: dane firmy, konto do przelewów, pasek informacyjny, ocena z Allegro, e-maile powiadomień, treści regulaminu i polityk z wersjami dla Consent.
- Zmiana e-maila admina z 2FA (przeniesione z Etapu 10): dziś tylko ręcznie, bo link potwierdzający nowy adres loguje w Better Auth bez drugiego składnika (`docs/SECURITY.md`, sekcja 2). Przepływ wymaga hasła i kodu 2FA przed zmianą i nie może utworzyć sesji bez 2FA.
- Klienci: lista, szczegóły, eksport i usunięcie danych (RODO, anonimizacja zamówień księgowych).
- Zapytania „na wymiar”: formularz w sklepie (z uploadem zdjęć, załączniki niepubliczne), lista w panelu ze statusami i odpowiedzią e-mailem.
- Raporty: sprzedaż w okresie, najlepiej sprzedające się produkty, użycie kodów rabatowych, eksport CSV.
```

## Etap 13 – Faktury: Fakturownia + KSeF (zrobione – PR #59, #60)

```
Właściciel wybrał Fakturownię. Sprawdź docs/LEGAL-TODO.md (punkt 10). Zintegruj ją w src/lib/integrations/fakturownia:
- Automatyczne wystawienie faktury VAT po opłaceniu zamówienia z wantsInvoice=true (dane firmy klienta) oraz opcjonalnie paragonu lub faktury imiennej dla pozostałych (do ustalenia z właścicielem: TODO(owner)). Pozycje z rozbiciem rabatu, dostawa z własną stawką VAT. Idempotencja i ponawianie przez retry-post-payment.
- Faktura korygująca przy zwrocie częściowym i pełnym.
- Zapis Invoice (numer, PDF), wysyłka PDF e-mailem, pobieranie w panelu klienta i admina.
- Przycisk „Wystaw fakturę” w panelu admina dla zamówień ręcznych.
- Pobieranie danych firmy po NIP: endpoint /api/gus (API GUS/REGON albo wykaz podatników VAT), przycisk „Pobierz z GUS” w kasie.
- Opisz w README, jak w Fakturowni włączyć wysyłkę do KSeF.
```

Podział na PR-y:

- **13a – faktury i korekty (zrobione – PR #59):** Fakturownia, KSeF, PDF w e-mailu, na koncie i w panelu, „Wystaw fakturę”, stan integracji. Paragon lub faktura imienna dla pozostałych zamówień: TODO(owner).
- **13b – dane firmy po NIP (zrobione – PR #60):** `/api/gus` na wykazie podatników VAT i przycisk „Pobierz z GUS” w kasie, na koncie i w panelu.

## Etap 14 – Treści prawne, SEO, dostępność i wydajność (zrobione – PR #61, #62)

```
Przygotuj sklep do publikacji:
- Strony: regulamin, polityka prywatności, cookies, zwroty i reklamacje (z wzorem formularza odstąpienia), dostawa i płatności, kontakt. Treści jako szablony z TODO(owner), edytowalne w ustawieniach.
- Baner zgód cookies (Consent Mode v2) z zapisem w Consent i opcjonalnie analityka (Plausible albo GA4) dopiero po zgodzie.
- Audyt dostępności (axe w Playwright) i poprawki do WCAG 2.1 AA w obu motywach.
- Lighthouse dla strony głównej, kategorii i produktu na mobile: LCP < 2,5 s.
- Strony 404 i 500 w stylu sklepu, meta OG i favicon z logo.
- Nagłówki bezpieczeństwa (CSP według ARCHITECTURE, sekcja 8: nonce na stronach dynamicznych, statyczna polityka na ISR; HSTS) i test, że nic się nie psuje. Rate limiting formularzy.
```

Podział na PR-y (nie mylić z osobnym etapem 14b poniżej):

- **Treści prawne i zgoda (zrobione – PR #61):** polityka cookies, formularz odstąpienia do druku, baner zgody z Consent Mode v2, GA4 albo Plausible po zgodzie.
- **Zabezpieczenia i jakość (zrobione – PR #62):** CSP i pozostałe nagłówki, strony 404 i 500, ikona i obraz do udostępniania, audyt axe, wydajność.

## Etap 14b – SEO: audyt i poradnik (zrobione – PR #63)

```
Przeczytaj docs/SEO.md i zrób dwie rzeczy:
1. Audyt SEO wszystkich publicznych stron względem sekcji 2–4 (metadane, canonical, JSON-LD, breadcrumbs, sitemap, robots, nagłówki, alty, trwałe przekierowania po zmianie sluga, noindex dla kombinacji filtrów). Wypisz braki i je popraw. Dodaj test e2e, który sprawdza obecność title, description, canonical i poprawnego JSON-LD na stronie głównej, kategorii i produkcie.
2. Zbuduj poradnik według sekcji 5: CRUD modelu Article w panelu admina (edytor rich text, okładka, SEO, powiązane produkty), strony /poradnik i /poradnik/[slug] (spis treści, Article JSON-LD, „Produkty z artykułu”, podobne artykuły), RSS i wpisy w sitemap. Dodaj 6 artykułów z listy jako szkice z konspektem i TODO(owner) do uzupełnienia treści.
```

**Wstrzymane:** feed Google Merchant Center `/feed/google.xml` budujemy dopiero po sprawdzeniu konta (`docs/LEGAL-TODO.md`, punkt 13). Wtedy: produkty aktywne bez `googleFeedExcluded`, cena, dostępność, zdjęcia, GTIN pusty, brand 3DP.

## Etap 15a – Staging i wdrożenie techniczne (zrobione – PR #64; serwer uruchamia właściciel według docs/DEPLOYMENT.md)

**Punkt kontrolny przed startem sklepu:** rozstrzygnij [issue #5](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5) testem na prawdziwym iPhonie. Właściciel nie ma iPhone'a, więc test robi osoba z iPhone'em na adresie stagingu (HTTPS). W Safari w ciemnym motywie otwiera strony z formularzami (np. `/koszyk`, `/kasa`, `/logowanie`) i sprawdza, czy etykiety pól, np. „Kod rabatowy”, „E-mail” i „Zapamiętaj mnie”, są jasne i czytelne. Czytelne: zamknij issue jako artefakt emulacji. Czarne lub niewidoczne: napraw błąd przed startem. Do tego czasu opieramy się na testach WebKit w CI. Ta sama osoba otwiera stronę produktu ze zdjęciami, powiększa zdjęcie i sprawdza gesty, których testy nie odtworzą: przesuwanie palcem, powiększanie dwoma palcami i zamknięcie po powiększeniu.

Uwaga: issue #5 jest na GitHubie zamknięte (2.11.2026), ale komentarze dodane po zamknięciu mówią, że prawdziwy iOS Safari nadal nie jest sprawdzony. Punkt kontrolny obowiązuje; po teście na iPhonie zostaw w issue komentarz z wynikiem (albo otwórz je ponownie, jeśli problem wystąpi).

```
Przygotuj staging według docs/ARCHITECTURE.md (sekcja 7) i docs/SECURITY.md (sekcja 8):
- Dockerfile (Next.js output: "standalone", multi-stage, użytkownik bez roota), docker-compose.prod.yml (app, własny Postgres bez portu na zewnątrz, cron, Caddy z HTTPS), wolumen uploads.
- GitHub Actions: po zielonym CI build obrazu i push do GHCR. Deploy przez SSH (docker compose pull && up -d) i prisma migrate deploy.
- Środowisko staging z sandboxami i danymi fikcyjnymi, chronione przed indeksowaniem.
- Mapa punktów Furgonetki: klucz klienta mapy założony na firmowym koncie właściciela z domeną stagingu (docs/FURGONETKA.md, krok 2) w NEXT_PUBLIC_FURGONETKA_MAP_KEY, domena skryptu mapy w CSP i sprawdzenie wyboru punktu na mapie w kasie.
- Sprawdź zużycie pamięci aplikacji i next/image na VPS-ie OVH (VPS-1, 4 GB RAM).
- Obraz Dockera musi zawierać natywną binarkę `@node-rs/argon2` dla swojej biblioteki C (`linux-x64-gnu` na obrazie Debian/bookworm, `linux-x64-musl` na Alpine). `npm ci` w obrazie wybiera ją sama. Sprawdź po buildzie standalone, że logowanie działa w kontenerze. Każdy hash zajmuje 19 MiB, a naraz liczą się najwyżej 4.
- TODO: aktualizacja na Node 24 LTS (Node 22 kończy wsparcie w kwietniu 2027): `.nvmrc` i `engines` w package.json, `node-version-file` w GitHub Actions, obraz bazowy w Dockerfile, ponowne sprawdzenie binarki `@node-rs/argon2` w obrazie.
- TODO: po przejściu na Node 24 sprawdzić stabilność `crypto.argon2` i rozważyć zastąpienie `@node-rs/argon2` (te same parametry i format PHC, więc bez migracji hashy).
- TODO: zmienna APP_ENV=staging|production sprawdzana w src/lib/env-check.ts. Produkcja odmawia startu z P24_SANDBOX=true (albo bez P24_SANDBOX=false), a staging odmawia startu z P24_SANDBOX=false. Dziś NODE_ENV=production obejmuje oba środowiska, więc rozróżnienie sandbox/produkcja nie jest wymuszane (Etap 7).
- TODO: rate limiting za Caddy liczy po prawdziwym IP klienta, a X-Forwarded-For jest zaufany tylko wtedy, gdy ustawia go nasze proxy. Dziś `clientIpFrom()` (src/lib/request-ip.ts) bierze ostatni wpis X-Forwarded-For, a bez niego X-Real-IP. To jest poprawne tylko przy jednym proxy przed aplikacją, które dopisuje adres klienta, i przy porcie aplikacji niedostępnym z zewnątrz. Do zrobienia: w Caddy nadpisać nagłówek adresem klienta (`header_up X-Forwarded-For {remote_host}`, a `X-Real-IP` usunąć albo też nadpisać), bez `trusted_proxies` dla adresów spoza naszej sieci; port aplikacji tylko w sieci Dockera; jeśli przed Caddy stanie CDN albo drugie proxy, zmienić liczbę ufanych wpisów i test. Test na stagingu: zamówienia albo kody rabatowe z dwóch różnych IP mają osobne liczniki w `RateLimit`, a żądanie z podrobionym `X-Forwarded-For` (i `X-Real-IP`) od klienta liczy się pod jego prawdziwym IP, więc nie omija limitu i nie wyczerpuje cudzego.
Podaj mi dokładnie, co mam zrobić ręcznie na serwerze.
```

## Etap 14c – Kupujący i konto klienta (zrobione – PR #72 i #73)

```
Uzupełnij to, czego brakuje kupującemu, na podstawie docs/REQUIREMENTS.md, docs/SECURITY.md i docs/LEGAL-TODO.md.
Część 1 – zamówienie po zakupie:
- Kasa działa, gdy operator wysyłki albo płatności nie odpowiada lub nie jest połączony: sprzedaje to, co da się uczciwie sprzedać, a resztę pokazuje jako niedostępną.
- E-mail z potwierdzeniem zamówienia zawiera zaakceptowaną wersję regulaminu, pouczenie o odstąpieniu z dnia zakupu i wzór formularza.
- „Odstąp od umowy” w stopce, na /zwroty, w koncie, na stronie zamówienia i w e-mailach: oświadczenie, osobne potwierdzenie, od razu e-mail z treścią, datą i godziną. Działa bez konta.
- Gość dostaje link do zamówienia ponownie po podaniu numeru i e-maila. Odpowiedź jest zawsze taka sama.
- Strona zamówienia gościa pokazuje postęp i numer przesyłki jak konto.
- Klient sam anuluje nieopłacone zamówienie, tą samą ścieżką co panel.
Część 2 – sklep i konto:
- GPSR na stronie produktu: producent, ostrzeżenia i informacje o bezpieczeństwie; ukryte, dopóki nie ma danych, z uwagą w panelu.
- Powiększanie zdjęć produktu (dialog, klawiatura, przesuwanie na telefonie).
- Newsletter: działający link wypisania dla gości i klientów, potwierdzenie adresu gościa (double opt-in).
- Nieaktualne teksty w koncie, np. o zmianie adresu e-mail.
- Przejście zakupu jako nowy klient na telefonie 360 px i na komputerze oraz poprawa tego, co niejasne.
```

- **Część 1 – zamówienie po zakupie (zrobione – PR #72).**
- **Część 2 – sklep i konto (zrobione – PR #73).**

## Etap 14d – Prowadzenie sklepu (zrobione – PR #74, #75)

```
Uzupełnij panel o to, czego właściciel potrzebuje, żeby prowadzić sklep sam, na podstawie docs/REQUIREMENTS.md, docs/SECURITY.md i docs/LEGAL-TODO.md.
Część 1 – zamówienia i awarie:
- E-mail do właściciela o nowym zamówieniu (opłaconym online albo złożonym z przelewem), wyłączany w ustawieniach: tylko numer, kwota i link do panelu, dokładnie raz na zamówienie.
- Poprawienie zamówienia przed wysyłką: odbiorca, telefon, e-mail, adres albo paczkomat i dane do faktury. Po zmianie e-maila stary link przestaje działać.
- Paczka, która wraca do nadawcy albo stoi w miejscu: jeden e-mail do właściciela, znacznik na liście i na pulpicie.
- Kartka do paczki do wydruku, bez cen.
- Błędy i powiadomienia: nieudane e-maile, zadania cykliczne, które stanęły, awarie P24, Furgonetki i Fakturowni oraz nieudane logowania do panelu. Najwyżej jeden e-mail dziennie na rodzaj, stan na pulpicie i adres dla zewnętrznego monitora.
- Nagłówek strony zamówienia zgodny ze stanem płatności.
Część 2 – treści i start:
- Strona główna w panelu: zdjęcie z tekstem alternatywnym, nagłówek, tekst i przyciski.
- Newsletter w panelu: lista i eksport CSV aktualnych subskrybentów z datą zgody, także gości.
- Kopia produktu jako szkic (nowy adres i SKU) oraz podgląd szkicu dla admina.
- „Zanim otworzysz sklep” na pulpicie: dane firmy, konto do przelewów, opublikowane dokumenty, ceny dostaw, nadawca, adres powiadomień, integracje, GPSR i niewypełnione miejsca. Znika, gdy wszystko jest gotowe.
- Instrukcja dla właściciela w docs/, po polsku, dla osoby nietechnicznej.
Zewnętrzny monitor dostępności i kopie zapasowe należą do Etapu 15b.
```

- **Część 1 – zamówienia i awarie (zrobione – PR #74).**
- **Część 2 – treści i start (zrobione – PR #75).**

## Etap 15b – Produkcja i start (zrobione – PR #76; sam start robi właściciel według docs/LAUNCH.md)

```
Przygotuj start produkcyjny według docs/ARCHITECTURE.md (sekcja 7) i docs/SECURITY.md:
- docker-compose dla produkcji na bazie stagingu, klucze produkcyjne, webhooki, domena.
- Szyfrowany pg_dump z rotacją i kopią poza serwerem, instrukcja przywracania i test odtworzenia.
- docs/INCIDENT.md z procedurą incydentu.
- Zewnętrzny monitor adresów `/api/health` i `/api/health/background` (docs/DEPLOYMENT.md, „Monitoring”).
- Przegląd bezpieczeństwa według OWASP ASVS poziom 1 oraz test logowania, kasy, webhooków, panelu admina i uploadu.
- Klucz `IDENTITY_HMAC_KEY` (docs/ARCHITECTURE.md, sekcja 6, „Klucze”): wygenerowany raz dla produkcji, inny niż `ENCRYPTION_KEY`, stały przez cały okres przechowywania zamówień i zgód, **nie rotowany** razem z innymi sekretami; kopia w zaszyfrowanym backupie sekretów poza serwerem, z testem odtworzenia (ten sam HMAC testowego e-maila przed i po odtworzeniu).
- Checklista „przed startem” w docs/LAUNCH.md: klucze produkcyjne, webhooki, domena, DNS, e-maile (SPF, DKIM), zamknięte punkty docs/LEGAL-TODO.md, test pełnego zamówienia z prawdziwą płatnością na 1 zł i zwrotem.
Podaj mi dokładnie, co mam zrobić ręcznie na serwerze.
```

---

## Później

- **Stare hashe scrypt:** usunąć `verifyLegacyScrypt` z `src/lib/auth/password-hash.ts`, gdy w bazie produkcyjnej nie ma już takiego hasha. Najpierw sprawdź: `SELECT count(*) FROM account WHERE "providerId" = 'credential' AND password NOT LIKE '$argon2id$%';` musi zwrócić 0. Konta z hashem scrypt zaloguj albo poproś o reset hasła.

## BLIK z kodem w kasie (później, po potwierdzeniu przez P24)

Odłożone w Etapie 7. Do tego czasu moduł P24 obsługuje tylko płatność online z przekierowaniem (BLIK jest na stronie P24), a kasa nie pokazuje pola na kod. TODO(owner): potwierdź u P24 usługę „BLIK level 0” (`docs/PRZELEWY24.md`, krok 4).

```
Włącz BLIK z kodem w kasie (level 0) w module src/lib/integrations/p24, według docs/PRZELEWY24.md („Dla programisty”):
- transaction/register z obiektem additional.PSU (IP i User-Agent klienta; nowe opcjonalne pole w RegisterPaymentInput, przekazywane z placeOrder i retryPayment, nigdzie nie zapisywane), potem paymentMethod/blik/chargeByCode. Kodu BLIK nie zapisuj ani nie loguj.
- supportedMethods zawiera BLIK dopiero przy włączonej fladze (np. P24_BLIK_LEVEL0=true).
- Odrzucony BLIK: dodatkowe powiadomienie BLIK (urlCardPaymentNotification) z własnym podpisem, mapowane na markPaymentFailed(), żeby klient od razu widział „Zapłać ponownie”.
- Testy na sandboxie: kody 777XXX (sukces) i dowolne inne 6 cyfr (błąd).
- Najpierw usuń znaną lukę opisaną pod tym blokiem.
```

**Znana luka, do usunięcia przed włączeniem BLIK z kodem:** gdy operator zarejestruje płatność z kodem, a zapis tej płatności w bazie sklepu się nie uda, sklep nie zna jej identyfikatora. Klient mógł już zapłacić, a `reconcile-payments` o taką płatność nie zapyta, więc wpłata nie zostanie rozliczona sama. Przy płatności z przekierowaniem to nie grozi, bo klient bez zapisanego adresu nie trafia na stronę płatności. Zapis musi powstać przed obciążeniem klienta albo dać się odtworzyć z danych operatora. Dopisz test tego przypadku.

## Etap 16 (później) – Integracja z Allegro

```
Dodaj integrację z Allegro REST API (src/lib/integrations/allegro):
- OAuth (device flow) w ustawieniach admina, tokeny szyfrowane w IntegrationToken.
- Bez synchronizacji stanów, bo sklep ich nie liczy.
- Import zamówień z Allegro do panelu (oznaczone źródłem „Allegro”, wliczane do „Do wydrukowania”), zadanie cykliczne allegro-orders i obsługa limitów API.
- Opcjonalnie wspólne wstrzymanie sprzedaży: mapowanie produktów do ofert (allegroOfferId), a salesPaused przy allegroPauseSync wstrzymuje też ofertę.
```

## Etap 17 (po starcie) – Opinie klientów (zrobione – PR #80)

```
Zbuduj opinie w sklepie według docs/SEO.md (sekcja 4):
- E-mail z prośbą o opinię po dostarczeniu zamówienia (dopiero gdy jest podstawa prawna z Consent albo regulaminu).
- Formularz opinii powiązany z zamówieniem, moderacja w panelu admina, publikacja na karcie produktu z informacją, że opinie pochodzą od kupujących.
- AggregateRating w JSON-LD tylko z prawdziwych, zatwierdzonych opinii.
```

## Etap „Szablon sklepu” (po starcie produkcji)

```
Wydziel z projektu szablon do kolejnych sklepów. Wszystko, co jest specyficzne dla 3DP, ma być konfiguracją, a nie kodem:
- marka: nazwa, logo, favicony, kolory i fonty (design/tokens.css), theme-color,
- treści: src/content/pl (teksty interfejsu, e-maile, SEO, strony prawne) oraz dane przykładowe w seedzie,
- dane firmy, domena, adresy e-mail i ustawienia sklepu (StoreSetting),
- funkcje branżowe 3DP (np. „Pasuje do”, przekaz o montażu w szafie lub sejfie, „Na zamówienie” i zapytania „na wymiar”) jako moduły, które nowy sklep włącza albo wyłącza.
Najpierw przejrzyj kod pod kątem nazwy marki, domeny, danych firmy i treści branżowych wpisanych na sztywno, wypisz je i zaproponuj, gdzie trafią. Potem przygotuj instrukcję uruchomienia nowego sklepu z szablonu.
```

---

### Prompty pomocnicze (na każdym etapie)

- „Zrób review zmian z tego etapu pod kątem bezpieczeństwa, błędów i zgodności z CLAUDE.md. Wypisz problemy i je napraw.”
- „Porównaj ten ekran z docs/design/screens/<plik>.png i dopasuj odstępy, kolory i typografię. Sprawdź oba motywy.”
- „Napisz brakujące testy dla <moduł> i uruchom je.”
- „Zaktualizuj README i .env.example o zmiany z tego etapu, potem zaproponuj commit.”
