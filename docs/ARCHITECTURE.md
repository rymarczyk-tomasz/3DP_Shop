# Architektura – 3DP Shop

## 1. Ogólny obraz

Jedna aplikacja **Next.js 16 (App Router)** obsługuje sklep, konto klienta, panel admina i webhooki. Dane trzyma PostgreSQL przez Prisma. Integracje zewnętrzne siedzą w osobnych modułach w `src/lib/integrations/*`, każdy z cienkim klientem HTTP, walidacją odpowiedzi przez Zod i trybem sandbox.

```
Przeglądarka ──► Next.js (RSC + Server Actions) ──► PostgreSQL
                     │
                     ├─► Przelewy24 (płatności, zwroty) ◄── webhook /api/webhooks/p24
                     ├─► InPost ShipX (przesyłki, etykiety) ◄── webhook /api/webhooks/inpost
                     ├─► Fakturownia (faktury VAT → KSeF)
                     ├─► Allegro REST (stany, zamówienia) – etap późniejszy
                     └─► SMTP (e-maile transakcyjne)

Zadania cykliczne ──► /api/cron/[job] (sekcja 9)
```

**Wersje:** Next.js 16, Tailwind CSS v4, Better Auth 1.x oraz **Prisma 7 przypięta do najnowszej stabilnej wersji (7.10.1 na 2.11.2026)**. Tag `latest` Prismy na npm wskazuje teraz wersję RC 8, więc nie instalujemy „latest”, a podbicie wersji głównej to osobna decyzja.

Dwa narzędzia są celowo starsze o wersję główną: **TypeScript 6.0.x**, bo `typescript-eslint` obsługuje TypeScript poniżej 6.1, oraz **ESLint 9**, bo wtyczki z `eslint-config-next` 16 wspierają najwyżej ESLint 9. ESLint 9 jest już oznaczony na npm jako niewspierany, więc podbijamy go, gdy tylko pozwoli na to `eslint-config-next`. Dotyczy to tylko narzędzi deweloperskich, a nie kodu uruchamianego na produkcji.

Prisma 7 wymaga adaptera `@prisma/adapter-pg`, nowego generatora `prisma-client` z jawnym `output` oraz pliku `prisma.config.ts`, a `.env` trzeba ładować samodzielnie. Pierwszą warstwą ochrony tras jest `proxy.ts` (w Next.js 16 zastępuje `middleware.ts`).

## 2. Struktura katalogów

```
src/
  proxy.ts                  pierwsza warstwa ochrony /konto i /admin, nagłówki, nonce
  app/
    (shop)/                 pełny layout sklepu: pasek, nagłówek, stopka
      page.tsx              strona główna
      kategoria/[slug]/     lista produktów
      produkt/[slug]/       karta produktu
      szukaj/
      na-zamowienie/        formularz zapytania
      poradnik/             lista artykułów, [slug], rss.xml
      (legal)/regulamin, polityka-prywatnosci, zwroty, kontakt
    (checkout)/             skrócony layout: logo, kroki 1-2-3, przełącznik motywu
      koszyk/
      kasa/                 dostawa, płatność, faktura
      zamowienie/[token]/   potwierdzenie i status płatności (dostęp przez losowy token)
    (auth)/                 skrócony layout: logo, „Wróć do sklepu”
      logowanie, rejestracja, reset-hasla
    (account)/konto/        zamowienia, adresy, faktury, zwroty, ustawienia
    admin/                  layout z bocznym menu; pulpit, zamowienia, produkty,
                            kategorie, promocje, klienci, zapytania, wysylka,
                            poradnik, ustawienia, raporty
    api/webhooks/p24, api/webhooks/inpost, api/gus, api/cron/[job], api/auth/[...all]
  components/
    ui/                     Button, Input, Select, Switch, Badge, Card, Dialog, Table…
    shop/                   Header, ThemeToggle, ProductCard, Gallery, CartLine…
    admin/                  Sidebar, KpiCard, DataTable, StatusBadge…
  content/pl/               teksty interfejsu per moduł (cart.ts, checkout.ts…)
  lib/
    db.ts, auth.ts, money.ts, slug.ts, storage.ts, crypto.ts, rate-limit.ts
    types/                  typy domenowe
    orders/                 status.ts (mapa przejść), create-order.ts, mark-order-paid.ts,
                            stock.ts (rezerwacje), totals.ts
    pricing/                effective-price.ts, price-timeline.ts, promotions.ts,
                            discount-codes.ts, allocate-discount.ts, omnibus.ts
    integrations/           p24/, inpost/, fakturownia/, allegro/, gus/, mailer/
    jobs/                   zadania cykliczne
    validation/             schematy Zod
  emails/                   React Email: potwierdzenie, opłacone, wysłane, faktura, reset hasła
  generated/prisma/         klient Prisma, generowany, poza repozytorium
prisma/schema.prisma, prisma/seed.ts, prisma.config.ts
tests/unit, tests/e2e
```

