# Przegląd bezpieczeństwa przed startem (OWASP ASVS, poziom 1)

Data: 30.12.2026, wersja z Etapu 15b. Przegląd kodu, testów i kontenerów w repozytorium, według kategorii [ASVS](https://owasp.org/www-project-application-security-verification-standard/) 4.0.3, poziom 1. To przegląd własny, a nie niezależny audyt ani test penetracyjny. Czego nie dało się sprawdzić bez prawdziwego serwera i kont, jest na końcu.

**OK** – spełnione. **Poprawione** – znalezione i naprawione w Etapie 15b. **Przyjęte** – świadome odstępstwo z uzasadnieniem.

## Co znaleziono i poprawiono

| # | Problem | Poprawka |
|---|---|---|
| 1 | Kto zna e-mail admina, mógł złymi hasłami wyczerpać limit konta (5 na 15 min) i bez końca nie wpuszczać właściciela do panelu | Przeglądarka, z której to konto już się logowało (losowe ciasteczko, w bazie HMAC), ma osobny licznik 5 prób. `src/lib/auth/rate-limits.ts`, `tests/integration/auth-sign-in-effects.test.ts` |
| 2 | Dodawanie do koszyka bez limitu: skrypt mógł tworzyć wiersze w bazie bez końca | 300 zmian na 15 min i 100 nowych koszyków gości na godzinę z jednego IP. `src/lib/cart/actions.ts`, `tests/integration/cart.test.ts` |
| 3 | Wyszukiwarka bez limitu, a każde zapytanie czyta cały katalog | 120 na minutę z jednego IP, z komunikatem po polsku. `src/lib/catalog/search-limit.ts`, `tests/integration/search-limit.test.ts` |
| 4 | Każdy adres, także webhooki, przyjmował 30 MB treści, którą aplikacja wczytuje do pamięci | 30 MB tylko dla dwóch tras z plikami, wszędzie indziej 2 MB. `deploy/caddy/Caddyfile`, `deploy/smoke-test.sh` |
| 5 | Brak kopii zapasowych i procedury incydentu | `docs/DEPLOYMENT.md`, `docs/INCIDENT.md`, `src/lib/alerts/backup.ts` |

Limity z punktów 2 i 3 są wielokrotnie wyższe niż ruch człowieka, bo klienci jednej sieci komórkowej mogą mieć wspólny adres IP.

## V1 Architektura

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Jedna, wspólna ścieżka kontroli dostępu | OK | Panel: `runAdminAction()` i `runAdminRoute()` w `src/lib/admin`. Zamówienia: `src/lib/orders/authorize-order.ts`. Konto: `src/lib/account/guard.ts`. Sprawdzono każdą z 24 tras API i każdy plik `"use server"`: żadna akcja panelu nie omija wspólnej ścieżki |
| Najmniejsze uprawnienia usług | OK | Osobni użytkownicy bazy (`deploy/db/init`), kontenery bez roota, tylko do odczytu, `cap_drop: ALL` (`docker-compose.prod.yml`); test w `deploy/smoke-test.sh` |

## V2 Logowanie

| Wymaganie | Wynik | Dowód |
|---|---|---|
| 2.1 Długość haseł, wklejanie, brak reguł składu, lista wycieków | OK | Min. 10 znaków, HIBP po 5 znakach skrótu (`src/lib/auth/password-check.ts`), `autocomplete` w polach; `tests/unit/auth-rules.test.ts`. ASVS prosi o 12 znaków: **Przyjęte** 10 dla klientów, bo działa lista wycieków; konto admina z `seed.sh` ma min. 12 i 2FA |
| 2.2 Ochrona przed zgadywaniem | Poprawione (1) | 5 na konto i 30 na IP w 15 min, 5 błędnych kodów 2FA blokuje drugi składnik na 15 min, alert po 5 błędach do konta admina |
| 2.2.3 Powiadomienie o zmianach | OK | E-mail o nowym urządzeniu, zmianie e-maila i konta do przelewów |
| 2.3, 2.7, 2.8 Drugi składnik | OK | TOTP obowiązkowy dla admina, kod jednorazowy przy potwierdzeniach, kody zapasowe jako HMAC, „zaufane urządzenie” wyłączone (`src/lib/auth/index.ts`); `tests/integration/auth-admin.test.ts` |
| 2.4 Przechowywanie haseł | OK | argon2id, 19 MiB, t=2 (`src/lib/auth/password-hash.ts`) |
| 2.5 Odzyskiwanie konta | OK | Token 30 min, jednorazowy, w bazie skrót, odpowiedź zawsze taka sama; nie omija 2FA; kończy sesje |
| 2.10 Brak haseł w kodzie | OK | Tylko zmienne środowiskowe; przykłady z `.env.example` są odrzucane przy starcie (`src/lib/deployment-check.ts`) |
| Google nie omija 2FA admina | OK | `tests/integration/auth-google.test.ts` |

## V3 Sesje

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Token losowy, nowy po zalogowaniu, nigdy w adresie | OK | Better Auth, sesje w bazie |
| Wylogowanie działa od razu i wszędzie | OK | Bez cache sesji w ciasteczku; zmiana hasła kończy inne sesje; `tests/integration/auth-accounts.test.ts` |
| Czas życia | OK | Panel 8 h (`src/lib/auth/session-rules.ts`) |
| Ciasteczka `Secure`, `HttpOnly`, `SameSite`, `__Host-` | OK | Koszyk, urządzenie, zgoda i podgląd mają `__Host-`. Sesja ma `__Secure-` od Better Auth; `tests/unit/cart-cookie.test.ts`, `tests/e2e/cart.spec.ts` |

## V4 Kontrola dostępu

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Sprawdzenie na serwerze, domyślnie odmowa | OK | `proxy.ts` i drugi raz w każdej akcji i trasie; `tests/integration/admin.test.ts` |
| Cudze zamówienia, faktury, adresy (IDOR) | OK | Filtr po `userId` z sesji, nigdy po ID z formularza; `tests/integration/account.test.ts`, `orders.test.ts`, `invoices.test.ts`, `returns.test.ts` |
| Zamówienie gościa | OK | Token 256 bitów, w bazie skrót, 90 dni, porównanie w stałym czasie (`src/lib/orders/order-access.ts`); `tests/unit/order-access-token.test.ts` |
| CSRF | OK | Server Actions sprawdzają origin, trasy POST `isSameOrigin()`, a ciasteczka mają `SameSite=Lax` |
| Panel tylko z drugim składnikiem | OK | `adminAccess()`; `tests/unit/auth-rules.test.ts` |

## V5 Dane wejściowe i wyjściowe

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Walidacja po stronie serwera, tylko oczekiwane pola | OK | Zod w `src/lib/validation` i przy każdej akcji; ceny liczy serwer z bazy (`src/lib/checkout`) |
| SQL z parametrami | OK | Prisma; `$queryRaw` tylko jako szablon z parametrami, `Unsafe` nie występuje |
| XSS | OK | React; `dangerouslySetInnerHTML` tylko w stałym skrypcie motywu i w JSON-LD z zamianą `<` (`src/lib/seo/json-ld.ts`); opisy z listy dozwolonych elementów (`tests/unit/rich-text.test.ts`) |
| Przekierowania tylko w obrębie sklepu | OK | `isSafeNextPath()`; `tests/unit/auth-rules.test.ts` |
| Formuły w CSV | OK | `csvText()` w `src/lib/csv.ts`; testy eksportu zamówień i newslettera |
| SSRF | OK | Serwer łączy się tylko z adresami operatorów ze stałych i ustawień, nie z adresem od klienta |

## V6–V8 Kryptografia, błędy, dane

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Szyfrowanie z uwierzytelnieniem, klucze rozdzielone | OK | AES-256-GCM i HKDF na każdy cel (`src/lib/crypto.ts`); `tests/unit/crypto.test.ts` |
| Losowość kryptograficzna | OK | `randomBytes()`, `openssl rand` w `deploy/setup.sh` |
| Logi bez danych osobowych i sekretów | OK | Caddy bez logu dostępu; `deploy/smoke-test.sh` szuka w logach sekretów z plików ustawień, hasła admina i klucza kopii |
| Błędy bez szczegółów | OK | `src/app/error.tsx`; publiczne logi GitHub Actions mają same kroki |
| Strony z danymi nie trafiają do cache | OK | `no-store` w panelu i w plikach; strony konta i zamówienia są dynamiczne |
| Kopie zaszyfrowane, serwer nie czyta starych | Poprawione (5) | Klucz publiczny age; odtworzenie w `deploy/smoke-test.sh` |
| Usuwanie i eksport danych | OK | `src/lib/account`; po odtworzeniu z kopii `restore.sh deleted` |

## V9 Komunikacja

| Wymaganie | Wynik | Dowód |
|---|---|---|
| TLS wszędzie, tylko nowe wersje | OK | Caddy: TLS 1.2 i 1.3, przekierowanie z HTTP |
| HSTS | OK | Rok, **bez `includeSubDomains`** (`src/lib/security/headers.ts`). Przeglądarka, która dostanie ten dodatek, przez rok nie otworzy przez HTTP **żadnej** subdomeny właściciela, także poczty, starej strony czy panelu hostingu, a wycofać się tego nie da. Sklepowi daje mało, bo jego ciasteczka mają `__Host-` albo dotyczą jednego hosta. Dodaj go dopiero, gdy każda subdomena ma HTTPS na stałe |
| Połączenia z operatorami | OK | Tylko HTTPS z weryfikacją certyfikatu i limitem czasu. Baza bez TLS, bo ruch nie opuszcza wewnętrznej sieci kontenerów |

## V10–V14 Kod, logika, pliki, API, konfiguracja

| Wymaganie | Wynik | Dowód |
|---|---|---|
| Logika zakupu: kwoty, limity, powtórki | OK | Klucz zamówienia, transakcje i blokady; `tests/integration/orders.test.ts`, `pricing.test.ts` |
| Webhook P24 | OK | Podpis, potwierdzenie `transaction/verify`, kwota i waluta, jeden raz na zdarzenie; `tests/unit/p24-payments.test.ts` |
| Webhook Furgonetki | OK | Suma kontrolna operatora to MD5, więc jest tylko wskazówką: status sklep odczytuje sam z API; `tests/unit/furgonetka-shipping.test.ts` |
| Upload | OK | Typ po zawartości, limity, ponowne kodowanie przez `sharp`, losowa nazwa, bez EXIF; `/media` z `nosniff` i pustym CSP; zdjęcia z zapytań tylko dla admina; `tests/unit/process-image.test.ts`, `tests/integration/inquiries.test.ts` |
| Newsletter | OK | Linki zaszyfrowane albo podpisane, zmiana dopiero po przycisku; `tests/unit/newsletter-links.test.ts` |
| Zadania cykliczne | OK | `CRON_SECRET` w stałym czasie i blokada w Caddy; `tests/unit/cron-auth.test.ts` |
| CSP i nagłówki | OK | `src/lib/security`; `tests/unit/security-headers.test.ts`, `tests/e2e/security-headers.spec.ts`. **Przyjęte:** strony katalogu mają `'unsafe-inline'` dla skryptów, bo nonce wyłączyłby cache potrzebny do SEO. Nie ma na nich danych klienta |
| Zależności | OK | `npm audit` bez podatności 30.12.2026, `npm ci`, Dependabot |
| Tryb testowy na serwerze | OK | Atrapy i przełączniki `E2E_*` blokują start; `/dev` odpowiada 404 |
| Wdrożenie | OK | Klucz SSH umie tylko `deploy <środowisko> sha-<commit>`; commit musi być na `main`; job z kluczem nie ma prawa zapisu do repozytorium |

## Zostaje otwarte

- **Ochrona brancha `main`** w GitHubie jest wyłączona. TODO(owner): Settings → Rules → wymagaj PR-a i zielonego CI. Bez niej przejęte konto GitHub wypchnie kod prosto na `main`; wdrożenie na produkcję i tak czeka na zatwierdzenie.
- **2FA na kontach właściciela** (GitHub, domena, serwer, poczta, P24, magazyn kopii). TODO(owner): włącz wszędzie. Kto przejmie domenę albo pocztę, obejdzie większość powyższych zabezpieczeń.
- **Na prawdziwym serwerze** sprawdź: [SSL Labs](https://www.ssllabs.com/ssltest/) (co najmniej A), [securityheaders.com](https://securityheaders.com), tylko porty 22, 80 i 443 otwarte (`nmap -Pn <adres>` z innego komputera), logowanie SSH hasłem odrzucone.
- **Zamknięty sklep** (`SHOP_CLOSED_KEY` albo tryb serwisowy z panelu) zasłania strony, a nie API. Nie traktuj go jako zabezpieczenia danych.
- **Zewnętrzny test penetracyjny** nie jest wymagany na poziomie 1. Rozważ go, gdy sklep urośnie.