## 3. Model danych (szkic Prisma)

Kwoty są w groszach (`Int`). Kolumna `vatRate` to procent, np. `23`. Modele `User`, `Session`, `Account`, `Verification` i `TwoFactor` generuje CLI Better Auth, a poniżej są tylko pola dodane przez nas.

```prisma
enum Role { CUSTOMER ADMIN }
enum ProductStatus { DRAFT ACTIVE HIDDEN }
enum ProductBadge { BESTSELLER NEW MADE_TO_ORDER }                 // „Promocja” i „Ostatnie sztuki” liczone automatycznie
enum OrderStatus { NEW AWAITING_PAYMENT PAID ON_HOLD IN_PROGRESS SHIPPED DELIVERED CANCELLED REFUNDED }
enum PaymentProvider { P24 BLIK BANK_TRANSFER COD }               // COD wyłączone na start
enum PaymentStatus { PENDING SUCCEEDED FAILED PARTIALLY_REFUNDED REFUNDED }
enum ShippingCarrier { INPOST_LOCKER INPOST_COURIER DPD PICKUP }
enum DiscountType { PERCENT AMOUNT FREE_SHIPPING }
enum ParcelSize { A B C }
enum PriceSource { BASE PRODUCT_SALE AUTO_PROMOTION }
enum PromotionKind { FREE_SHIPPING_THRESHOLD BUNDLE SCHEDULED_SALE }
enum ReservationStatus { ACTIVE CONSUMED RELEASED }
enum InvoiceKind { INVOICE CORRECTION }
enum ReturnType { WITHDRAWAL COMPLAINT }
enum ReturnStatus { NEW ACCEPTED REJECTED REFUNDED }
enum ReviewStatus { PENDING APPROVED REJECTED }
enum ConsentType { TERMS PRIVACY NEWSLETTER COOKIES_ANALYTICS COOKIES_MARKETING }
enum RequestStatus { NEW QUOTING QUOTE_SENT ACCEPTED REJECTED }

model User { /* pola Better Auth */ phone String?; role Role @default(CUSTOMER); marketingConsent Boolean @default(false)
  addresses Address[]; orders Order[]; deletedAt DateTime? }        // role: additionalFields z input: false

model Address { id String @id @default(cuid()); userId String; user User @relation(fields:[userId], references:[id])
  label String?; name String?; street String?; postalCode String?; city String?; country String @default("PL")
  isCompany Boolean @default(false); companyName String?; nip String?; inpostPointId String? }

model Category { id String @id @default(cuid()); slug String @unique; name String
  tileSubtitle String?; description String?; longDescription String?     // kafelek, opis nad siatką, tekst pod siatką
  seoTitle String?; seoDescription String?; imageUrl String?; sortOrder Int @default(0)
  products Product[]; faqs FaqItem[] }

model Product { id String @id @default(cuid()); slug String @unique; name String; description String
  fitsText String?; material String?; color String?; mounting String?; dimensions String?; weightGrams Int?; parcelSize ParcelSize @default(A)
  sku String @unique; priceGross Int; vatRate Int @default(23)
  salePriceGross Int?; saleStartsAt DateTime?; saleEndsAt DateTime?
  stock Int @default(0)                                               // sztuki dostępne do sprzedaży (bez rezerwacji)
  lowStockThreshold Int?                                              // puste = domyślny próg ze StoreSetting
  allowBackorder Boolean @default(false); leadTimeDays Int?           // druk na zamówienie i czas realizacji
  status ProductStatus @default(DRAFT); featured Boolean @default(false); badge ProductBadge?
  seoTitle String?; seoDescription String?
  googleFeedExcluded Boolean @default(false)                          // true dla produktów na magazynki
  allegroOfferId String?; allegroSync Boolean @default(false)
  categoryId String; category Category @relation(fields:[categoryId], references:[id])
  images ProductImage[]; priceHistory PriceHistory[]; faqs FaqItem[]; reviews Review[]; reservations StockReservation[]
  related Product[] @relation("Related"); relatedOf Product[] @relation("Related"); articles Article[]
  deletedAt DateTime?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

model ProductImage { id String @id @default(cuid()); productId String; product Product @relation(fields:[productId], references:[id])
  url String; alt String; sortOrder Int @default(0) }

model FaqItem { id String @id @default(cuid()); productId String?; categoryId String?; question String; answer String; sortOrder Int @default(0) }

// Ciągła oś czasu ceny efektywnej, także z zakresami zaplanowanymi w przyszłość (Omnibus)
model PriceHistory { id String @id @default(cuid()); productId String; product Product @relation(fields:[productId], references:[id])
  effectiveGross Int; regularGross Int; source PriceSource; promotionId String?
  validFrom DateTime; validTo DateTime?                               // validTo = null: zakres otwarty
  @@index([productId, validFrom]) }

model Redirect { id String @id @default(cuid()); fromPath String @unique; toPath String; createdAt DateTime @default(now()) }

model Cart { id String @id @default(cuid()); userId String? @unique; tokenHash String? @unique   // ciasteczko gościa
  items CartItem[]; discountCode String?; expiresAt DateTime?; updatedAt DateTime @updatedAt }
model CartItem { id String @id @default(cuid()); cartId String; cart Cart @relation(fields:[cartId], references:[id]); productId String; quantity Int
  @@unique([cartId, productId]) }

model DiscountCode { id String @id @default(cuid()); code String @unique; type DiscountType; value Int  // % albo grosze
  minCartGross Int?; maxUses Int?; maxUsesPerCustomer Int?; firstOrderOnly Boolean @default(false); usedCount Int @default(0)
  startsAt DateTime?; endsAt DateTime?; scope Json?; active Boolean @default(true); redemptions DiscountRedemption[] }

// Użycie kodu; gość identyfikowany przez HMAC znormalizowanego e-maila, więc limit działa też po anonimizacji
model DiscountRedemption { id String @id @default(cuid()); discountCodeId String; discountCode DiscountCode @relation(fields:[discountCodeId], references:[id])
  orderId String @unique; userId String?; emailHmac String; createdAt DateTime @default(now())
  @@index([discountCodeId, emailHmac]) }

model AutoPromotion { id String @id @default(cuid()); name String; kind PromotionKind; config Json; startsAt DateTime?; endsAt DateTime?; active Boolean @default(true) }

model Order { id String @id @default(cuid()); number Int @unique @default(autoincrement()); status OrderStatus @default(NEW)
  accessTokenHash String @unique; accessTokenExpiresAt DateTime      // dostęp gościa do /zamowienie/[token]
  userId String?; user User? @relation(fields:[userId], references:[id])
  email String; phone String; customerName String
  shippingCarrier ShippingCarrier; shippingName String; shippingAddress Json?; inpostPointId String?
  shippingGross Int; shippingVatRate Int
  wantsInvoice Boolean @default(false); invoiceData Json?
  itemsGross Int; discountGross Int @default(0); totalGross Int; discountCode String?
  paymentDeadlineAt DateTime?; paidAt DateTime?; anonymizedAt DateTime?
  items OrderItem[]; payments Payment[]; shipment Shipment?; invoices Invoice[]; events OrderEvent[]
  reservations StockReservation[]; refunds Refund[]; returns ReturnRequest[]
  internalNote String?; createdAt DateTime @default(now()) }

// Snapshot pozycji. lineDiscountGross to część rabatu przypisana do pozycji (sekcja 4)
model OrderItem { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  productId String?; name String; sku String; unitGross Int; regularUnitGross Int; vatRate Int; quantity Int
  lineDiscountGross Int @default(0); lineTotalGross Int; backorderQuantity Int @default(0); leadTimeDays Int? }

model StockReservation { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  productId String; product Product @relation(fields:[productId], references:[id]); quantity Int
  status ReservationStatus @default(ACTIVE); expiresAt DateTime; createdAt DateTime @default(now())
  @@index([status, expiresAt]) }

model Payment { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  provider PaymentProvider; status PaymentStatus @default(PENDING); amountGross Int; externalId String? @unique; raw Json?; createdAt DateTime @default(now()) }

model Refund { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id]); paymentId String
  amountGross Int; shippingGross Int @default(0); items Json; reason String?; externalId String? @unique; status PaymentStatus @default(PENDING)
  createdAt DateTime @default(now()) }

model Shipment { id String @id @default(cuid()); orderId String @unique; order Order @relation(fields:[orderId], references:[id])
  carrier ShippingCarrier; trackingNumber String?; labelUrl String?; externalId String?; status String?; createdAt DateTime @default(now()) }

model Invoice { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  kind InvoiceKind @default(INVOICE); refundId String?; externalId String @unique; number String; pdfUrl String?; createdAt DateTime @default(now()) }

model OrderEvent { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  type String; message String?; actor String?; createdAt DateTime @default(now()) }

model ReturnRequest { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  type ReturnType; status ReturnStatus @default(NEW); items Json; reason String?; adminNote String?; createdAt DateTime @default(now()) }

// Tylko po zakupie. AggregateRating dopiero z wierszy APPROVED
model Review { id String @id @default(cuid()); productId String; product Product @relation(fields:[productId], references:[id])
  orderId String; userId String?; authorName String; rating Int; body String?; status ReviewStatus @default(PENDING); createdAt DateTime @default(now())
  @@unique([orderId, productId]) }

model Article { id String @id @default(cuid()); slug String @unique; title String; lead String; body String; coverUrl String?; coverAlt String?
  author String; tags String[]; seoTitle String?; seoDescription String?; products Product[]
  publishedAt DateTime?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

model Consent { id String @id @default(cuid()); type ConsentType; granted Boolean; documentVersion String; source String
  userId String?; orderId String?; anonymousId String?; createdAt DateTime @default(now()) }

// Dziennik tylko do dopisywania, bez edycji z panelu
model AuditLog { id String @id @default(cuid()); actorId String; action String; entityType String; entityId String
  ip String?; before Json?; after Json?; createdAt DateTime @default(now())
  @@index([entityType, entityId]) }

model CustomRequest { id String @id @default(cuid()); name String?; email String; phone String?; equipment String?; description String; attachments Json?
  status RequestStatus @default(NEW); adminNote String?; createdAt DateTime @default(now()) }

model ShippingMethod { id String @id @default(cuid()); carrier ShippingCarrier @unique; name String; description String?
  priceGross Int; vatRate Int @default(23); active Boolean @default(true); sortOrder Int @default(0) }

model WebhookEvent { id String @id @default(cuid()); provider String; externalId String; processedAt DateTime @default(now())
  @@unique([provider, externalId]) }

model IntegrationToken { provider String @id; ciphertext String; iv String; authTag String; expiresAt DateTime?; updatedAt DateTime @updatedAt }  // AES-256-GCM
model RateLimit { key String @id; count Int; resetAt DateTime }
model StoreSetting { key String @id; value Json }   // dane firmy i konto do przelewów, próg darmowej dostawy, domyślny próg niskiego stanu, czas realizacji, ocena Allegro, metody płatności…
```

## 4. Kluczowe przepływy

### Cena efektywna i Omnibus

`PriceHistory` to ciągła oś czasu ceny, którą klient faktycznie widzi. Zakresy się nie nakładają i mają źródło (`BASE`, `PRODUCT_SALE`, `AUTO_PROMOTION`).

- Zapis ceny, promocji produktu albo `AutoPromotion` typu `SCHEDULED_SALE` wywołuje `rebuildPriceTimeline(productId)`. Funkcja przelicza tylko zakresy od teraz w przyszłość, a przeszłość zostaje nietknięta. Promocja zaplanowana na 20–30.11 ma więc w historii prawdziwe daty, a nie datę edycji.
- Gdy produkt jest objęty kilkoma promocjami, wygrywa najniższa cena. Promocje się nie sumują.
- `getEffectivePrice(productId, now)` to jedyne źródło ceny dla sklepu, koszyka, kasy i JSON-LD.
- `lowestPrice30d(productId, reductionStart)` zwraca najniższą cenę efektywną z zakresów nachodzących na 30 dni przed początkiem obniżki. Produkt krócej w sprzedaży: najniższa cena od początku sprzedaży.
- Kody rabatowe i rabat na zestaw nie trafiają do historii. Ocena kodów pod kątem Omnibusa jest w `docs/LEGAL-TODO.md`.

### Rabaty i koszyk

1. **Jeden kod na zamówienie.** Kod nie obniża pozycji, które są już w promocji (cena promocyjna, `SCHEDULED_SALE`, zestaw). Kod `FREE_SHIPPING` działa niezależnie od promocji na produktach.
2. `minCartGross` porównujemy z sumą pozycji po cenach efektywnych, przed kodem.
3. **Próg darmowej dostawy liczymy po rabacie:** `itemsGross - discountGross >= próg`.
4. Limity kodu sprawdzamy w transakcji: warunkowy `updateMany` na `usedCount` i wiersz w `DiscountRedemption`. Anulowanie zamówienia zwalnia użycie. Limit na klienta i `firstOrderOnly` sprawdzamy po `userId` albo `emailHmac` (HMAC-SHA-256 z kluczem `ENCRYPTION_KEY`).

**Rozbicie rabatu:** `allocateDiscount()` dzieli rabat proporcjonalnie na objęte nim pozycje metodą największej reszty, więc suma `lineDiscountGross` zawsze równa się `discountGross`. Faktura i częściowy zwrot biorą kwoty z pozycji. Koszt dostawy ma własną stawkę `shippingVatRate`.

### Złożenie zamówienia (`createOrder`, w jednej transakcji)

1. Przelicz koszyk na serwerze: ceny efektywne, promocje, kod rabatowy i dostawa. Kwot z klienta nie używamy.
2. Zarezerwuj stan warunkowym `updateMany` (`stock >= ilość`, dekrementacja), co rozwiązuje wyścig o ostatnią sztukę. `stock` oznacza więc sztuki dostępne do sprzedaży, a rezerwacje są w `StockReservation`. Przy `allowBackorder` brakująca część trafia do `backorderQuantity`, bez blokady. Bez `allowBackorder` i przy braku towaru zamówienie jest odrzucane czytelnym komunikatem.
3. Zapisz `Order` ze snapshotem pozycji, rozbiciem rabatu, `OrderEvent(CREATED)`, zgodami (`Consent`) i użyciem kodu.
4. Wygeneruj losowy token dostępu (min. 128 bitów), w bazie zapisz tylko hash i wygaśnięcie (90 dni). Klient dostaje adres `/zamowienie/[token]`.
5. Po transakcji rozpocznij płatność i ustaw `AWAITING_PAYMENT`. P24: `/api/v1/transaction/register` i przekierowanie. BLIK: kod w kasie, ekran oczekiwania na potwierdzenie w aplikacji banku; kodu nie zapisujemy ani nie logujemy. Przelew: dane do przelewu. Nieudany start płatności zostawia `NEW` z możliwością ponowienia.
6. Wyślij e-mail z potwierdzeniem.

**Wygasanie rezerwacji:** przelew tradycyjny 3 dni, P24 i BLIK 30 minut. Zadanie cykliczne anuluje nieopłacone zamówienie, zwraca stan, zwalnia kod i wysyła e-mail.

### `markOrderPaid()` – wspólna ścieżka dla webhooka i panelu

Webhook P24 i ręczne potwierdzenie przelewu w panelu wołają tę samą funkcję, więc faktura, e-mail i stany działają identycznie. W transakcji:

1. Idempotencja: jeśli płatność ma już `SUCCEEDED`, zakończ bez skutków ubocznych.
2. Sprawdź kwotę i walutę z zamówieniem. Niezgodność: bez zmiany statusu, wpis w logu i alert.
3. Ustaw `Payment=SUCCEEDED`, `paidAt` i rezerwacje `CONSUMED`.
4. **Spóźniona płatność:** gdy rezerwacja wygasła, zamówienie może mieć już status `CANCELLED`, a pieniądze i tak przyszły. Płatności nie wolno odrzucić ani zgubić:
   - zapisz `Payment=SUCCEEDED` i spróbuj ponownie zarezerwować stan oraz przywrócić użycie kodu rabatowego;
   - towar jest (albo produkt ma `allowBackorder`): status `PAID`;
   - **brak towaru: status `ON_HOLD`, `OrderEvent` i e-mail do admina (`ADMIN_NOTIFY_EMAIL`).** Klient dostaje e-mail, że płatność dotarła i że się z nim skontaktujemy. Admin decyduje: dodruk i `PAID` albo zwrot pieniędzy.

Po zatwierdzeniu transakcji, tylko przy `PAID`: faktura (jeśli `wantsInvoice`) i e-mail „Opłacone”. Przy `ON_HOLD` faktury nie wystawiamy. Wysyłki są idempotentne, a nieudane ponawia zadanie cykliczne.

**Webhook Przelewy24:** zweryfikuj podpis (CRC), zapisz `WebhookEvent`, wywołaj `transaction/verify`, potem `markOrderPaid()`.

### Mapa statusów (`src/lib/orders/status.ts`)

| Z | Do |
|---|---|
| `NEW` | `AWAITING_PAYMENT`, `CANCELLED` |
| `AWAITING_PAYMENT` | `PAID`, `ON_HOLD`, `CANCELLED` |
| `PAID` | `IN_PROGRESS`, `SHIPPED`, `REFUNDED` |
| `ON_HOLD` | `PAID`, `REFUNDED` |
| `IN_PROGRESS` | `SHIPPED`, `REFUNDED` |
| `SHIPPED` | `DELIVERED`, `REFUNDED` |
| `DELIVERED` | `REFUNDED` |
| `CANCELLED` | `PAID`, `ON_HOLD` (tylko system, spóźniona płatność) |
| `REFUNDED` | brak |

Opłaconego zamówienia nie anulujemy, tylko zwracamy pieniądze. Częściowy zwrot nie zmienia statusu zamówienia: ustawia `Payment=PARTIALLY_REFUNDED` i tworzy `Refund` oraz fakturę korygującą.

**Nadanie paczki (admin):** ShipX `POST /v1/organizations/{id}/shipments` (paczkomat albo kurier, gabaryt z produktów: największy w zamówieniu), pobierz etykietę PDF, zapisz `trackingNumber`, ustaw status `SHIPPED` i wyślij e-mail z linkiem do śledzenia.

**Logowanie (Better Auth):** e-mail + hasło i Google, weryfikacja e-maila, reset hasła, plugin 2FA (TOTP) obowiązkowy dla `ADMIN`, sesja admina 8 h. Pole `role` jest polem dodatkowym z `input: false`, żeby nie dało się go ustawić przy rejestracji. Hasła hashuje domyślny scrypt Better Auth, a jego parametry i sprawdzanie listy wycieków weryfikujemy w Etapie 8. `proxy.ts` sprawdza tylko obecność i rolę sesji, a pełna autoryzacja jest w każdej akcji serwerowej.

## 5. Motywy (jasny / ciemny)

- `next-themes` z `attribute="class"`, `defaultTheme="system"` i `enableSystem`.
- Surowe wartości są w `design/tokens.css` jako `--token-*`: `:root` to motyw jasny, `.dark` ciemny. Blok `@theme inline` w tym samym pliku tworzy klasy Tailwinda (np. `bg-surface`, `text-muted`, `bg-accent`, `border-border-strong`) i usuwa domyślną paletę.
- Fonty ładuje `next/font/google` w głównym layoucie jako zmienne `--font-barlow` i `--font-barlow-condensed`, a tokeny tylko do nich wskazują. `src/app/globals.css` importuje `tailwindcss`, a potem `design/tokens.css`.
- `ThemeToggle` w nagłówku: przycisk z ikoną słońca (w ciemnym motywie) albo księżyca (w jasnym), `aria-label` „Włącz jasny motyw” / „Włącz ciemny motyw”. Wybór zapisuje się w localStorage przez next-themes.
- Logo przełącza się razem z motywem (`logo-3dp-jasne.svg` w ciemnym, `logo-3dp-ciemne.svg` w jasnym), bez mrugania, przez klasy `dark:hidden` / `hidden dark:block`.

## 6. Zmienne środowiskowe (`.env.example`)

Lista jest w pliku `.env.example`. Każda integracja mająca środowisko testowe ma flagę `*_SANDBOX=true`. Klucze API są tylko w `.env`, a panel pokazuje stan integracji i przycisk „Testuj połączenie”. Jedynym wyjątkiem są tokeny OAuth Allegro, które aplikacja zapisuje w `IntegrationToken`, zaszyfrowane kluczem `ENCRYPTION_KEY`.

## 7. Wdrożenie (VPS Mikrus)

- Obraz Dockera budowany w GitHub Actions i wypychany do GHCR. Na VPS-ie `docker compose pull && up -d`, bo budowanie Next.js na małym VPS-ie bywa za ciężkie.
- Usługi: `app` (Next.js standalone, użytkownik bez roota), `db` (własny Postgres dostępny tylko z sieci kontenerów, więc nie baza współdzielona Mikrusa), `cron` i reverse proxy (Caddy) z automatycznym HTTPS.
- Pliki trzymaj na wolumenie `uploads/` albo w S3-kompatybilnym storage (np. Cloudflare R2). Dostęp przez `src/lib/storage.ts`. Zdjęcia produktów są publiczne, a załączniki klientów, etykiety i faktury tylko przez podpisane linki.
- Codzienny, szyfrowany `pg_dump` z kopią poza serwerem.
- Środowiska: `staging` z sandboxami P24 i InPost i danymi fikcyjnymi (od Etapu 15a) oraz `production` (Etap 15b).

## 8. Renderowanie, cache i indeksowanie

- Strony katalogu to Server Components z ISR. `generateStaticParams` zwraca pustą listę, więc strony powstają przy pierwszym wejściu, a build w CI nie potrzebuje bazy.
- Rewalidacja: tagi po zapisie w panelu oraz zadanie cykliczne dla początku i końca promocji (granice zakresów `PriceHistory`), żeby cena w HTML nie była nieaktualna.
- Licznik koszyka i „Zaloguj się / Moje konto” to mała wyspa kliencka pobierająca dane z endpointu `no-store`. Layout sklepu nie czyta ciasteczek, bo wyłączyłoby to ISR.
- `/szukaj`, `/koszyk`, `/kasa`, `/zamowienie`, `/konto`, `/admin` i `/api` renderują się dynamicznie.
- **Indeksowanie:** `robots.txt` blokuje `/admin`, `/konto`, `/koszyk`, `/kasa`, `/zamowienie` i `/api`. Strony `/zamowienie` mają też `noindex` i `Referrer-Policy: no-referrer`, a `/szukaj` ma `noindex, follow` bez blokady w `robots.txt`, bo Google musi móc odczytać tę dyrektywę.
- **Przekierowania:** zmiana sluga dopisuje wiersz do `Redirect` i skraca łańcuchy. Strona produktu, kategorii albo artykułu sprawdza `Redirect` dopiero, gdy nie znajdzie sluga, i robi `permanentRedirect()`, więc tabela nie obciąża każdego żądania.
- **CSP:** nonce wymaga renderowania dynamicznego i wyłącza ISR. Dlatego `/kasa`, `/zamowienie`, `/konto`, `/admin` i strony logowania mają CSP z nonce z `proxy.ts`, a strony katalogu statyczny nagłówek CSP bez nonce (opcjonalnie eksperymentalne SRI). Dokładną politykę ustalamy i testujemy w Etapie 14.

## 9. Zadania cykliczne

`POST /api/cron/[job]` z nagłówkiem `Authorization: Bearer ${CRON_SECRET}`. Każde zadanie jest idempotentne. Na serwerze wywołuje je kontener `cron`, a w development uruchamia się je ręcznie skryptem npm.

| Zadanie | Częstotliwość | Co robi |
|---|---|---|
| `expire-reservations` | co 5 min | anuluje nieopłacone zamówienia, zwalnia stan i kod, wysyła e-mail |
| `revalidate-prices` | co 5 min | rewaliduje produkty, których zakres ceny właśnie się zmienił |
| `retry-post-payment` | co 15 min | ponawia nieudane faktury i e-maile po opłaceniu |
| `retention` | raz dziennie | retencja z `docs/SECURITY.md`: koszyki i konta niepotwierdzone 30 dni, zapytania 12 miesięcy, wygasłe `RateLimit` |
| `allegro-sync` | od Etapu 16 | synchronizacja stanów |
