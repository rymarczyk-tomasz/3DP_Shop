# Architektura – 3DP Shop

## 1. Ogólny obraz

Jedna aplikacja **Next.js 16 (App Router)** obsługuje sklep, konto klienta, panel admina i webhooki. Dane trzyma PostgreSQL przez Prisma. Integracje zewnętrzne siedzą w osobnych modułach w `src/lib/integrations/*`, każdy z cienkim klientem HTTP, walidacją odpowiedzi przez Zod i trybem sandbox. Płatności i wysyłki idą przez interfejsy `PaymentProvider` i `ShippingProvider` (sekcja 4, „Dostawcy płatności i wysyłki”). Właściciel wybrał Przelewy24 i Furgonetkę, a do czasu kluczy sandbox działa implementacja „mock”.

```
Przeglądarka ──► Next.js (RSC + Server Actions) ──► PostgreSQL
                     │
                     ├─► PaymentProvider: mock / Przelewy24 (płatności, BLIK, zwroty)
                     │        ◄── webhook /api/webhooks/payments/[provider]
                     ├─► ShippingProvider: mock / Furgonetka (przesyłki, etykiety, punkty)
                     │        ◄── webhook /api/webhooks/shipping/[provider]
                     ├─► Fakturownia (faktury VAT → KSeF)
                     ├─► Allegro REST (import zamówień, wstrzymanie sprzedaży) – etap późniejszy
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
      sklep/                wszystkie produkty
      produkt/[slug]/       karta produktu
      szukaj/
      na-zamowienie/        formularz zapytania
      newsletter/           potwierdzenie i wypisanie
      opinie/rezygnacja/    wycofanie zgody na prośbę o opinię
      znajdz-zamowienie/    ponowne wysłanie linku do zamówienia
      poradnik/             lista artykułów, [slug], rss.xml
      (legal)/regulamin, polityka-prywatnosci, zwroty, kontakt
    (checkout)/             skrócony layout: logo, kroki 1-2-3, przełącznik motywu
      koszyk/
      kasa/                 dostawa, płatność, faktura
      zamowienie/[token]/   potwierdzenie i status płatności (dostęp przez losowy token)
                            i /opinia (formularz opinii gościa)
    (auth)/                 skrócony layout: logo, „Wróć do sklepu”
      logowanie, rejestracja, reset-hasla
    (shop)/konto/           panel klienta w layoucie sklepu (pełny nagłówek i stopka):
                            /konto (zamówienia), adresy, dane, zwroty, ustawienia
    admin/                  (panel)/ z bocznym menu: pulpit, zamowienia, produkty,
                            kategorie, promocje, klienci, opinie, newsletter, zapytania,
                            wysylka, poradnik, ustawienia, raporty;
                            (preview)/ podgląd produktu w wyglądzie sklepu
    sklep-zamkniety/        strona przed otwarciem (SHOP_CLOSED_KEY)
    api/webhooks/payments/[provider], api/webhooks/shipping/[provider],
    api/gus, api/cron/[job], api/auth/[...all], api/health
  components/
    ui/                     Button, Input, Select, Switch, Badge, Card, Dialog, Table…
    shop/                   Header, ThemeToggle, ProductCard, Gallery, CartLine…
    admin/                  Sidebar, KpiCard, DataTable, StatusBadge…
  content/pl/               teksty interfejsu per moduł (cart.ts, checkout.ts…)
  lib/
    db.ts, money.ts, slug.ts, storage.ts, crypto.ts, rate-limit.ts, shop-closed.ts
    auth/                   Better Auth, role, limity logowania, 2FA
    admin/                  akcje i zapytania panelu, dziennik
    types/                  typy domenowe
    orders/                 status.ts (mapa przejść), create-order.ts, mark-order-paid.ts,
                            dispatch-time.ts, totals.ts
    pricing/                effective-price.ts, price-timeline.ts, promotions.ts,
                            discount-codes.ts, allocate-discount.ts, omnibus.ts,
                            bundles.ts, scheduled-sales.ts
    payments/               types.ts (PaymentProvider), registry.ts, mock.ts
    shipping/               types.ts (ShippingProvider), registry.ts, mock.ts
    integrations/           moduły wybranych operatorów (np. p24/, furgonetka/),
                            fakturownia/, vat-register/ (dane po NIP),
                            od Etapu 16 allegro/
    email/                  wysyłka i szablony e-maili
    cron/                   zadania cykliczne
    alerts/                 awarie na pulpit i e-mailem
    validation/             schematy Zod
  generated/prisma/         klient Prisma, generowany, poza repozytorium
prisma/schema.prisma, prisma/seed.ts, prisma.config.ts
tests/unit, tests/integration, tests/e2e
deploy/                     serwer: wdrożenie, kopie, Caddy, baza (docs/DEPLOYMENT.md)
```

## 3. Model danych (szkic Prisma)

Kwoty są w groszach (`Int`). Kolumna `vatRate` to procent, np. `23`. Modele `User`, `Session`, `Account`, `Verification` i `TwoFactor` generuje CLI Better Auth, a poniżej są tylko pola dodane przez nas. Aktualne CLI to `npx auth@<wersja better-auth> generate`, bo `@better-auth/cli` jest wycofane. Wynik scalamy ręcznie z `prisma/schema.prisma`, a test `tests/integration/auth.test.ts` porównuje kolumny bazy z tabelami zainstalowanej biblioteki.

Źródłem prawdy jest `prisma/schema.prisma`. Względem szkicu poniżej ma indeksy pod klucze obce i częste zapytania oraz dodatkowe relacje: `FaqItem` → `Product` i `Category`, `CartItem` → `Product`, `Cart` → `User`, `Refund` → `Payment`, `Invoice` → `Refund`, `DiscountRedemption` → `Order`, `Review` → `Order`. Bez kluczy obcych zostają `OrderItem.productId` (snapshot), `Consent` i `AuditLog`, które muszą przetrwać usunięcie rekordów. Usuwanie kaskadowe działa tylko dla `ProductImage` oraz `CartItem`.

**Zmienione w Etapie 5:** z enumów zniknęły `ShippingCarrier.PICKUP` (rezygnujemy z odbioru osobistego) i `PromotionKind.FREE_SHIPPING_THRESHOLD` (próg darmowej dostawy jest w `StoreSetting`).

**Zmienione w Etapie 6:** enum `PaymentProvider` zastąpiły `Payment.method` (`PaymentMethod`) i `Payment.provider` (tekst, unikalny razem z `externalId`), a `inpostPointId` zastąpiło `pickupPointId` ze snapshotem `pickupPoint`. `Shipment` dostał `provider`, `trackingUrl` i `ShipmentStatus`. Doszły też `Order.emailHmac` (limity kodów po e-mailu, także po anonimizacji), `Order.paymentMethod`, `Order.accessTokenEncrypted` (token dostępu zaszyfrowany AES-256-GCM, żeby późniejsze e-maile mogły linkować do zamówienia) i `DiscountRedemption.releasedAt` (anulowanie zwalnia użycie bez kasowania wiersza). Numery zamówień zaczynają się od 1001.

```prisma
enum Role { CUSTOMER ADMIN }
enum ProductStatus { DRAFT ACTIVE HIDDEN }
enum ProductAvailability { READY MADE_TO_ORDER }
enum ProductBadge { BESTSELLER NEW }                               // „Promocja”, „Na zamówienie” i „Chwilowo niedostępny” liczone automatycznie
enum OrderStatus { NEW AWAITING_PAYMENT PAID IN_PROGRESS SHIPPED DELIVERED CANCELLED REFUNDED }
enum PaymentMethod { ONLINE BLIK BANK_TRANSFER COD }               // COD wyłączone na start; operator w Payment.provider
enum PaymentStatus { PENDING SUCCEEDED FAILED PARTIALLY_REFUNDED REFUNDED }
enum ShippingCarrier { INPOST_LOCKER INPOST_COURIER DPD }          // usługa widoczna dla klienta, niezależna od brokera; bez odbioru osobistego
enum ShipmentStatus { CREATED IN_TRANSIT READY_FOR_PICKUP DELIVERED RETURNED EXCEPTION }
enum DiscountType { PERCENT AMOUNT FREE_SHIPPING }
enum ParcelSize { A B C }
enum PriceSource { BASE PRODUCT_SALE AUTO_PROMOTION }
enum PromotionKind { BUNDLE SCHEDULED_SALE }                      // próg darmowej dostawy jest w StoreSetting
enum InvoiceKind { INVOICE CORRECTION }
enum InvoiceStatus { PENDING ISSUED FAILED CANCELLED }
enum KsefStatus { PROCESSING ACCEPTED OFFLINE REJECTED DEMO }
enum ReturnType { WITHDRAWAL COMPLAINT }
enum ReturnStatus { NEW ACCEPTED REJECTED REFUNDED }
enum ReviewStatus { PENDING APPROVED REJECTED }
enum ConsentType { TERMS PRIVACY NEWSLETTER COOKIES_ANALYTICS COOKIES_MARKETING REVIEW_REQUEST }
enum RequestStatus { NEW QUOTING QUOTE_SENT ACCEPTED REJECTED }
enum NotificationKind { ORDER_PLACED ORDER_PAID ORDER_CANCELLED ORDER_SHIPPED ADMIN_LATE_PAYMENT ADMIN_AMOUNT_MISMATCH ADMIN_DUPLICATE_PAYMENT RETURN_RECEIVED ADMIN_RETURN_RECEIVED ORDER_IN_PROGRESS ADMIN_UNRECORDED_PARCEL /* … */ ADMIN_NEW_ORDER ADMIN_PARCEL_RETURNED ADMIN_PARCEL_STUCK REVIEW_REQUEST }
enum NotificationStatus { PENDING SENDING SENT FAILED WAITING }      // WAITING: tylko niewysłana prośba o opinię

model User { /* pola Better Auth */ phone String?; role Role @default(CUSTOMER); marketingConsent Boolean @default(false)
  addresses Address[]; orders Order[] }        // role: additionalFields z input: false; konto usuwamy twardo (Etap 8b-2)

// Etap 8b: adres dostawy, ulubiony paczkomat i dane do faktury to osobne modele; usuwane kaskadowo z kontem
model Address { id String @id @default(cuid()); userId String; user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  label String?; name String; phone String?; street String; postalCode String; city String; country String @default("PL")
  isDefault Boolean @default(false); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }
model SavedPickupPoint { id String @id @default(cuid()); userId String; carrier ShippingCarrier; provider String
  pointId String; point Json; isDefault Boolean @default(false); @@unique([userId, carrier, pointId]) }   // snapshot od brokera
model CompanyProfile { id String @id @default(cuid()); userId String; nip String; companyName String
  street String; postalCode String; city String; isDefault Boolean @default(false); @@unique([userId, nip]) }

model Category { id String @id @default(cuid()); slug String @unique; name String
  tileSubtitle String?; description String?; longDescription String?     // kafelek, opis nad siatką, tekst pod siatką
  seoTitle String?; seoDescription String?; imageUrl String?; sortOrder Int @default(0)
  showInNav Boolean @default(true); showOnHome Boolean @default(true)     // menu, stopka i /szukaj; kafelki i pigułki na stronie głównej
  longDescriptionRich Json?; updatedAt DateTime     // tekst z edytora; wersja formularza i data w sitemap
  products Product[]; faqs FaqItem[] }

model Product { id String @id @default(cuid()); slug String @unique; name String; description String; descriptionRich Json?  // czysty tekst i JSON edytora
  fitsText String?; material String?; color String?; mounting String?; dimensions String?; weightGrams Int?; parcelSize ParcelSize @default(A)
  sku String @unique; priceGross Int; vatRate Int @default(23)
  salePriceGross Int?; saleStartsAt DateTime?; saleEndsAt DateTime?
  safetyWarnings String?; safetyInfo String?                          // GPSR, od Etapu 14c
  availability ProductAvailability @default(READY)                    // sklep nie liczy stanów magazynowych
  leadTimeDays Int?                                                   // wymagane przy MADE_TO_ORDER
  salesPaused Boolean @default(false)                                 // widoczny, ale bez możliwości zakupu
  maxQuantityPerOrder Int @default(10)
  status ProductStatus @default(DRAFT); featured Boolean @default(false); badge ProductBadge?
  seoTitle String?; seoDescription String?
  googleFeedExcluded Boolean @default(false)                          // true dla produktów na magazynki
  allegroOfferId String?; allegroPauseSync Boolean @default(false)    // wspólne wstrzymanie sprzedaży (Etap 16)
  categoryId String; category Category @relation(fields:[categoryId], references:[id])
  images ProductImage[]; priceHistory PriceHistory[]; faqs FaqItem[]; reviews Review[]
  related Product[] @relation("Related"); relatedOf Product[] @relation("Related"); articles Article[]
  publishedAt DateTime?                                               // pierwsza publikacja; wcześniej bez PriceHistory i Redirect
  deletedAt DateTime?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

model MediaFile { id String @id @default(cuid()); key String @unique; width Int; height Int; bytes Int; deletingAt DateTime?; createdAt DateTime @default(now()) }  // plik w storage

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
  startsAt DateTime?; endsAt DateTime?; scope Json?; active Boolean @default(true); redemptions DiscountRedemption[]
  createdAt DateTime @default(now()); savedAt DateTime @default(now()) }  // savedAt: ostatni zapis w panelu, wersja formularza

// Użycie kodu; gość identyfikowany przez HMAC znormalizowanego e-maila, więc limit działa też po anonimizacji
model DiscountRedemption { id String @id @default(cuid()); discountCodeId String; discountCode DiscountCode @relation(fields:[discountCodeId], references:[id])
  orderId String @unique; userId String?; emailHmac String; releasedAt DateTime?; createdAt DateTime @default(now())  // releasedAt: zamówienie anulowane
  @@index([discountCodeId, emailHmac]) }

// config: { percent, scope } dla SCHEDULED_SALE, { percent, parts } dla BUNDLE (src/lib/pricing/promotion-config.ts)
model AutoPromotion { id String @id @default(cuid()); name String; kind PromotionKind; config Json; startsAt DateTime?; endsAt DateTime?; active Boolean @default(true)
  createdAt DateTime @default(now()); savedAt DateTime @default(now()) }

model Order { id String @id @default(cuid()); number Int @unique @default(autoincrement()); status OrderStatus @default(NEW)
  accessTokenHash String @unique; accessTokenExpiresAt DateTime      // dostęp gościa do /zamowienie/[token]
  accessTokenEncrypted String?                                       // AES-256-GCM, kasowany po wygaśnięciu
  reviewEmailAgreedAt DateTime?                                      // zgoda na prośbę o opinię, null po wycofaniu (Etap 17)
  userId String?; user User? @relation(fields:[userId], references:[id])
  email String; emailHmac String; phone String; customerName String  // emailHmac: limity kodów po e-mailu
  shippingCarrier ShippingCarrier; shippingName String; shippingAddress Json?
  pickupPointId String?; pickupPoint Json?                           // snapshot punktu odbioru
  shippingGross Int; shippingVatRate Int
  wantsInvoice Boolean @default(false); invoiceData Json?
  itemsGross Int; discountGross Int @default(0); totalGross Int; discountCode String?
  promotionDiscounts Json?                                           // rabaty na zestaw: [{ id, name, amountGross }], snapshot
  estimatedDispatchDays Int                                          // najdłuższy czas wysyłki z pozycji, snapshot
  paymentMethod PaymentMethod; paymentDeadlineAt DateTime?; paidAt DateTime?; anonymizedAt DateTime?
  items OrderItem[]; payments Payment[]; shipment Shipment?; invoices Invoice[]; events OrderEvent[]
  refunds Refund[]; returns ReturnRequest[]
  internalNote String?; createdAt DateTime @default(now()) }

// Snapshot pozycji. lineDiscountGross to część rabatu przypisana do pozycji (sekcja 4)
model OrderItem { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  productId String?; name String; sku String; unitGross Int; regularUnitGross Int; vatRate Int; quantity Int
  lineDiscountGross Int @default(0); lineTotalGross Int; dispatchDays Int
  availability ProductAvailability? }   // snapshot; null w starszych zamówieniach, gdy nie wiadomo

model Payment { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  method PaymentMethod; provider String; status PaymentStatus @default(PENDING); amountGross Int  // provider: "mock", "p24"…
  externalId String?; raw Json?; receivedAt DateTime?; createdAt DateTime @default(now()); @@unique([provider, externalId]) }

model Refund { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id]); paymentId String
  amountGross Int; shippingGross Int @default(0); items Json; reason String?; externalId String? @unique; status PaymentStatus @default(PENDING)
  attempts Int @default(0); lastAttemptAt DateTime?; leaseUntil DateTime?; heldAt DateTime?   // wywołania operatora
  overpayment Boolean @default(false); returnRequestId String?; settledAt DateTime?; transferReference String?
  createdAt DateTime @default(now()) }

model Shipment { id String @id @default(cuid()); orderId String @unique; order Order @relation(fields:[orderId], references:[id])
  carrier ShippingCarrier; provider String; trackingNumber String?; trackingUrl String?; labelUrl String?; externalId String?
  status ShipmentStatus @default(CREATED); statusChangedAt DateTime @default(now()); createdAt DateTime @default(now()) }   // statusChangedAt od Etapu 14d

model Invoice { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  kind InvoiceKind @default(INVOICE); refundId String?; externalId String? @unique; number String?; pdfUrl String? // nieużywane; createdAt DateTime @default(now())
  dedupeKey String @unique; sequence Int @default(autoincrement()); status InvoiceStatus @default(PENDING); provider String?; issuedAt DateTime?
  attempts Int; lastAttemptAt DateTime?; leaseUntil DateTime?; requestedAt DateTime?; problem String?   // stan wystawiania
  ksefStatus KsefStatus?; ksefNumber String?; ksefCheckedAt DateTime?; ksefSends Int }

model OrderEvent { id String @id @default(cuid()); orderId String; order Order @relation(fields:[orderId], references:[id])
  type String; message String?; actor String?; createdAt DateTime @default(now()) }

model ReturnRequest { id String @id @default(cuid()); number Int @unique @default(autoincrement()); orderId String; order Order @relation(fields:[orderId], references:[id])
  type ReturnType; status ReturnStatus @default(NEW); items Json; reason String?; adminNote String?   // items: [{ orderItemId, quantity }]
  decidedAt DateTime?; decisionMessage String?; refundHeldAt DateTime?; returnEvidence ReturnEvidence?; returnEvidenceAt DateTime?; goodsReceivedAt DateTime?
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

// Tylko po zakupie. AggregateRating dopiero z wierszy APPROVED
model Review { id String @id @default(cuid()); productId String; product Product @relation(fields:[productId], references:[id])
  orderId String; userId String?; authorName String; rating Int; body String?; status ReviewStatus @default(PENDING); createdAt DateTime @default(now())
  rejectionReason String?; moderatedAt DateTime?; publishedAt DateTime?   // Etap 17; publishedAt = pierwsza publikacja
  @@unique([orderId, productId]); @@index([status, createdAt]) }

model Article { id String @id @default(cuid()); slug String @unique; title String; lead String; body String; bodyRich Json?; coverUrl String?; coverAlt String?
  author String; tags String[]; seoTitle String?; seoDescription String?; products Product[]
  published Boolean @default(false); publishedAt DateTime?  // pierwsza publikacja
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

model LegalDocumentVersion { id String @id @default(cuid()); kind LegalDocumentKind; version String; content Json; publishedAt DateTime; publishedBy String
  @@unique([kind, version]) }   // od Etapu 12b, bez UPDATE
model Consent { id String @id @default(cuid()); type ConsentType; granted Boolean; documentVersion String; source String
  userId String?; orderId String?; anonymousId String?; emailHmac String?; createdAt DateTime @default(now()) }   // emailHmac od Etapu 8b
// Gość na liście newslettera (od Etapu 14c); bez confirmedAt czeka na potwierdzenie
model NewsletterSubscriber { id String @id @default(cuid()); email String; emailHmac String @unique; requestedAt DateTime; confirmedAt DateTime?
  confirmationSentAt DateTime?; confirmationAttempts Int @default(0); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt }

// Dziennik tylko do dopisywania, bez edycji z panelu
model AuditLog { id String @id @default(cuid()); actorId String; action String; entityType String; entityId String
  ip String?; before Json?; after Json?; createdAt DateTime @default(now())
  @@index([entityType, entityId]) }

model CustomRequest { id String @id @default(cuid()); number Int @unique @default(autoincrement()); email String; emailHmac String?; phone String?; equipment String?
  description String; photos RequestAttachment[]; status RequestStatus @default(NEW); adminNote String?; orderId String?; repliedAt DateTime?; noticeSentAt DateTime?
  createdAt DateTime @default(now()) }  // name i attachments: nieużywane od Etapu 12c

// Prywatne zdjęcie klienta; bez zapytania to plik do usunięcia
model RequestAttachment { id String @id @default(cuid()); key String @unique; requestId String?; width Int; height Int; bytes Int; sortOrder Int; createdAt DateTime @default(now()) }

model ShippingMethod { id String @id @default(cuid()); carrier ShippingCarrier @unique; name String; description String?
  priceGross Int; vatRate Int @default(23); active Boolean @default(true); sortOrder Int @default(0) }

// Stan wysyłki e-maili zamówienia: jeden wiersz na rodzaj i zamówienie, bez treści wiadomości
// dedupeKey: "<KIND>:order:<orderId>" albo "<KIND>:return:<returnRequestId>" albo "<KIND>:refund:<refundId>[:<problem>|:whole]" (src/lib/notifications/keys.ts), jeden e-mail na temat
model Notification { id String @id @default(cuid()); dedupeKey String @unique; orderId String; order Order @relation(fields:[orderId], references:[id])
  returnRequestId String?; kind NotificationKind; status NotificationStatus @default(PENDING); attempts Int @default(0); lastError String?; sentAt DateTime?
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([orderId, kind]); @@index([status, updatedAt]) }

model WebhookEvent { id String @id @default(cuid()); provider String; externalId String; processedAt DateTime @default(now())
  @@unique([provider, externalId]) }

model IntegrationToken { provider String @id; ciphertext String; iv String; authTag String; expiresAt DateTime?; updatedAt DateTime @updatedAt }  // AES-256-GCM
model RateLimit { key String @id; count Int; resetAt DateTime }
model JobRun { job String @id; lastSuccessAt DateTime?; createdAt DateTime @default(now()) }   // od Etapu 14d
model ShopAlert { kind String @id; openedAt DateTime; lastSeenAt DateTime; resolvedAt DateTime?; sentAt DateTime? }   // stan awarii, od Etapu 14d
model StoreSetting { key String @id; value Json }   // dane firmy i konto do przelewów, próg darmowej dostawy (freeShippingThresholdGross), ocena Allegro, metody płatności…
```

## 4. Kluczowe przepływy

### Dostępność produktu

Właściciel nie prowadzi dokładnego stanu magazynowego: trzyma kilka sztuk i dodrukowuje. Sklep **nie liczy stanów ani nie rezerwuje towaru**, a każdy aktywny produkt można kupić, chyba że ma `salesPaused`.

| Ustawienie | Sklep | Czas wysyłki | `availability` w JSON-LD |
|---|---|---|---|
| `READY` | można kupić | 24–48 h | `InStock` |
| `MADE_TO_ORDER` | można kupić, plakietka „Na zamówienie” | `leadTimeDays` dni | `MadeToOrder` |
| `salesPaused=true` | widoczny i zaindeksowany, „Chwilowo niedostępny”, bez zakupu | nie dotyczy | `OutOfStock` |

- `getDispatchDays(product)` zwraca 2 dla `READY`, a dla `MADE_TO_ORDER` `leadTimeDays`, nie mniej niż 2. Walidacja panelu wymaga `leadTimeDays` przy `MADE_TO_ORDER`.
- **Czas wysyłki zamówienia** to najdłuższy czas z pozycji. Pokazujemy go przy produkcie, w koszyku i w e-mailu potwierdzenia, a do zamówienia zapisujemy snapshot (`estimatedDispatchDays`).
- **Limit ilości:** `maxQuantityPerOrder` (domyślnie 10) sprawdzamy na serwerze w akcjach koszyka i w `createOrder`. Przy limicie pole ilości pokazuje „Większa ilość? Napisz do nas” z linkiem do `/na-zamowienie`.
- **Wstrzymanie:** nie można dodać takiego produktu do koszyka. Gdy jest już w koszyku, pozycja pokazuje „Chwilowo niedostępny” i blokuje przejście do kasy do czasu usunięcia.
- Przełączenie dostępności albo wstrzymania jest jednym kliknięciem w liście produktów, zapisuje się w `AuditLog` i rewaliduje strony produktu.

### Cena efektywna i Omnibus

`PriceHistory` to ciągła oś czasu ceny, którą klient faktycznie widzi. Zakresy się nie nakładają i mają źródło (`BASE`, `PRODUCT_SALE`, `AUTO_PROMOTION`).

- Zapis ceny, promocji produktu albo `AutoPromotion` typu `SCHEDULED_SALE` wywołuje `rebuildPriceTimeline(productId)`. Funkcja przelicza tylko zakresy od teraz w przyszłość, a przeszłość zostaje nietknięta. Promocja zaplanowana na 20–30.11 ma więc w historii prawdziwe daty, a nie datę edycji.
- Gdy produkt jest objęty kilkoma promocjami, wygrywa najniższa cena. Promocje się nie sumują.
- **Promocja zaplanowana (`SCHEDULED_SALE`, Etap 12a)** to procent (1–90) od zwykłej ceny, dla całego sklepu albo wybranych kategorii i produktów. Cena promocyjna z formularza produktu bierze udział w tym samym wyborze: obowiązuje niższa z nich. Przy równych cenach pierwszeństwo ma cena z produktu, a potem mniejsze `id`, więc ponowne przeliczenie daje tę samą oś. Cena nigdy nie spada poniżej 1 grosza. Szkic nie ma historii do pierwszej publikacji, a produkty ukryte i usunięte są przeliczane razem z widocznymi.
- **Jedna obniżka czy dwie:** obniżka trwa nieprzerwanie tylko w ramach tej samej promocji i dopóki cena nie rośnie (promocja pogłębiona z −10% na −20% dalej porównuje się z ceną sprzed startu). Inna promocja zaraz po pierwszej albo podniesiona cena promocyjna to nowa obniżka, porównywana z 30 dniami przed nią, więc także z wcześniejszą ceną promocyjną (`findReductionStart()`).
- **Wcześniejsze zakończenie:** wyłączenie promocji przywraca ceny od razu, a historia zostaje z prawdziwymi datami. Ponowne włączenie to nowa obniżka od tej chwili.
- **Blokady:** cena zależy od produktu i od promocji, które zapisują się osobno. Zapis promocji bierze `pg_advisory_xact_lock('promotions')`, a zapis produktu, zmiana jego kategorii i usunięcie kategorii tę samą blokadę współdzieloną, zawsze przed blokadą wierszy. Dzięki temu żaden produkt nie zostaje z ceną policzoną ze starej promocji.
- `getEffectivePrice(productId, now)` to jedyne źródło ceny dla sklepu, koszyka, kasy i JSON-LD.
- `lowestPrice30d(productId, reductionStart)` zwraca najniższą cenę efektywną z zakresów nachodzących na 30 dni przed początkiem obniżki. Produkt krócej w sprzedaży: najniższa cena od początku sprzedaży.
- Kody rabatowe i rabat na zestaw nie trafiają do historii. Ocena kodów pod kątem Omnibusa jest w `docs/LEGAL-TODO.md`.

### Rabaty i koszyk

1. **Jeden kod na zamówienie.** Kod nie obniża pozycji, które są już w promocji (cena promocyjna, `SCHEDULED_SALE`, zestaw). Kod `FREE_SHIPPING` działa niezależnie od promocji na produktach.
2. `minCartGross` porównujemy z sumą pozycji po cenach efektywnych i po rabatach na zestaw, przed kodem.
3. **Próg darmowej dostawy liczymy po rabacie:** `itemsGross - discountGross >= próg`. Próg jest w `StoreSetting` pod kluczem `freeShippingThresholdGross` (grosze, ustawiany w panelu wysyłki).
4. Limity kodu sprawdzamy w transakcji: warunkowy `updateMany` na `usedCount` i wiersz w `DiscountRedemption`. Anulowanie zamówienia zwalnia użycie. Limit na klienta i `firstOrderOnly` sprawdzamy po `userId` albo `emailHmac` (HMAC-SHA-256 z kluczem `ENCRYPTION_KEY`).

**Zaokrąglanie:** każdą kwotę rabatu liczoną procentowo zaokrąglamy do pełnego grosza matematycznie (half-up: 0,5 gr w górę), a nie zawsze w dół. Ta sama zasada obowiązuje przy rozbijaniu rabatu na pozycje i na fakturach. Rabat procentowy liczymy raz, od sumy objętych pozycji.

**Rabat na zestaw (`BUNDLE`, Etap 12a, `src/lib/pricing/bundles.ts`):** `calculateCart()` przyjmuje listę promocji koszyka i stosuje je przed kodem.
- Zestaw ma od 2 do 6 pozycji, każda to produkt albo kategoria („dowolny produkt z niej”). Komplet to po jednej sztuce każdej pozycji, a rabat obejmuje tyle kompletów, ile mieści koszyk.
- Jedna sztuka wchodzi tylko do jednego zestawu. Produkty z obniżoną ceną i wstrzymane się nie liczą. Z kategorii bierzemy najdroższe sztuki, na korzyść klienta.
- Przy kilku zestawach pierwszy jest ten z wyższym procentem, potem mniejsze `id`, więc ten sam koszyk zawsze kosztuje tyle samo.
- Procent liczymy raz, od sumy wszystkich sztuk w kompletach, i rozbijamy przez `allocateDiscount()`.
- **Zestaw i kod** mogą być w jednym zamówieniu, ale kod pomija całe pozycje, z których choć jedna sztuka jest w zestawie. `FREE_SHIPPING` działa zawsze.
- Zamówienie zapisuje nazwę i kwotę każdego zestawu (`Order.promotionDiscounts`), więc późniejsza zmiana promocji nie zmienia historii. Sklep, e-mail i panel pokazują osobne wiersze (`readOrderDiscounts()`).
- **Zwrot części zestawu:** klient dostaje udział zwróconych sztuk w `lineTotalGross`, a rabat na zatrzymane sztuki zostaje (`docs/LEGAL-TODO.md`).

**Koszyk gościa:** losowy token 256-bitowy w ciasteczku `__Host-cart` (`httpOnly`, `Secure`, `SameSite=Lax`), a w bazie tylko jego hash SHA-256 w `Cart.tokenHash`. Koszyk i ciasteczko żyją 30 dni od ostatniej zmiany. Tylko serwer deweloperski używa nazwy `cart` bez `Secure`, żeby koszyk działał na iPhonie przez `http://192.168.x.x` (README). Koszyk nie zapisuje cen: każdy odczyt liczy je od nowa przez `calculateCart()`. Produkt ukryty albo usunięty znika z koszyka z komunikatem, a wstrzymany zostaje i blokuje kasę.

**Limity kodów rabatowych:** 10 prób na 15 minut na koszyk i 30 na adres IP, licznik w tabeli `RateLimit` (`src/lib/rate-limit.ts`). Adres IP zapisujemy tylko jako HMAC. Za proxy (Caddy) liczy się ostatni wpis `X-Forwarded-For`.

**Rozbicie rabatu:** `allocateDiscount()` dzieli rabat proporcjonalnie na objęte nim pozycje metodą największej reszty, więc suma `lineDiscountGross` zawsze równa się `discountGross`. Faktura i częściowy zwrot biorą kwoty z pozycji. Koszt dostawy ma własną stawkę `shippingVatRate`.

### Złożenie zamówienia (`createOrder`, w jednej transakcji)

1. Przelicz koszyk na serwerze: ceny efektywne, promocje, kod rabatowy i dostawa. Kwot z klienta nie używamy.
2. Sprawdź każdą pozycję: produkt aktywny, bez `salesPaused`, ilość nie większa niż `maxQuantityPerOrder`. Naruszenie odrzuca zamówienie czytelnym komunikatem.
3. Zapisz `Order` ze snapshotem pozycji, rozbiciem rabatu, czasem wysyłki, `OrderEvent(CREATED)`, zgodami (`Consent`) i użyciem kodu.
4. Wygeneruj losowy token dostępu (256 bitów). W bazie zapisz jego hash (do wyszukiwania), kopię zaszyfrowaną AES-256-GCM kluczem `ENCRYPTION_KEY` (do linków w późniejszych e-mailach) i wygaśnięcie (90 dni). Zadanie `retention` kasuje zaszyfrowaną kopię po wygaśnięciu. Klient dostaje adres `/zamowienie/[token]`.
5. Po transakcji rozpocznij płatność i ustaw `AWAITING_PAYMENT`. Płatność online i BLIK: `PaymentProvider.registerPayment()`, potem przekierowanie albo (BLIK) ekran oczekiwania na potwierdzenie w aplikacji banku; kodu BLIK nie zapisujemy ani nie logujemy. Przelew tradycyjny nie idzie przez operatora: klient dostaje dane do przelewu. Nieudany start płatności zostawia `NEW` z możliwością ponowienia.
6. Wyślij e-mail z potwierdzeniem i czasem wysyłki.

**Termin płatności:** przelew tradycyjny 3 dni, płatność online i BLIK 30 minut (`paymentDeadlineAt`). Zadanie cykliczne anuluje nieopłacone zamówienie, zwalnia kod i wysyła e-mail.

### `markOrderPaid()` – wspólna ścieżka dla webhooka i panelu

Webhook operatora płatności i ręczne potwierdzenie przelewu w panelu wołają tę samą funkcję, więc faktura i e-maile działają identycznie. W transakcji:

1. Idempotencja: jeśli płatność ma już `SUCCEEDED`, zakończ bez skutków ubocznych.
2. Sprawdź kwotę i walutę z zamówieniem. Niezgodność: bez zmiany statusu, wpis w logu i alert.
3. Ustaw `Payment=SUCCEEDED`, `paidAt` i status `PAID`.
4. **Spóźniona płatność:** zamówienie anulowane po terminie mogło jednak zostać opłacone. Płatności nie wolno odrzucić ani zgubić, więc `CANCELLED` wraca do `PAID`. Do tego przywrócenie użycia kodu rabatowego (także ponad limit), `OrderEvent` i e-mail do admina (`ADMIN_NOTIFY_EMAIL`).

Po zatwierdzeniu transakcji: faktura (jeśli `wantsInvoice`) i e-mail „Opłacone”. Wysyłki są idempotentne, a nieudane ponawia zadanie cykliczne.

### E-maile zamówień

- Szablony to komponenty React renderowane przez `@react-email/render` (HTML i wersja tekstowa) z własnymi prostymi komponentami tabelowymi w `src/lib/email/components.tsx`. Kolory są wartościami jasnego motywu z `design/tokens.css` (test pilnuje zgodności), bo klienci poczty nie obsługują zmiennych CSS. Wysyłka przez Nodemailer (SMTP), w development do Mailpit (`docker compose up -d mailpit`, podgląd `http://localhost:8025`), w testach przez transport JSON bez wysyłania.
- Rodzaje: potwierdzenie zamówienia, „Opłacone”, „W realizacji” (tylko gdy zamówienie ma produkt `MADE_TO_ORDER`), „Anulowane” (bez podania powodu), „Wysłane” (numer i link śledzenia, podłączany w Etapie 9) oraz alerty dla `ADMIN_NOTIFY_EMAIL` (spóźniona płatność, niezgodna kwota, podwójna płatność). Alerty admina zawierają tylko numer zamówienia, a alert o dodatkowej paczce także jej numer u brokera.
- **Dokumenty w potwierdzeniu zamówienia (Etap 14c):** `loadOrderDocuments()` (`src/lib/legal/order-documents.ts`) wybiera regulamin w wersji `Order.termsVersion`, dokument „Zwroty” obowiązujący w chwili zamówienia i wzór odstąpienia z danymi sprzedawcy. Są w treści wiadomości, pod podsumowaniem, więc klient może je zachować. Brakujący dokument jest pomijany (w logu tylko id zamówienia), a e-mail i tak wychodzi. Szablon `2026-11-draft` nigdy nie jest wysyłany.
- Każdy e-mail ma wiersz w `Notification` unikalny po (`orderId`, `kind`). Nadawca przejmuje wiersz warunkową zmianą statusu na `SENDING`, więc równoległe próby i ponowienia nigdy nie wyślą drugiej kopii. Treść nie jest zapisywana: każda próba renderuje ją od nowa, a link do zamówienia powstaje z zaszyfrowanego tokenu. `lastError` zawiera tylko techniczną przyczynę.
- Potwierdzenie zamówienia idzie po wysłaniu odpowiedzi (`after()`), więc wolny serwer SMTP nie opóźnia kasy. Nieudane i zawieszone wysyłki ponawia `retry-post-payment` (maks. 6 prób).
- **Do właściciela (Etap 14d):** `ADMIN_NEW_ORDER` wchodzi do kolejki w transakcji, która składa zamówienie z przelewem (`createOrder()`) albo opłaca zamówienie online (`markOrderPaid()`), więc powtórzony webhook nie wyśle drugiego. Wyłącza go `StoreSetting` `newOrderEmails`. Spóźniona płatność ma własny e-mail. `ADMIN_PARCEL_RETURNED` i `ADMIN_PARCEL_STUCK` też idą raz na paczkę. Treść to numer, kwota i link do panelu.
- **Zmieniony adres klienta:** `queueForNewAddress()` wysyła ponownie to, co poszło na stary adres (klucz z dopiskiem poprawki, `src/lib/notifications/keys.ts`), poza „Anulowane” i „Wysłane”.

### Kasa i strona zamówienia

- `/kasa` to Server Component z wyspą formularza (React Hook Form + ten sam schemat Zod co serwer). Metody dostawy to część wspólna aktywnych `ShippingMethod` i `ShippingProvider.listMethods()`. Paczkomat wybiera się w dialogu z wyszukiwarką (`/api/pickup-points`, limit zapytań). Jeśli moduł przewoźnika udostępnia mapę (`pickupPointMap()`), obok wyszukiwarki pojawia się przycisk „Wybierz na mapie”: przycisk główny to mapa, a lista zostaje drugim sposobem wyboru.
- **Awaria operatora (Etap 14c):** kasa pyta brokera przez `src/lib/shipping/checkout-shipping.ts`, każde pytanie najwyżej 5 s. Bez odpowiedzi kurierzy zostają w sprzedaży, bo cena i adres są po naszej stronie, a paczkomat jest niedostępny: niesprawdzonego punktu sklep nie przyjmuje (`pickup_points_unavailable`, koszyk zostaje). Nieskonfigurowany operator płatności znika z listy. Gdy płatność nie ruszy po zapisaniu zamówienia, klient trafia na stronę zamówienia z „Zapłać ponownie”, więc nie składa drugiego.
- Na telefonie przycisk „Zamawiam i płacę” jest w pasku przyklejonym do dołu z odstępem `env(safe-area-inset-bottom)`. Pasek chowa się, gdy pole tekstowe ma fokus, bo klawiatura iOS przesuwa elementy `fixed`.
- `/zamowienie/[token]` renderuje się dynamicznie, ma `noindex` oraz nagłówki `Referrer-Policy: no-referrer` i `X-Robots-Tag` (`next.config.ts`). Pokazuje status, dane do przelewu albo oczekiwanie na BLIK (strona sama się odświeża) oraz „Zapłać ponownie” (`retryPayment` po tokenie, z limitem prób).
- **Nieopłacone zamówienie online:** kasa tuż przed przejściem do operatora wywołuje `POST /api/orders/pending` (tylko z tej samej domeny, token sprawdzany jak link), który zapisuje token dostępu w ciasteczku `__Host-pending-order` (httpOnly, Secure, SameSite=Lax, 24 h; w development `pending-order` bez Secure, jak koszyk). Koszyk i kasa pokazują wtedy baner „Masz nieopłacone zamówienie nr N” z linkiem do zamówienia, dopóki ma ono status `AWAITING_PAYMENT` przed terminem płatności. Token przechodzi tę samą kontrolę co link (format, hash, porównanie w stałym czasie, wygaśnięcie). Gdy baner nie jest już potrzebny, strona usuwa ciasteczko akcją serwerową. Przekierowanie do operatora robi `location.replace()`, więc kasa nie zostaje w historii, a „wstecz” prowadzi do koszyka z banerem. Ciasteczka nie ustawia akcja `placeOrder`, bo zmiana ciasteczek w akcji serwerowej odświeża kasę, a ta przekierowuje pusty koszyk do `/koszyk`. W WebKit to przekierowanie wygrywało z przejściem do operatora.
- **Akcje klienta na zamówieniu (Etap 14c):** `authorizeOrder()` (`src/lib/orders/authorize-order.ts`) sprawdza właściciela z sesji albo token gościa i liczy limity; korzystają z niego zgłoszenia i `cancelOrderAction`. Anulowanie to ten sam `cancelOrder()` co w panelu: najpierw pytanie do operatora, a spóźniona płatność przywraca zamówienie przez `markOrderPaid()`. Aktor `customer` może tylko anulować nieopłacone zamówienie.
- **Link do zamówienia ponownie (Etap 14c):** `requestOrderLinkAction` odpowiada zawsze tak samo, a szukanie i wysyłka dzieją się po odpowiedzi (`after()`). `sendOrderLink()` wysyła obecny token na adres z zamówienia. Nowy token powstaje dopiero po wygaśnięciu starego, więc wcześniejsze linki działają. Nieudanej wysyłki sklep nie ponawia: gość może poprosić jeszcze raz.
- Adres powiadomień operatora to `NEXT_PUBLIC_SITE_URL`, chyba że ustawiono `PAYMENT_NOTIFY_BASE_URL` (tunel do sandboxa przy pracy lokalnej, bezpośredni port aplikacji w Playwrighcie).

**Webhook płatności** (`/api/webhooks/payments/[provider]`): `PaymentProvider.verifyWebhook()` sprawdza podpis i potwierdza transakcję u operatora (np. `transaction/verify` w P24). Zły podpis daje 400. Event już zapisany w `WebhookEvent` kończy się 200 bez skutków. W przeciwnym razie trasa woła `markOrderPaid()` (albo `markPaymentFailed()`) i dopiero po sukcesie zapisuje `WebhookEvent`. Powiadomienie o płatności, której jeszcze nie ma w bazie, dostaje 409, żeby operator je ponowił.
- **Gdy powiadomienie nie dotrze:** opcjonalne `PaymentProvider.getPaymentStatus()` (w P24 `transaction/by/sessionId`, a dla statusu 1 albo 2 także `transaction/verify`) wywołują zadanie `reconcile-payments`, `expire-unpaid-orders` przed anulowaniem i strona zamówienia (najwyżej raz na 15 s na zamówienie, limit w `RateLimit`). Opłacenie idzie tylko przez `markOrderPaid()`. Zdarzenie zapisuje się w `WebhookEvent` pod tym samym id co powiadomienie (`payment:<orderId P24>`), więc powiadomienie, cron i strona razem dają jedno opłacenie.

### Dostawcy płatności i wysyłki

**Wybrani dostawcy:** płatności **Przelewy24** (moduł `src/lib/integrations/p24`, Etap 7), wysyłki **Furgonetka** (`src/lib/integrations/furgonetka`, Etap 9), faktury **Fakturownia** (`src/lib/integrations/fakturownia`, Etap 13). Dostęp do API opisują `docs/PRZELEWY24.md`, `docs/FURGONETKA.md` i `docs/FAKTUROWNIA.md`. Faktury mają własny interfejs `InvoiceProvider` (sekcja „Faktury”). Kasa, `createOrder`, webhooki, zwroty i panel admina znają tylko dwa interfejsy poniżej, więc każdy dostawca to moduł, który je implementuje, bez zmian w kasie. Do czasu kluczy sandbox działa mock.

**Zasady wspólne:**

- Typy są w `src/lib/payments/types.ts` i `src/lib/shipping/types.ts`. Moduł operatora mapuje swoje statusy i błędy na te typy, a odpowiedzi API waliduje przez Zod. Kwoty zawsze w groszach i w PLN.
- `getPaymentProvider()` i `getShippingProvider()` w `registry.ts` wybierają implementację ze zmiennych `PAYMENT_PROVIDER` (`mock`, `p24`) i `SHIPPING_PROVIDER` (`mock`, `furgonetka`), domyślnie `mock`. Produkcja odmawia startu z `mock` (`src/instrumentation.ts`). Wyjątek to lokalny Playwright z `E2E_MOCK_PROVIDERS=1`, który testuje build produkcyjny. Przelew tradycyjny zapisuje się jako `Payment.provider = "manual"`. Sekrety operatora są tylko w zmiennych środowiskowych.
- Każdy moduł przechodzi wspólny test kontraktu (`tests/unit/contracts/`): mock na bieżąco, prawdziwy moduł na nagranych odpowiedziach sandboxa.
- Webhooki trafiają do `/api/webhooks/payments/[provider]` i `/api/webhooks/shipping/[provider]`. Trasa bierze surowe body, wywołuje `verifyWebhook()` modułu i dopiero na jego wyniku robi idempotencję (`WebhookEvent` z `provider` i `eventId`) oraz zmiany w bazie. Moduł nie dotyka bazy.
- Do dostawcy nie trafia więcej danych osobowych, niż potrzebuje do wykonania usługi, a kod BLIK nigdy nie jest zapisywany ani logowany.

**`PaymentProvider`:**

```ts
type PaymentMethod = "ONLINE" | "BLIK" | "BANK_TRANSFER" | "COD";

interface PaymentProvider {
  readonly id: string;                                    // "mock", "p24", "payu", "tpay"
  readonly supportedMethods: readonly PaymentMethod[];    // przelew tradycyjny obsługuje sklep, nie operator
  registerPayment(input: {
    orderId: string; orderNumber: number; amountGross: number; currency: "PLN";
    method: "ONLINE" | "BLIK"; blikCode?: string;          // tylko w pamięci
    customer: { email: string; name: string };
    description: string; returnUrl: string; notifyUrl: string;
  }): Promise<
    | { kind: "redirect"; externalId: string; redirectUrl: string }
    | { kind: "pending"; externalId: string }              // BLIK level 0: czekamy na webhook
    | { kind: "failed"; reason: "declined" | "invalid_blik" | "provider_error" }
  >;
  verifyWebhook(request: { headers: Headers; rawBody: string }): Promise<
    | { kind: "payment"; eventId: string; externalId: string; status: "succeeded" | "failed";
        amountGross: number; currency: string }
    | { kind: "refund"; eventId: string; externalRefundId: string; status: "succeeded" | "failed" }
    | { kind: "ignored" }
    | { kind: "invalid" }                                  // zły podpis: trasa zwraca 400 i nic nie zmienia
  >;
  refund(input: {
    paymentExternalId: string; refundId: string; amountGross: number; reason?: string;
  }): Promise<{ externalRefundId: string; status: "pending" | "succeeded" | "failed" }>;
}
```

- `verifyWebhook()` obejmuje także potwierdzenie transakcji u operatora, jeśli jego API tego wymaga (np. `transaction/verify` w P24).
- **Przelewy24** (`src/lib/integrations/p24`, Etap 7): na start tylko płatność online z przekierowaniem (BLIK na stronie P24). BLIK z kodem w kasie czeka na potwierdzenie usługi (`docs/PRZELEWY24.md`, krok 4) i będzie wymagał przekazania IP i User-Agent klienta (`additional.PSU`). Podpis jest w body (`sign`), a nie w nagłówku. P24 nie zgłasza nieudanych płatności, więc strona zamówienia po minucie oczekiwania pokazuje „Zapłać ponownie”. Kwotę zwrotu z pozycji zamówienia liczy `calculateRefund()` (`src/lib/orders/refund-amount.ts`).
- `refundId` to nasz `Refund.id`, który operator dostaje jako klucz idempotencji, więc ponowione żądanie nie zwraca pieniędzy drugi raz.
- **Mock:** `registerPayment()` przekierowuje na stronę symulacji `/dev/platnosc/[externalId]`, dostępną tylko w development i testach. Link jest podpisany, więc strona nie wyśle webhooka pod inny adres ani z inną kwotą, niż podał sklep. Przyciski „Płatność udana”, „Płatność odrzucona” i „Udana, ale z inną kwotą” wysyłają webhook podpisany HMAC kluczem `MOCK_PAYMENT_SECRET`, więc płatność przechodzi pełną ścieżkę: `verifyWebhook()`, `WebhookEvent`, `markOrderPaid()`. BLIK w mocku: kod `777123` daje `pending`, a po ok. 2 s mock sam wysyła webhook sukcesu (w testach wyłączone). Każdy inny kod jest odrzucany. Zwrot od razu kończy się sukcesem.

**`ShippingProvider`:**

```ts
interface ShippingProvider {
  readonly id: string;                                    // "mock", "furgonetka", "apaczka", "inpost"
  listMethods(): Promise<readonly {
    carrier: ShippingCarrier;                             // INPOST_LOCKER, INPOST_COURIER, DPD…
    needsPickupPoint: boolean;
  }[]>;
  quote(input: { carrier: ShippingCarrier; parcel: Parcel }): Promise<{ costGross: number } | null>;
  findPickupPoints(input: { carrier: ShippingCarrier; query: string; limit?: number }): Promise<PickupPoint[]>;
  getPickupPoint(input: { carrier: ShippingCarrier; pointId: string }): Promise<PickupPoint | null>;
  createShipment(input: {
    orderId: string; orderNumber: number; carrier: ShippingCarrier; parcel: Parcel;
    receiver: { name: string; email: string; phone: string; address?: PostalAddress };
    pickupPointId?: string; reference: string;            // reference: numer zamówienia, klucz idempotencji
  }): Promise<{ externalId: string; trackingNumber: string | null; trackingUrl: string | null }>;
  getLabel(input: { externalId: string }): Promise<{ contentType: "application/pdf"; data: Uint8Array }>;
  getTracking(input: { externalId: string }): Promise<{
    status: ShipmentStatus; trackingNumber: string | null; trackingUrl: string | null;
  }>;
  verifyWebhook?(request: { headers: Headers; rawBody: string }): Promise<
    | { kind: "status"; eventId: string; externalId: string; status: ShipmentStatus }
    | { kind: "ignored" }
    | { kind: "invalid" }
  >;
}

type Parcel = { size: ParcelSize; weightGrams: number };  // gabaryt największego produktu, waga z sumy
type PickupPoint = { id: string; name: string; address: PostalAddress; openingHours?: string };
```

- **Cena dla klienta** pochodzi z `ShippingMethod` (ustawienia admina, z progiem darmowej dostawy), a nie z operatora. `quote()` zwraca koszt sklepu u brokera, pokazywany w panelu admina, i może zwrócić `null`, gdy operator go nie podaje.
- `listMethods()` mówi, które usługi z `ShippingMethod` dany operator obsługuje. Kasa pokazuje tylko metody aktywne w panelu **i** obsługiwane. Sklep nie ma odbioru osobistego, więc każda metoda dostawy idzie przez operatora.
- `getPickupPoint()` sprawdza na serwerze punkt wybrany w kasie, a do zamówienia trafia jego snapshot (`Order.pickupPoint`). Mapę wyboru punktu opisuje opcjonalne `pickupPointMap()`, które zwraca serializowalną konfigurację (`{ kind, apiKey, sandbox }`) albo `null`. Kasa czyta ją na serwerze przy każdym żądaniu, więc włączenie mapy nie wymaga nowego builda, a komponent kliencki wybiera według `kind` (Furgonetka: `FurgonetkaPointMap`). Skrypt mapy ładuje się dopiero po kliknięciu. Mapa zwraca tylko kod punktu, więc klient sprawdza go na serwerze (`/api/pickup-points?id=…`, `getPickupPoint()`) i dopiero wtedy pokazuje adres. Furgonetka udostępnia mapę tylko z `NEXT_PUBLIC_FURGONETKA_MAP_KEY`. Mock nie udostępnia jej poza testami e2e (`E2E_MOCK_PICKUP_MAP=1`, z atrapą skryptu w Playwrighcie).
- `verifyWebhook` jest opcjonalny: operator bez webhooków obsługuje śledzenie przez zadanie cykliczne wołające `getTracking()`.
- **Mock:** stała lista kilku fikcyjnych punktów, przesyłka z numerem `MOCK…`, etykieta jako jednostronicowy PDF-atrapa i statusy przełączane w development z panelu admina.

### Faktury (Etap 13)

Moduł `src/lib/invoices` zna tylko `InvoiceProvider` (`types.ts`): `issue`, `find`, `get`, `sendToKsef`, `getPdf`. Wybiera go `INVOICE_PROVIDER`: `fakturownia` albo `mock`. Inaczej niż przy płatnościach i wysyłce brak dostawcy jest dozwolony: produkcja startuje i nie wystawia faktur. Szczegóły i zasady: `docs/FAKTUROWNIA.md`.

- `queue.ts` dopisuje wiersze `Invoice` w transakcji płatności (`markOrderPaid()`) i zwrotu (`completeRefund()`), pod blokadą zamówienia.
- `issue.ts` to jedyna ścieżka wystawiania: po odpowiedzi (`after()`), z panelu i z `retry-post-payment`. Dzierżawa wiersza, wywołanie poza transakcją, zapis tylko przez próbę, która nadal obowiązuje (`attempts`).
- `refresh.ts` czyta stan dokumentu (KSeF, poprawiona kwota), a `isFinal()` / `finalInvoiceWhere` mówią, co wolno pokazać klientowi i na czym może stanąć korekta.
- PDF: `POST /api/invoices/pdf` (właściciel z sesji albo token zamówienia, w treści żądania) i `POST /api/admin/invoices/[id]/pdf` (z wpisem w `AuditLog`). Plik zawsze pochodzi od dostawcy.
- Dane nabywcy można zmienić w „Wystaw fakturę” tylko, dopóki dostawca na pewno ich nie widział (`requestedAt` puste).

### Mapa statusów (`src/lib/orders/status.ts`)

| Z | Do |
|---|---|
| `NEW` | `AWAITING_PAYMENT`, `CANCELLED` |
| `AWAITING_PAYMENT` | `PAID`, `CANCELLED` |
| `PAID` | `IN_PROGRESS`, `SHIPPED`, `REFUNDED` |
| `IN_PROGRESS` | `SHIPPED`, `REFUNDED` |
| `SHIPPED` | `DELIVERED`, `REFUNDED` |
| `DELIVERED` | `REFUNDED` |
| `CANCELLED` | `PAID` (tylko system, spóźniona płatność) |
| `REFUNDED` | brak |

Opłaconego zamówienia nie anulujemy, tylko zwracamy pieniądze. Częściowy zwrot nie zmienia statusu zamówienia: ustawia `Payment=PARTIALLY_REFUNDED` i tworzy `Refund`. Zakończony zwrot kolejkuje fakturę korygującą (`completeRefund()` → `queueCorrections()`).

**„Do wydrukowania” (pulpit admina):** suma `quantity` z `OrderItem` per produkt dla zamówień `PAID` i `IN_PROGRESS`, czyli opłaconych i niewysłanych, bez sztuk już zwróconych. KPI pokazuje łączną liczbę sztuk, a lista rozbicie na produkty. Grupujemy po `sku` ze snapshotu, żeby usunięty produkt nie znikał z listy.

**Panel admina (Etap 10a):** trasy w `src/app/admin/(panel)` z layoutem z bocznym menu (`src/components/admin`, na telefonie szuflada), a `/admin/zabezpieczenia` ma własny prosty layout, bo admin bez 2FA nie widzi menu. Teksty są w `src/content/pl/admin.ts`; pozycje menu z późniejszych etapów mają `ready: false` i nie są linkami. Licznik przy „Zamówienia” to liczba zamówień `PAID`.
- **Pulpit** (`src/lib/admin/dashboard.ts`, obliczenia w `dashboard-stats.ts`): sprzedaż liczona jak w raportach (niżej), z 30 dni i z porównaniem do poprzednich 30; średni koszyk to wpłaty na zamówienie, przed zwrotami. Wykres 14 dni liczy dni kalendarzowe w strefie Europe/Warsaw i jest rysowany w CSS, z tabelą dla czytników ekranu; dzień na minusie ma słupek pod linią zera. „Przelewy do potwierdzenia” to zamówienia `AWAITING_PAYMENT` z płatnością `manual`.
- **Zanim otworzysz sklep (Etap 14d):** `src/lib/admin/launch-checklist.ts` czyta stan jednym zestawem zapytań, a czysta `toLaunchChecklist()` zamienia go na pozycje. Nic nie jest zapisywane ani odhaczane ręcznie. Dane przykładowe rozpoznaje `sample-data.ts` przez porównanie z `prisma/seed-data.ts`, więc produkt z własnym opisem przestaje być przykładowy. Pozycje opcjonalne nie trzymają karty na pulpicie.
- **Akcje admina:** `runAdminAction()` (`src/lib/admin/action.ts`) sprawdza admina, limit i Zod, a handler dostaje `actorId`, etykietę `admin:<id>` do `OrderEvent` i IP do `AuditLog`. `recordAudit()` (`src/lib/admin/audit.ts`) przyjmuje transakcję zmiany, więc wpis powstaje razem z nią albo wcale.

- **Zamówienia (Etap 10b-1):** `/admin/zamowienia` i `/admin/zamowienia/[numer]`, od `xl` lista i szczegóły obok siebie. W adresie są tylko `status` i `strona` (`src/lib/admin/order-paths.ts`), a fraza wyszukiwania idzie przez akcję `searchOrders()`, bo może być nazwiskiem albo e-mailem. Tabela jest zwykłym `<table>` bez TanStack Table: sortowanie i strony robi serwer (decyzja właściciela, 26.12.2026). Zmiana notatki zapisuje w `OrderEvent` i `AuditLog` tylko sam fakt, bez treści, a `anonymizeOrder()` usuwa notatkę razem z danymi klienta. `POST /api/admin/orders/export` zwraca CSV otwartej zakładki (średnik, BOM, bez telefonu i adresu) po sprawdzeniu pochodzenia żądania i wpisie w `AuditLog`.

- **Akcje na zamówieniu (Etap 10b-2):** `src/lib/admin/order-change-actions.ts` woła funkcje domenowe, a każda zapisuje `AuditLog` w transakcji zmiany. Operatora i brokera pytamy zawsze poza transakcją, a status czytamy potem ponownie pod blokadą wiersza. Po każdej akcji, także odrzuconej, `revalidatePath("/admin", "layout")` odświeża zamówienie, listę i liczniki w menu. O przyciskach decyduje `availableOrderActions()`, więc zamiast listy „Zmień status” z ekranu 21 są przyciski z dialogami.
  - `startOrderProgress()` (`PAID` → `IN_PROGRESS`) i `markOrderDelivered()` (`SHIPPED` → `DELIVERED`, bez e-maila) są w `src/lib/orders/progress.ts`. `SHIPPED` powstaje tylko przez `shipOrder()` albo `recordManualShipment()`. Do brokera idzie naraz jedno zapytanie na zamówienie, pod dzierżawą z własnym tokenem (`src/lib/shipping/shipping-lease.ts`: 2 min, odnawiana co 30 s, dopóki broker odpowiada). Zapytanie bez jasnej odpowiedzi zostawia `shippingUncertainAt`: brokera można pytać od razu ponownie (`shippingAttemptKey` zostaje ten sam, więc odda tę samą paczkę, nawet gdy w międzyczasie zmieniła się waga lub ustawienia), a ręczny numer jest odrzucany jeszcze przez 5 min. Paczka kupiona u brokera, której zamówienie nie przyjęło, trafia do historii, `AuditLog` i e-maila `ADMIN_UNRECORDED_PARCEL`.
  - `cancelOrder()` najpierw woła `reconcileOrderPayments()`. Nie anuluje, gdy płatność dotarła, gdy operator ma wpłatę z inną kwotą albo gdy nie odpowiada. Zwalnia użycie kodu i kolejkuje e-mail w tej samej transakcji; tę część dzieli z `expire-unpaid-orders` (`applyCancellation()`).
  - `confirmBankTransfer()` bierze kwotę z wiersza `Payment`, działa dla `AWAITING_PAYMENT` i `CANCELLED` i idzie przez `markOrderPaid()`.
  - `POST /api/admin/orders/[id]/label` zwraca etykietę PDF (`no-store`, tylko z panelu, 60 na 15 min, wpis w `AuditLog`).
  - „Napisz do klienta” wysyła dwa osobne e-maile: do klienta i kopię na `ADMIN_NOTIFY_EMAIL` (bez linku do zamówienia). W bazie jest tylko `MESSAGE_SENT` albo `MESSAGE_FAILED`. Limit 30 na 15 min.
  - „Nieudane e-maile” to wiersze `Notification` ze statusem `FAILED` albo zawieszone dłużej niż 2 min. E-mail „Anulowane” albo „W realizacji”, który nie pasuje już do statusu zamówienia, znika z listy i nie jest ponawiany.
  - **Popraw dane (Etap 14d):** `/admin/zamowienia/[numer]/dane`, `correctOrder()` w `src/lib/orders/correct-order.ts`. Działa przed nadaniem paczki, nie w trakcie rozmowy z brokerem ani po niepewnej odpowiedzi, a dane do faktury tylko do jej powstania. Walidacja jest wspólna z kasą, a paczkomat sprawdza broker poza transakcją. Wersja to skrót obecnych danych, więc drugi admin dostaje odmowę. Zmieniony e-mail daje nowy `emailHmac` i nowy token (stary link odpowiada 404), przenosi użycie kodu (bez ponownego sprawdzania limitu, bo zamówienie jest już sprzedane z rabatem) i zgody złożone przy zamówieniu, odpina zamówienie od konta, które dostało je tylko po adresie, i kasuje niepotwierdzony zapis na newsletter ze starego adresu. Zamówienie złożone z konta zostaje w koncie. `shipOrder()` czyta odbiorcę dopiero pod dzierżawą.
  - **Kartka do paczki:** `/admin/zamowienia/[numer]/do-paczki`, dla opłaconych, realizowanych i wysłanych, bez zwróconych sztuk, cen, telefonu i e-maila.
  - **Paczki do sprawdzenia:** `src/lib/shipping/parcel-problem.ts` liczy znacznik ze statusu i `Shipment.statusChangedAt` (5 dni bez zmiany); bez paczek wpisanych ręcznie.
  - Status przesyłki mocka można przełączać tylko przy `NODE_ENV=development` i `SHIPPING_PROVIDER=mock`; poza tym akcja odpowiada 404.

- **Zwroty pieniędzy (Etap 10c):** sekcja na zamówieniu i na zgłoszeniu (`src/components/admin/refunds`), akcje w `src/lib/admin/refund-actions.ts`, limit 30 na 15 min.
  - `createRefund()` blokuje zamówienie i jego płatności (zawsze w kolejności `Order` → `Payment` → `Refund`), liczy kwotę przez `calculateRefund()`, sprawdza, że suma zwrotów nie przekracza płatności, i zapisuje `Refund` jako `PENDING`. Dopiero po tej transakcji `submitRefund()` pyta operatora. Formularz odsyła liczbę zwrotów, którą widział (`seenRefundCount`, liczba tylko rośnie), i kwotę z przycisku (`seenAmountGross`, tylko do porównania), więc drugie kliknięcie i nieaktualna strona dostają odmowę.
  - `PENDING` bez `externalId`: operator nie potwierdził przyjęcia; `retry-post-payment` i „Ponów teraz” powtarzają wywołanie z tym samym `refundId` (dzierżawa 2 min, odstępy 2, 4, 8… min do 6 h, po 5 próbach e-mail do admina). `PENDING` z `externalId`: czekamy na powiadomienie. Odmowa po wcześniejszej próbie bez odpowiedzi jest wątpliwa: pieniądze zostają zarezerwowane, a admin dostaje e-mail i po sprawdzeniu w panelu operatora używa „Zapisz wynik ręcznie”. Zwrot bez żadnej odpowiedzi można zapisać jako nieudany dopiero po 24 godzinach i godzinę po ostatniej próbie.
  - `settleRefund()` kończy zwrot z webhooka, odpowiedzi operatora i panelu, dokładnie raz. Udany zwrot nigdy nie wraca do nieudanego, a sukces po porażce jest zapisywany i zgłaszany adminowi (`ADMIN_REFUND_PROBLEM`). Każdy inny zwrot tego zamówienia w toku dostaje wtedy `heldAt` i jeden e-mail `conflict`: sklep nie wyśle go sam, a panel ostrzega przed podwójnym zwrotem, jeśli dyspozycja mogła już trafić do operatora. Wysłanie wstrzymanego zwrotu wymaga potwierdzenia w dialogu, a serwer porównuje wstrzymanie, które admin widział (`seenHeldAt`), z obecnym.
  - **Znane okno:** `heldAt` jest sprawdzane warunkowym zapisem tuż przed wywołaniem operatora. Jeśli wiadomość o udanym pierwszym zwrocie przyjdzie później, w trakcie wywołania, nie da się go już cofnąć: oba zwroty mogą wyjść (w tym oknie sumy pilnuje już tylko operator, który odrzuca zwrot ponad pozostałą wpłatę), ale drugi jest oznaczony, a admin dostaje e-mail.
  - Webhook o nieznanym zwrocie dostaje 409, więc operator go powtórzy.
  - Zamówienie przechodzi w `REFUNDED`, gdy udane zwroty pokrywają `totalGross`. Klient dostaje e-mail `ORDER_REFUNDED` przy każdym udanym zwrocie. Gdy wszystkie sztuki są zwrócone albo w trakcie zwrotu, zamówienia nie da się realizować ani wysłać, a pełny zwrot czeka, dopóki broker nie odpowie w sprawie paczki. Przy częściowym zwrocie paczka jest liczona bez zwróconych sztuk. Dopóki zwrot części sztuk nie ma wyniku, wysyłka (broker i ręczny numer) jest zablokowana (`refund_pending`), bo nie wiadomo, co klient zatrzyma. Paczka już kupiona u brokera jest zapisywana mimo zwrotu zleconego w trakcie.
  - Przelew tradycyjny admin robi sam w banku i zapisuje z datą oraz opcjonalnym numerem albo tytułem (`transferReference`, usuwany przy anonimizacji, poza `AuditLog`).
  - Podwójna wpłata: późniejsza płatność (po `Payment.receivedAt`) wraca w całości (`overpayment`), bez zmiany statusu zamówienia.
- **Zgłoszenia zwrotów (Etap 10c):** `/admin/zwroty` i `/admin/zwroty/[numer]`, akcje w `src/lib/admin/return-actions.ts`, reguły w `src/lib/returns/decide-return.ts`. Uznanie i odrzucenie wymagają wiadomości, która idzie do klienta (`RETURN_ACCEPTED`, `RETURN_REJECTED`). Zwrot ze zgłoszenia wymaga `ACCEPTED`, braku wstrzymania i objęcia wszystkich zgłoszonych sztuk. Po wyjściu pieniędzy zgłoszenie przechodzi w `REFUNDED` („Rozliczone”); naprawę albo wymianę zamyka „Rozlicz bez zwrotu pieniędzy”.
  - Terminy (`src/lib/returns/deadline.ts`): 14 dni od dnia oświadczenia na zwrot przy odstąpieniu i 14 dni na odpowiedź na reklamację. Zwrot można wstrzymać do otrzymania towaru albo dowodu odesłania; wstrzymanych sztuk nie da się wtedy zwrócić także ze strony zamówienia. Pulpit pokazuje pięć najpilniejszych i wyróżnia te po terminie oraz do 3 dni przed nim.

**Nadanie paczki (admin):** `ShippingProvider.createShipment()` (paczkomat albo kurier, gabaryt z produktów: największy w zamówieniu), etykieta PDF z `getLabel()`, zapis `trackingNumber` i `trackingUrl`, status `SHIPPED` i e-mail z linkiem do śledzenia.

**Logowanie (Better Auth):** e-mail + hasło i Google, weryfikacja e-maila, reset hasła, plugin 2FA (TOTP) obowiązkowy dla `ADMIN`, sesja admina 8 h. Pole `role` jest polem dodatkowym z `input: false`, żeby nie dało się go ustawić przy rejestracji. Hasła hashuje argon2id z parametrami OWASP i sprawdza lista wycieków (szczegóły niżej, „Konta”). `proxy.ts` sprawdza tylko obecność i rolę sesji, a pełna autoryzacja jest w każdej akcji serwerowej.

**Konta (Better Auth 1.7, Etap 8a):** konfiguracja w `src/lib/auth/index.ts`, trasa `/api/auth/[...all]`, klient w przeglądarce `src/lib/auth/client.ts`.
- **Rejestracja:** wymaga potwierdzenia e-maila (`requireEmailVerification`, bez automatycznego logowania). Istniejący e-mail dostaje tę samą odpowiedź co nowy (syntetyczny użytkownik), a jego właściciel e-mail „ktoś próbował założyć konto” (`onExistingUserSignUp`). Zgody TERMS i PRIVACY zapisuje `databaseHooks.user.create.after`, tylko dla nowego konta.
- **Hasła:** argon2id (m=19 MiB, t=2, p=1, format PHC, `src/lib/auth/password-hash.ts`), najwyżej 4 hashe naraz w procesie, stare hashe scrypt przehaszowane przy poprawnym logowaniu. Od 10 do 128 znaków. Hook `before` sprawdza je w Have I Been Pwned (k-anonymity, fail-open z logiem bez danych) przy rejestracji, resecie i zmianie. Reset unieważnia wszystkie sesje, zmiana zawsze unieważnia pozostałe. Tokeny weryfikacji są przechowywane jako hash (`verification.storeIdentifier: "hashed"`).
- **Limity:** własne reguły w `RateLimit` (`src/lib/auth/rate-limits.ts`), z tym samym IP co kasa, dla każdego endpointu poza `/get-session`, `/ok` i `/error`. Wbudowany limiter Better Auth jest wyłączony. Nieużywane endpointy (OTP e-mailem, tokeny OAuth, zmiana e-maila, usunięcie konta) są wyłączone przez `disabledPaths`.
- **2FA admina:** wtyczka `twoFactor`. Blokada po 5 błędnych kodach na 15 min (`accountLockout`). Kody zapasowe przechowywane jako HMAC: `storeBackupCodes.encrypt` hashuje listę, a hook `before` hashuje wpisany kod. Bez „zaufanego urządzenia”. Admin bez 2FA dostaje tylko `/admin/zabezpieczenia` (`src/lib/auth/session-rules.ts`, sprawdzane w `proxy.ts` i w `requireAdmin()`). Sesja admina trwa najwyżej 8 h od zalogowania, także po odświeżeniu.
- **Sesje i urządzenia:** wiersz sesji nie ma IP, tylko ogólny opis urządzenia. „Nowe urządzenie” to przeglądarka bez naszego losowego identyfikatora w ciasteczku `__Host-device` (httpOnly, 1 rok). W bazie (`KnownDevice`) jest tylko jego HMAC. Pierwsze urządzenie konta zapamiętujemy bez e-maila, każde kolejne nieznane dostaje e-mail.
- **Po zalogowaniu:** koszyk gościa łączy się z koszykiem konta (`userId`, bez ciasteczka i bez wygaśnięcia), a zamówienia gościa z tym samym e-mailem przypinają się do konta, tylko przy potwierdzonym e-mailu.

**Panel klienta (Etap 8b):** strony `/konto` w `src/app/(shop)/konto`, logika w `src/lib/account`, teksty w `src/content/pl/account.ts`.
- Każda akcja (`src/lib/account/actions.ts`) sprawdza sesję (`authorizeUser()`), limit w `RateLimit` (`account:<cel>:user:<HMAC id>`, 60 zmian na 15 min) i Zod, a zapytania zawsze filtruje po `userId` z sesji (`src/lib/account/saved-data.ts`), więc cudze ID daje `not_found`.
- Adresy, paczkomaty i firmy: najwyżej 10 każdego rodzaju, zawsze dokładnie jeden domyślny, zapis pod blokadą wiersza użytkownika. Snapshot paczkomatu pochodzi od brokera (`getPickupPoint()`), nie z przeglądarki.
- Zamówienia: lista po 10, pasek postępu z `OrderEvent` (`src/lib/account/order-progress.ts`), „Zamów ponownie” dodaje do koszyka produkty, które da się teraz kupić, z ilością przyciętą do limitu, a pominięte wymienia z nazwy. „Pobierz fakturę” i „Pobierz korektę” pokazują tylko gotowe dokumenty.
- Kasa: zalogowany klient dostaje swoje dane i domyślne adres, paczkomat i firmę, a checkboxy „Zapisz …” zapisują je w transakcji zamówienia (bez duplikatów i ponad limit bez błędu). Newsletter zaznaczony w kasie ustawia też `User.marketingConsent`, a u gościa zaczyna potwierdzanie adresu (niżej, „Newsletter”).

**Zwroty i reklamacje (Etap 8b-2):** `src/lib/returns`, teksty w `src/content/pl/returns.ts`.
- Jeden formularz (`ReturnForm`) dla konta (`/konto/zwroty/nowy?zamowienie=N&rodzaj=odstapienie|reklamacja`) i gościa (`/zamowienie/[token]/odstapienie` i `/reklamacja`). Konto autoryzuje właściciel zamówienia z sesji, gościa token linku (ważny 90 dni; nowy link daje `/znajdz-zamowienie`).
- Reguły w `eligibility.ts` (czyste funkcje): zamówienie `PAID`–`DELIVERED`; odstąpienie do 14 dni od zdarzenia `STATUS_DELIVERED`, reklamacja do 2 lat (TODO(owner) w `docs/LEGAL-TODO.md`); przed dostarczeniem bez terminu. Suma ilości w zgłoszeniach tego samego typu (bez `REJECTED`) nie przekracza zamówionej.
- `createReturnRequest()` działa w jednej transakcji z blokadą wiersza zamówienia i w niej kolejkuje dwa wiersze `Notification` (`RETURN_RECEIVED` do klienta jako potwierdzenie na trwałym nośniku, `ADMIN_RETURN_RECEIVED`), więc potwierdzenie nie ginie, gdy wysyłka się nie uda: ponawia je `retry-post-payment`.
- **Dwa kroki odstąpienia (Etap 14c):** formularz pokazuje oświadczenie (`WithdrawalReview`), a zapisuje je dopiero „Potwierdź odstąpienie”. Strona daje formularzowi klucz (`requestKey`), z którego powstaje id zgłoszenia, więc ponowiona wysyłka zwraca zapisane zgłoszenie, a zmieniona jest odrzucana (`already_recorded`). `reportWindow()` przyjmuje też odstąpienie po 14 dniach, dopóki trwa termin reklamacji; panel oznacza je jako spóźnione (`lateWithdrawalAfter()`).
- Limity: konto 10 zgłoszeń na dobę, gość 5 na token i 20 na IP (klucze `returns:*` z HMAC). Decyzje podejmuje admin w panelu (Etap 10c, wyżej).

**Ustawienia konta (Etap 8b-2):** `/konto/ustawienia`.
- **Hasło:** formularz do `/change-password` (hasło obecne, HIBP, wylogowanie innych sesji z Etapu 8a). Konto tylko z Google ustawia hasło przez reset.
- **Zmiana e-maila:** `/change-email` Better Auth z `sendChangeEmailConfirmation`: link na obecny adres, potem link na nowy, dopiero wtedy zmiana. Hook `before` wymaga obecnego hasła od konta, które je ma, i odrzuca rolę `ADMIN`. Hook `after` na `/verify-email` po udanej zmianie (`src/lib/auth/email-change.ts`) usuwa wszystkie pozostałe sesje i wysyła „Adres został zmieniony” na stary adres. Zajęty adres dostaje tę samą odpowiedź co wolny. Powiązanie z Google zostaje, bo Better Auth szuka go po identyfikatorze konta Google, a nie po e-mailu.
- **E-mail admina** zmienia się w panelu, inną ścieżką (Etap 12b-2, niżej): link weryfikujący nowy adres tworzy w Better Auth sesję bez drugiego składnika.
- **Newsletter** (`src/lib/newsletter`, Etap 14c). Sklep nie wysyła kampanii, tylko prowadzi listę:
  - Na liście jest konto z `User.marketingConsent` (adres potwierdziła rejestracja) i gość z wierszem `NewsletterSubscriber`, który ma `confirmedAt`. Każda zmiana dopisuje `Consent` (`NEWSLETTER`, `emailHmac`, źródło `account`, `checkout`, `newsletter-confirmation`, `newsletter-link` albo `account-linked`). Wiersz gościa znika przy wypisaniu, zgody zostają.
  - Gość: kasa zapisuje wiersz bez `confirmedAt` i wysyła link `/newsletter/potwierdz/<token>` na 7 dni. Nieudany e-mail ponawia `retry-post-payment` (do 6 prób). Po zalogowaniu na ten sam potwierdzony adres `adoptGuestNewsletter()` przenosi potwierdzony zapis na konto.
  - Wypisanie: `unsubscribeUrl()` z `src/lib/newsletter/links.ts` daje stały link konta (po `userId`, więc przeżywa zmianę e-maila) albo gościa (po `emailHmac`), zaszyfrowany, więc nie widać w nim żadnego z tych identyfikatorów. Eksport listy dołącza go do każdego adresu. Otwarcie linku niczego nie zmienia, robi to przycisk.
  - Lista i eksport (Etap 14d): `src/lib/admin/newsletter.ts` łączy w jednym zapytaniu konta ze zgodą i potwierdzonych gości, bez powtórzeń tego samego adresu. `POST /api/admin/newsletter/export` działa jak eksport zamówień (`runAdminRoute()`, 20 na 15 min, `no-store`), a w `AuditLog` jest tylko liczba wierszy.
- **Opinie** (`src/lib/reviews`, Etap 17). Reguły dla klienta są w `docs/REQUIREMENTS.md`, „Opinie”.
  - Ustawienia: wiersz `StoreSetting` `reviews` z polami `enabledSince` (opinie włączone od) i `collectConsent` (pole w kasie). `enabledSince` zmienia się tylko przy włączeniu, a prośba idzie wyłącznie do zamówień, którym 7 dni od dostawy minęło później. Dlatego włączenie po miesiącach nie wysyła zaległych e-maili.
  - Zgoda: `Order.reviewEmailAgreedAt` i wpis `Consent` (`REVIEW_REQUEST`, źródło `checkout`, tylko z `orderId`). Zaznaczenie przy wyłączonym zbieraniu serwer pomija. Wycofanie czyści pole i dopisuje `granted=false`. Zaszyfrowany link (`sealForLink()`) ma `emailHmac`, a przy zamówieniu także jego id. Link z e-maila dowodzi dostępu do skrzynki, więc obejmuje wszystkie zamówienia z adresu, a link ze strony zamówienia tylko to jedno.
  - E-mail: zadanie `request-reviews`, jeden wiersz `Notification` na zamówienie (klucz unikalny), do 6 prób co godzinę. Warunki są sprawdzane przy wyborze i jeszcze raz tuż przed wysyłką. Jak przy innych e-mailach, awaria między przyjęciem wiadomości przez serwer poczty a zapisem w bazie może wysłać ją drugi raz.
  - **Cofnięcie wersji:** poprzednia wersja aplikacji nie zna nowych wartości enumów, a Prisma zgłasza błąd przy ich odczycie. Dlatego niewysłana prośba ma status `WAITING`, którego stare zadania nie wybierają, a zgoda nie ma `userId` ani `emailHmac`, więc nie trafia do starych zapytań o zgody klienta. Wysłaną prośbę mogłaby odczytać tylko poprawka danych zamówienia, a ta działa wyłącznie przed nadaniem paczki.
  - Formularz: `/zamowienie/[token]/opinia` i `/konto/opinia?zamowienie=<numer>`, ten sam `loadReviewForm()` i `submitReviewsAction()`. Zamówienie zawsze szuka token albo `userId` z sesji.
  - Moderacja: `src/lib/admin/review-actions.ts`. Zmiana wymaga statusu i czasu ostatniej decyzji, które admin widział, a potem odświeża stronę produktu. Powód to kod z listy, nie własny tekst.
  - Usunięcie danych (`eraseReviews()`): opublikowana opinia zostaje bez podpisu i `userId` („Klient sklepu”), a czekająca i odrzucona znika.
- **Sesje:** lista z ogólnym opisem urządzenia, „Wyloguj ze wszystkich urządzeń” (`/revoke-sessions`). **Google:** „Odłącz” (`/unlink-account`); Better Auth nie odłączy jedynej metody logowania.
- **Eksport:** `GET /api/konto/eksport` (`src/lib/account/export.ts`), JSON `no-store`, 5 na godzinę; bez hashy haseł, tokenów, sekretów 2FA, HMAC e-maili i notatek admina.

**Usunięcie konta (Etap 8b-2):** własny przepływ sklepu w `src/lib/account/delete-account.ts`; endpointy Better Auth `/delete-user` i `/delete-user/callback` zostają wyłączone, bo usuwają użytkownika poza naszą transakcją.
1. Prośba (`requestAccountDeletionAction`): sesja, limity (3 na godzinę na konto, 10 na IP), blokady, hasło przez `auth.api.verifyPassword` (limit prób hasła jak wszędzie), losowy token 32 bajty. W tabeli `Verification` jest tylko jego HMAC z osobnym celem (`delete-account-token`), ważny 1 h; nowa prośba unieważnia poprzedni token. E-mail z linkiem `/konto/usun?token=…`.
2. Strona `/konto/usun` niczego nie usuwa przy samym otwarciu (skrzynki pocztowe podglądają linki). Bez sesji prowadzi przez logowanie i wraca pod ten sam adres (`next` tylko jako ścieżka lokalna). Nagłówek `Referrer-Policy: no-referrer`, token nigdy nie trafia do logów aplikacji.
3. Potwierdzenie (`confirmAccountDeletionAction`, limity 10 na 15 min na konto i 30 na IP) wykonuje jedną transakcję: blokada wiersza użytkownika → zużycie tokenu (porównanie w stałym czasie, właściciel, ważność) → **ponowne sprawdzenie blokad** → anonimizacja zamówień (`anonymizeOrder()` w `src/lib/orders/anonymize.ts`) → zgody → usunięcie koszyka i wiersza `User` (sesje, konta, 2FA, urządzenia, adresy, paczkomaty i firmy kaskadowo). Błąd w dowolnym kroku niczego nie zmienia, także tokenu.
- **Blokady:** rola `ADMIN`, zamówienia `NEW`–`SHIPPED`, zgłoszenia `NEW` i `ACCEPTED`.
- **Anonimizacja zamówienia:** `userId = null`, e-mail `deleted-<orderId>@anonymized.invalid` (unikalny, domena zarezerwowana, a `mailer` odrzuca adresy `.invalid`), puste imię i telefon, bez adresu dostawy i tokenu dostępu, `anonymizedAt`. Zostają pozycje, kwoty, daty, statusy, `emailHmac` (limity kodów, przypisanie zgód) i `invoiceData` tylko przy zamówieniu z fakturą. Zamknięte zgłoszenia tracą `reason` i `adminNote`, zostają pozycje, daty i status.
- **Zgody:** wiersze `Consent` zostają bez `userId`, z `emailHmac`; do tego wpis wypisania z newslettera (`granted=false`, źródło `account-deleted`), jeśli klient był zapisany.
- **Sesje innych urządzeń:** cookie cache Better Auth jest wyłączony, więc każde sprawdzenie sesji czyta bazę i usunięte konto traci dostęp natychmiast (test integracyjny z drugą sesją). Włączenie cookie cache wymagałoby ponownej oceny tego punktu.

**Klienci w panelu (Etap 12c):** `/admin/klienci`, logika w `src/lib/admin/customers.ts` i `customer-actions.ts`.
- Lista łączy konta (`CUSTOMER`) i gości. Gość to zamówienia bez konta z tym samym `emailHmac`. W adresie i w dzienniku zastępuje go numer dowolnego jego zamówienia (`/admin/klienci/zamowienie/1052`), nigdy e-mail ani HMAC. Konta `ADMIN` nie ma na liście i nie da się go tu otworzyć, wyeksportować ani usunąć.
- **Co należy do klienta**, mówi jeden plik: `src/lib/account/customer-records.ts`. Konto z potwierdzonym e-mailem obejmuje też zamówienia i zgody z tego adresu złożone bez logowania. Konto niepotwierdzone nie, bo każdy może wpisać cudzy adres. Z tych samych reguł korzystają eksport i usunięcie w panelu klienta.
- **Eksport:** `POST /api/admin/customers/export`, ten sam JSON co w koncie klienta. **Usunięcie:** `eraseAccount()` i `eraseGuest()` z `delete-account.ts`, w jednej transakcji z wpisem w `AuditLog`, z tymi samymi blokadami co u klienta. Zamówienia są blokowane przed sprawdzeniem blokad.
- Porównanie e-maili idzie przez `emailHmac`, nie przez `mode: "insensitive"` Prismy: to `ILIKE`, w którym `_` i `%` pasują do dowolnych znaków, więc `jan_k@…` dostawał przy logowaniu zamówienia `jan.k@…`.

**Raporty (Etap 12d):** `/admin/raporty?od=…&do=…`, bez okresu w adresie ostatnie 30 dni, jak na pulpicie. Zapytania są w `src/lib/admin/sales.ts` (wspólne z pulpitem), obliczenia w `sales-figures.ts`.
- **Co jest sprzedażą**, mówi jeden plik, `sales.ts`. Zamówienie liczy się raz, całą kwotą z dostawą, w dniu wpłaty (`paidAt`), bez względu na obecny status. Nieopłacone i anulowane nie mają `paidAt`, a spóźniona wpłata liczy się w dniu, w którym przyszła. Zwrot (`Refund` `SUCCEEDED`) odejmujemy w dniu wypłaty (`settledAt`), także gdy zamówienie jest z innego okresu, więc wynik może być ujemny. Zwrot w toku, nieudany i odesłanie podwójnej wpłaty (`overpayment`) się nie liczą.
- **Raporty się zgadzają:** produkty (`OrderItem.lineTotalGross` minus pozycje zwrotów) + dostawa = sprzedaż, a kody z wierszem „Bez kodu” = sprzedaż. Strona pokazuje oba równania i zasady, a trzy zapytania czytają jeden stan bazy (`REPEATABLE READ`).
- **Kwoty ze snapshotu zamówienia**, także zanonimizowanego. Produkty grupujemy po `OrderItem.productId` (bez niego po SKU), z nazwą z najnowszego zamówienia, więc zmiana nazwy lub SKU nie dzieli produktu. Rabat z kodu to `discountGross` minus zestawy z `promotionDiscounts`, według zasad `readOrderDiscounts()`. Licznik użyć w „Promocje i kody” obejmuje też zamówienia nieopłacone, dlatego bywa wyższy.
- **Dni** są polskie i nie zależą od strefy sesji bazy. Sumuje baza (`bigint`), a `withNumbers()` pilnuje zakresu. Indeksy `Order.paidAt` i `Refund(status, settledAt)` wystarczają: na 50 000 zamówień miesiąc to ok. 10 ms, a 3 lata poniżej 0,5 s. Okres ma najwyżej 3 lata.
- **CSV:** `POST /api/admin/reports/export` (`sales` z wierszem na dzień, `products`, `codes`), bez danych osobowych, z tymi samymi zasadami co eksport zamówień; wspólne części pliku są w `src/lib/csv.ts`, a odpowiedź w `fileResponse()`.

**Zapytania „na wymiar” (Etap 12c):** formularz na `/na-zamowienie` (`src/components/inquiry`), logika w `src/lib/inquiries`, panel `/admin/zapytania` (`src/lib/admin/inquiries.ts`, `inquiry-actions.ts`).
- Formularz wysyła odpowiedzi i zdjęcia jednym żądaniem do `/api/inquiries` (Server Action przyjmuje 1 MB), więc porzucony formularz nie zostawia plików. Pole „Co chcesz przechowywać” jest opcjonalne i nie pyta o model broni.
- **Zdjęcia** (`RequestAttachment`): najpierw wiersz bez zapytania, potem plik, na końcu zapytanie, które je przejmuje. Wiersz bez zapytania to plik do usunięcia: znika od razu po usunięciu zapytania, a gdy storage nie odpowie, w zadaniu `retention`.
- Zapytanie należy do adresu e-mail (`CustomRequest.emailHmac`), nie do konta. Eksport obejmuje jego treść i listę zdjęć, a usunięcie konta albo danych gościa usuwa je razem z plikami. Kto tylko zapytał, nie jest na liście klientów: jego dane pokazuje i usuwa strona zapytania.
- Admin dostaje e-mail z samym numerem (`noticeSentAt`; nieudany ponawiamy przez dobę). Klient dostaje dopiero odpowiedź, bo wpisany adres jest niepotwierdzony i potwierdzenie pozwalałoby pisać do obcych. Odpowiedź ma wspólny limit z „Napisz do klienta” i też nie jest zapisywana.

**Logowanie Google (Better Auth 1.7):** konfiguracja po stronie Google jest w `docs/GOOGLE-LOGIN.md`, a adres zwrotny to `{BETTER_AUTH_URL}/api/auth/callback/google`. Są dwa osobne projekty Google: `3DP Shop (dev)` na koncie dewelopera, tylko z adresem localhost, i `3DP Shop` na firmowym koncie właściciela, tylko z domeną produkcyjną. Każde środowisko ma własne `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET`. Zakresy to tylko domyślne `openid`, `email` i `profile`. Google służy wyłącznie roli `CUSTOMER`; konto utworzone przez Google zawsze dostaje `CUSTOMER`.

- **Blokada `ADMIN`:** konto admina loguje się wyłącznie e-mailem, hasłem i 2FA. `databaseHooks.account.create.before` odrzuca każde konto inne niż `credential` dla użytkownika `ADMIN`, co obejmuje automatyczne i ręczne łączenie. `databaseHooks.session.create.before` odrzuca sesję `ADMIN` powstającą w `/callback/:id`, co obejmuje konto połączone z Google przed nadaniem roli. Działanie hooka sesji w tej ścieżce potwierdza test z Etapu 8.
- **Nadanie roli `ADMIN`** (także w seedzie) usuwa z konta połączone konta społecznościowe.
- **Automatyczne łączenie kont:** tylko po zweryfikowanym e-mailu po obu stronach. Google musi potwierdzić adres, a konto w sklepie musi mieć `emailVerified=true`. To domyślne działanie Better Auth (`accountLinking.requireLocalEmailVerified`, domyślnie `true`), którego nie wyłączamy, bo chroni przed przejęciem konta założonego wcześniej na cudzy adres. Nie dodajemy `google` do `trustedProviders` i nie włączamy `allowDifferentEmails`. Przy niezweryfikowanym adresie Better Auth zwraca `account_not_linked`, a strona logowania prosi o potwierdzenie e-maila.
- **Apple:** „Zaloguj się przez Apple” to opcja na później, bez implementacji w Etapie 8.

**Produkty w panelu (Etap 11b):** `/admin/produkty`, trasy i filtry w `src/lib/admin/product-paths.ts`. Cały stan listy jest w adresie, także fraza wyszukiwania (nazwa albo SKU, bez polskich znaków i wielkości liter jak w sklepie), bo inaczej niż przy zamówieniach nie jest daną osobową.
- **Szybkie zmiany** (`src/lib/admin/product-changes.ts`): widoczność, dostępność, wstrzymanie, usunięcie i przywrócenie. Akcja mówi, jaki produkt ma być („widoczny: tak”), a nie „przełącz”, więc drugie kliknięcie albo druga karta niczego nie odwraca. Zmiana i `AuditLog` idą w jednej transakcji, pod blokadą wiersza. Po akcji `updateTag("catalog")`: następne wejście do sklepu czeka na świeże dane, a lista w panelu od razu się odświeża.
- **Dostępność:** pierwsze przełączenie na „Na zamówienie” pyta o liczbę dni. Potem `leadTimeDays` zostaje także przy „Gotowy”, więc przełączenie jest jednym kliknięciem.
- **Usuwanie jest miękkie** (`deletedAt`), z „Cofnij” w komunikacie i filtrem „Usunięte” z „Przywróć”. Zamówienia mają swój snapshot, adres produktu prowadzi do kategorii, a slug i SKU zostają zajęte do czasu przywrócenia.
- **Pierwsza publikacja (`publishedAt`):** cena szkicu nie była nikomu oferowana, więc `PriceHistory` zaczyna się dopiero przy pierwszej publikacji (`startPriceHistory()`). Późniejsze ukrycie nie przerywa osi czasu.
- **Koszyk i kasa:** produkt wstrzymany blokuje kasę, a ukryty albo usunięty znika z koszyka z informacją. Kasa wysyła kwotę, którą widział klient (`shown`: suma i liczba sztuk); gdy cena zmieniła się w międzyczasie albo produkt zniknął, zamówienie nie powstaje (`total_changed`), a podsumowanie się odświeża. Kwoty dalej liczy tylko serwer.

**Formularz produktu (Etap 11b):** `/admin/produkty/nowy` i `/admin/produkty/[id]`, komponenty w `src/components/admin/products/form`, zapis w `src/lib/admin/product-save.ts`. Formularz wysyła wpisane teksty („59,99”), a przeglądarka i serwer czytają je tym samym schematem (`src/lib/validation/product-form.ts`).
- **Dwie osoby albo dwie karty:** formularz pamięta `updatedAt` produktu z chwili otwarcia. Zapis pod blokadą wiersza porównuje go z bazą i odmawia (`product_changed`), gdy ktoś zapisał produkt w międzyczasie, także szybką zmianą z listy. Każdy zapis zmienia `updatedAt`, również gdy zmieniły się same zdjęcia albo pytania.
- **Slug:** pusty powstaje z nazwy, z wolną końcówką (`-2`). Wpisany adres jest odrzucany, gdy ma go inny produkt, produkt usunięty (trzeba go przywrócić) albo przekierowanie na inną stronę; własny dawny adres można odzyskać. Zmiana sluga opublikowanego produktu woła `movePath()` (`src/lib/catalog/redirects.ts`, także dla kategorii w 11c): starsze przekierowania prowadzą od razu do nowego adresu, a nowy adres sam nigdzie nie przekierowuje, więc nie ma łańcuchów ani pętli. Szkic nie zostawia przekierowań. Wybór sluga i SKU idzie pod jedną blokadą `pg_advisory_xact_lock`.
- **Opis (rich text):** edytor Tiptap zapisuje JSON, nie HTML. `cleanRichText()` buduje go od nowa z listy dozwolonych elementów (akapit, nagłówek h3, listy, pogrubienie, kursywa, odnośnik `https`, `http`, `mailto` albo ścieżka sklepu) przed zapisem i jeszcze raz przed renderowaniem, a sklep składa z niego zwykłe elementy React (`RichTextView`). `Product.descriptionRich` trzyma ten JSON, a `description` jego czysty tekst dla wyszukiwarki, metadanych i JSON-LD. Starsze produkty mają sam tekst i wyglądają tak samo.
- **Promocja:** „Od” i „Do” to polskie dni kalendarzowe, oba włącznie (`src/lib/pricing/sale-plan.ts`). Podgląd najniższej ceny z 30 dni liczą te same funkcje, co zapis i sklep. Zakończona promocja otwiera się jako wyłączona.
- **Zdjęcia:** przesyłane po jednym, zapis przyjmuje tylko pliki, które istnieją w `MediaFile` albo już są przy produkcie. Kolejność zmienia przeciąganie (`@dnd-kit`: mysz, dotyk, klawiatura) albo przyciski; pierwsze zdjęcie jest główne.
- **GPSR (Etap 14c):** `Product.safetyWarnings` i `Product.safetyInfo` to zwykły tekst do 2000 znaków, a producent (nazwa, adres, e-mail) jest jeden dla sklepu w `StoreSetting` (`producerDetailsKey`), czytany przez `getShopDetails()`. Sklep nigdy nie bierze go sam z danych firmy: panel tylko podpowiada je przyciskiem. Danych GPSR nie ma w JSON-LD.
- **Kopia (Etap 14d):** `duplicateProduct()` (`src/lib/admin/product-copy.ts`) tworzy szkic z zapisanej wersji. Zdjęcia wskazują te same pliki, bo `isUsed()` zachowuje plik, dopóki używa go choć jeden produkt. `PriceHistory` kopii zaczyna się przy jej pierwszej publikacji. Formularz nieopublikowanej kopii ma pusty slug, więc adres powstaje z nowej nazwy.
- **Podgląd (Etap 14d):** `/admin/produkty/[id]/podglad` używa tych samych `ShopFrame` i `ProductView`, co sklep, a dane czyta `fetchProductPreview()` prosto z bazy, nigdy z cache. Zamiast zakupu jest informacja, nie ma danych `Product` w JSON-LD ani zdarzeń analityki. `/produkt/<slug>` szkicu dalej odpowiada 404.
- Tiptap i dnd-kit są tylko w paczkach panelu, a edytor ładuje się osobno (`next/dynamic`).

**Kategorie w panelu (Etap 11c):** `/admin/kategorie`, `/admin/kategorie/nowa` i `/admin/kategorie/[id]`, komponenty w `src/components/admin/categories`. Wspólne części formularzy produktu i kategorii (zapis z wersją, pasek zapisu, slug, edytor, pytania, SEO, upload) są w `src/components/admin/form`, `src/lib/admin/catalog-save.ts` i `src/lib/validation/form-fields.ts`, a akcje obu uruchamia `catalogActionRunner()`.
- **Jedna blokada:** każda zmiana kategorii bierze `pg_advisory_xact_lock('categories')`, więc zapisy, przesunięcia i usunięcia idą po kolei. Zmiana i `AuditLog` są w jednej transakcji, a po niej `updateTag("catalog")`.
- **Dwie karty:** formularz pamięta `Category.updatedAt` z chwili otwarcia, a zapis po cudzej zmianie (także przełącznikiem z listy) jest odrzucany (`category_changed`). Przesunięcie wysyła kolejność widoczną na ekranie i jest odrzucane, gdy zapisana jest już inna (`order_changed`). Samo przesunięcie nie zmienia `updatedAt`, bo formularz nie zawiera kolejności.
- **Slug:** te same zasady co przy produkcie, zawsze z `movePath()`, bo strona kategorii jest publiczna od dodania.
- **Usuwanie:** kategorię można usunąć tylko wtedy, gdy nie ma w niej żadnego produktu widocznego, ukrytego ani szkicu. Admin wskazuje kategorię, która przejmuje jej adres (razem ze starszymi przekierowaniami) i jej usunięte produkty, bo ich adresy prowadzą do kategorii. Dzięki temu żaden znany adres nie kończy się błędem 404, a usunięty produkt dalej można przywrócić. Wynika z tego, że ostatniej kategorii nie da się usunąć. Usunięcie jest trwałe, więc wymaga wersji widocznej na ekranie (`deletion_outdated`), a adres usuniętej kategorii pozostaje przekierowaniem: może go później wziąć tylko kategoria, do której prowadzi. Zamówienia mają swój snapshot i nie wskazują kategorii.
- **Dłuższy opis** jest formatowany tak jak opis produktu (`longDescriptionRich`, a w `longDescription` czysty tekst). Zdjęcie jest na kafelku i w `og:image`.
- **Zwinięte menu:** lista i formularz mówią, kiedy menu zmieni się w „Sklep ▾” (`foldedMenus()` w `src/lib/catalog/navigation.ts`, te same reguły co w sklepie).

**Promocje i kody w panelu (Etap 12a):** `/admin/promocje` (obie listy) i osobne strony formularzy pod `/admin/promocje/kody` i `/admin/promocje/automatyczne`, komponenty w `src/components/admin/promotions`, zapis w `src/lib/admin/discount-code-save.ts` i `src/lib/admin/promotion-save.ts`.
- **Kod** zapisujemy wielkimi literami, a unikalność sprawdzamy bez względu na wielkość liter pod blokadą `pg_advisory_xact_lock('discount-codes')`.
- **Użyty kod** (także w anulowanym zamówieniu, bo spóźniona płatność może je przywrócić) zachowuje nazwę, rodzaj i wartość i nie da się go usunąć, tylko wyłączyć. Tak samo automatyczna promocja, która obniżyła już choć jedną cenę albo zamówienie.
- **Kod i promocja a zamówienie:** `createOrder()` bierze współdzieloną blokadę `promotions`, a potem blokuje wiersz kodu i produkty z koszyka; czas, według którego liczy ceny, ustala dopiero po blokadach, a zapis i przełącznik w panelu biorą tę samą blokadę. Zamówienie jest więc w całości przed zmianą kodu albo w całości po niej.
- **Dwie karty:** wersją formularza, przełącznika i usunięcia jest `savedAt`, a nie `updatedAt`, bo każde zamówienie zmienia `usedCount` i unieważniałoby otwarty formularz.
- **Zakres:** pusty wybór jest odrzucany i nigdy nie oznacza całego sklepu. Usunięta kategoria znika z formularza, a promocja przestaje obejmować jej produkty.
- Daty to polskie dni kalendarzowe, oba włącznie (`src/lib/pricing/day-range.ts`).

**Wysyłka, płatności i integracje w panelu (Etap 12b-1):** `/admin/wysylka` (jeden formularz: metody dostawy z kolejnością, próg darmowej dostawy, czas wysyłki, metody płatności) i `/admin/wysylka/nadawca`, zapis w `src/lib/admin/shipping-settings.ts`.
- **`StoreSetting`** czytamy i zapisujemy tylko przez `src/lib/settings/store-settings.ts`, zawsze przez schemat Zod klucza. Brak wiersza i wartość, której nie da się odczytać, znaczą to samo: „nie ustawiono”.
- **Ustawienia a zamówienie:** `createOrder()` bierze na początku transakcji współdzieloną blokadę `store-settings`, a zapis ustawień wyłączną. Zamówienie jest więc w całości przed zmianą albo w całości po niej. Kasa otwarta w trakcie zmiany dostaje odmowę (`total_changed`, `shipping_unavailable`, `payment_unavailable`), odświeża kwoty i metody, a wpisane dane zostają. Złożone zamówienia mają własną kopię nazwy, ceny i VAT dostawy.
- **Dwie karty:** wersją formularza jest HMAC zapisanych wartości (`settingsVersion()`), bo jeden formularz obejmuje kilka wierszy.
- **Metody płatności:** `usablePaymentMethods()` to część wspólna przełącznika, możliwości operatora i, dla przelewu, zapisanego numeru konta z poprawną sumą kontrolną. **Bez numeru konta przelewu nie ma w kasie.** Gdy nie działa żadna metoda dostawy albo płatności, panel pokazuje ostrzeżenie, a kasa informację, że sklep chwilowo nie przyjmuje zamówień.
- **Pasek nad nagłówkiem** czyta próg i czas wysyłki przez cache katalogu (`getDeliveryNotice()`), który odświeża każdy zapis. Brak wartości ukrywa jej część.
- **Integracje:** `listIntegrations()` oddaje stan, tryb (sandbox albo produkcja) i tylko nazwy brakujących zmiennych. „Testuj połączenie” (`src/lib/integrations/connection-test.ts`) wyłącznie czyta: Przelewy24 `testAccess`, Furgonetka lista usług konta, SMTP `verify()`; odpowiedź to jedno z kilku słów, nigdy treść od operatora.

**Ustawienia sklepu w panelu (Etap 12b-2):** `/admin/ustawienia` (dane firmy, kontakt, producent, tekst paska, ocena Allegro, adresy powiadomień) oraz osobne strony `/przelewy`, `/email` i `/dokumenty/[document]`. Akcje są w `src/lib/admin/settings-actions.ts`.
- **Dane sklepu** (`src/lib/settings/shop-details.ts`) czyta strona przez cache katalogu (`getShopDetails()`), a e-maile wprost z bazy. Brak wartości ukrywa jej miejsce w stopce, na stronie Kontakt, w JSON-LD i w e-mailach; klient nigdy nie widzi pola w nawiasach kwadratowych.
- **E-maile** wysyła `sendEmail()` (`src/lib/email/render.ts`), które wstawia adres kontaktowy do stopki. Powiadomienia sklepu idą na `notificationRecipients()`: adresy z panelu, a bez nich `ADMIN_NOTIFY_EMAIL`.
- **Pierwsza karta strony głównej (Etap 14d):** `/admin/ustawienia/strona-glowna`, jeden wiersz `StoreSetting` (`homeHero`, `src/lib/settings/home-hero.ts`) zapisywany w całości. Bez wiersza strona pokazuje teksty z `src/content/pl/home.ts`. Przyciski przyjmują tylko ścieżkę w sklepie (`isShopPath()`: bez `//`, ukośnika wstecznego i adresów panelu, API i plików). Strona czyta kartę przez cache katalogu (`getHomeHero()`).
- **Konto do przelewów** zmienia się tylko po haśle i kodzie TOTP. Bez konta przelewu nie ma w kasie. Strona zamówienia czekającego na wpłatę pokazuje zawsze aktualne konto.
- **Dokumenty prawne:** `LegalDocumentVersion` (`TERMS`, `PRIVACY`, `RETURNS`, `DELIVERY`) powstaje tylko przez publikację szkicu z `StoreSetting` i ma datę jako nazwę wersji (druga tego samego dnia: `-2`). Baza odrzuca `UPDATE` tych wierszy. Tekstu z pustym miejscem w nawiasach kwadratowych nie da się opublikować. Do pierwszej publikacji strona pokazuje szablon z `src/content/pl/legal.ts` bez akapitów z pustymi miejscami i z `noindex`.
- **Zaakceptowana wersja:** kasa odsyła wersje, które pokazała. `createOrder()` porównuje je pod blokadą `store-settings`; inna wersja daje odmowę `terms_changed` i odznacza zgodę. `Consent.documentVersion`, `Order.termsVersion` i `Order.privacyVersion` wskazują tę wersję (szablon: `2026-11-draft`). Formularz rejestracji odsyła wersje tak samo. Przy rejestracji przez Google zapisujemy wersję z chwili założenia konta, bo powrót od Google nie niesie danych formularza. Starsze zamówienia mają w `Order` puste pola, a wersję w `Consent`.
- **E-mail admina:** `src/lib/auth/admin-email-change.ts`, opis w `docs/SECURITY.md`, sekcja 2. Po zmianie seed nie tworzy drugiego admina z `ADMIN_EMAIL`.

**Niepotwierdzone konta:** `/admin/klienci?konta=niepotwierdzone`. `User.verificationEmailFailedAt` mówi, że serwer poczty odrzucił ostatni link; późniejszego odbicia sklep nie zna. „Wyślij link ponownie” używa tego samego limitu na adres co klient. Ręcznego potwierdzenia celowo nie ma, bo potwierdzone konto przejmuje zamówienia gościa z tego adresu.

**Poradnik (Etap 14b):** `/admin/poradnik`, `/admin/poradnik/nowy` i `/admin/poradnik/[id]`, komponenty w `src/components/admin/articles`, zapis w `src/lib/admin/article-changes.ts`. Odczyt dla sklepu jest w `src/lib/guide` i zawsze pyta tylko o opublikowane artykuły.
- **Szkic** (`published = false`) nie ma strony (404), nie ma go na liście, w kategorii, wśród podobnych, w mapie strony ani w RSS. `publishedAt` to pierwsza publikacja i zostaje po ukryciu. Dopóki go nie ma, nikt nie zna adresu, więc zmiana sluga nie zostawia przekierowania. Usunięty artykuł, który był opublikowany, przekierowuje na `/poradnik`.
- **TODO blokuje publikację:** `readinessGaps()` (`src/lib/guide/ready.ts`) odmawia publikacji artykułu bez treści albo z dopiskiem „TODO” w dowolnym polu, w formularzu i przy przełączniku na liście.
- **Treść** to ten sam JSON Tiptapa co opisy, z `cleanRichText(…, "article")`: dodatkowo nagłówki h2 i zdjęcia, ale tylko z folderu `/media/articles/`, z opisem i wymiarami. Spis treści i kotwice liczy `outlineOf()`.
- **Szkice z seeda** (`prisma/guide-drafts.ts`, także na produkcji) powstają raz: `StoreSetting` z kluczem `seededGuideDrafts` pamięta, które już dodano, więc edytowany, przeniesiony albo usunięty szkic nie wraca.

**Zdjęcia (Etap 11b):** `POST /api/admin/media?folder=products` (dla kategorii `folder=categories`, dla poradnika `folder=articles`, dla strony głównej `folder=home`) przyjmuje jeden plik jako treść żądania (do 10 MB: tyle przepuszcza `proxy.ts`), a `src/lib/media/process-image.ts` sprawdza typ po zawartości (JPEG, PNG, WebP), najwyżej 50 megapikseli, obraca według EXIF i zapisuje nowy WebP do 2400 px, bez żadnych metadanych. Zdjęcia przetwarzamy po jednym, bo rozpakowane zajmują do 200 MB.
- **Storage** (`src/lib/storage.ts`): `STORAGE_DRIVER=local` (folder `UPLOADS_DIR`; w produkcji bezwzględna ścieżka do wolumenu) albo `s3` (`src/lib/storage-s3.ts`: R2, OVH, MinIO; klient AWS ładuje się tylko wtedy). Klucz ma zawsze postać `<folder>/<32 znaki hex>.webp` i każdy inny jest odrzucany, więc nie da się wyjść poza folder.
- **Adres** w bazie to `/media/<klucz>`, niezależny od sterownika: pliki podaje sklep (`src/app/media`), także z prywatnego bucketu. Dzięki temu `next/image` nie potrzebuje `remotePatterns`, a zmiana magazynu to skopiowanie plików. Nazwa i treść pliku się nie zmieniają, więc odpowiedź jest `immutable`.
- **Kopia do udostępniania:** `/media/share/<plik>` to to samo zdjęcie w 1200×630 na jasnym tle, dla Open Graph. Powstaje przy pierwszym żądaniu (`src/lib/media/share-image.ts`), leży w storage pod `share/` i znika razem z oryginałem.
- **Osierocone pliki:** wiersz `MediaFile` powstaje przed plikiem. Zadanie `retention` usuwa plik i wiersz, gdy są starsze niż doba i nie używa ich żaden `ProductImage.url`, `Category.imageUrl`, `Article.coverUrl`, treść artykułu ani karta strony głównej: niezapisane formularze i zdjęcia zdjęte z produktu. Zapis formularza blokuje wiersze (`lockMediaFiles()`), więc zadanie nie usunie pliku w trakcie zapisu.

## 5. Motywy (jasny / ciemny)

- `next-themes` z `attribute="class"`, `defaultTheme="system"` i `enableSystem`.
- Surowe wartości są w `design/tokens.css` jako `--token-*`: `:root` to motyw jasny, `.dark` ciemny. Blok `@theme inline` w tym samym pliku tworzy klasy Tailwinda (np. `bg-surface`, `text-muted`, `bg-accent`, `border-border-strong`) i usuwa domyślną paletę.
- Fonty ładuje `next/font/google` w głównym layoucie jako zmienne `--font-barlow` i `--font-barlow-condensed`, a tokeny tylko do nich wskazują. `src/app/globals.css` importuje `tailwindcss`, a potem `design/tokens.css`.
- `ThemeToggle` w nagłówku: przycisk z ikoną słońca (w ciemnym motywie) albo księżyca (w jasnym), `aria-label` „Włącz jasny motyw” / „Włącz ciemny motyw”. Wybór zapisuje się w localStorage przez next-themes.
- Logo przełącza się razem z motywem (`logo-3dp-jasne.svg` w ciemnym, `logo-3dp-ciemne.svg` w jasnym), bez mrugania, przez klasy `dark:hidden` / `hidden dark:block`.

## 6. Zmienne środowiskowe (`.env.example`)

Lista jest w pliku `.env.example`. Każda integracja mająca środowisko testowe ma flagę `*_SANDBOX=true`. Klucze API są tylko w zmiennych środowiskowych (lokalnie `.env`, na serwerze `app.env`), a panel pokazuje stan integracji i przycisk „Testuj połączenie”. Wyjątkiem są tokeny OAuth Furgonetki i Allegro, które aplikacja dostaje po połączeniu konta i zapisuje w `IntegrationToken`, zaszyfrowane kluczem `ENCRYPTION_KEY`.

**Klucze (od Etapu 8b):**
- `ENCRYPTION_KEY` szyfruje tokeny integracji i tokeny zamówień (AES-256-GCM przez HKDF) i liczy HMAC adresów IP w limitach. Można go rotować: wymaga to ponownego zaszyfrowania tokenów, a liczniki limitów po prostu startują od zera.
- `IDENTITY_HMAC_KEY` szyfruje linki wypisania z newslettera (osobnym kluczem, wyprowadzonym przez HKDF: `sealForLink()`), bo stary newsletter musi mieć działający link, i liczy HMAC znormalizowanego e-maila (`emailHmac()` w `src/lib/crypto.ts`): `Order.emailHmac`, `DiscountRedemption.emailHmac` i `Consent.emailHmac`. Ten HMAC jest jedynym powiązaniem zanonimizowanych zamówień i zgód z osobą (limity kodów rabatowych, dowód zgody na żądanie organu), więc klucz jest **stały przez cały okres przechowywania zamówień i zgód i nie rotujemy go razem z innymi sekretami**. Jego kopia jest w zaszyfrowanym backupie sekretów, poza serwerem. Musi się różnić od `ENCRYPTION_KEY`, a produkcja bez niego nie wystartuje (`src/lib/env-check.ts`). W development i testach brak klucza zastępuje klucz wyprowadzony z `ENCRYPTION_KEY`.
- Klucze są rozdzielone, bo mają różny cykl życia: zmiana `ENCRYPTION_KEY` (np. po podejrzeniu wycieku) nie może zerwać powiązania zgód i zamówień z klientem. Wyciek `IDENTITY_HMAC_KEY` pozwala sprawdzić, czy znany e-mail ma zamówienia, ale nie odszyfrowuje niczego; w takim wypadku nowy klucz wymaga przeliczenia HMAC dla zamówień niezanonimizowanych, a dla zanonimizowanych powiązanie przepada; przestają też działać wysłane linki wypisania (wpis w `docs/INCIDENT.md`).

## 7. Wdrożenie (VPS OVH: VPS-1, 4 GB RAM)

Instrukcja dla właściciela, działanie skryptów, pomiar pamięci i decyzje: `docs/DEPLOYMENT.md`.

- **Obrazy** buduje GitHub Actions po zielonym CI na `main` i wypycha do GHCR: `app` (sklep i kontener `cron`), `app-tools` (migracje, seed, pliki serwera) i `app-backup` (kopie). Te same obrazy obsługują staging i produkcję, więc nie ma w nich adresu sklepu ani sekretów. Strona, która pokazuje adres sklepu, nie może być prerenderowana przy buildzie.
- **Usługi** (`docker-compose.prod.yml`): `caddy` (HTTPS, jedyne porty na zewnątrz), `app`, `cron`, `db` (tylko sieć wewnętrzna) na stagingu `mailpit`, a na produkcji `backup`. Kontenery mają system plików tylko do odczytu, żadnych zbędnych uprawnień i limity pamięci; aplikacja działa jako użytkownik `node`.
- **Wdrożenie** (`deploy/deploy.sh` przez SSH): obrazy, migracja, próbny start nowej wersji i dopiero potem przełączenie. Każdy błąd zostawia starą wersję. Migracja musi więc działać także z poprzednią wersją aplikacji.
- **Baza** ma czterech użytkowników: superużytkownik do napraw, `shop_migrator` (właściciel tabel), `shop_app`, który tylko czyta i zapisuje wiersze, i `shop_backup`, który tylko czyta (`deploy/db`).
- **`APP_ENV=staging|production`** jest wymagane na serwerze. Produkcja odmawia startu z sandboxem i atrapami, a staging z prawdziwymi płatnościami, przesyłkami i KSeF (`src/lib/deployment-check.ts`).
- **Staging** ma `noindex` w każdej odpowiedzi (dodaje go Caddy) i dane fikcyjne z seeda.
- Pliki są na wolumenie `uploads` albo w S3-kompatybilnym storage (np. Cloudflare R2). Dostęp przez `src/lib/storage.ts`. Zdjęcia produktów są publiczne, a załączniki klientów, etykiety i faktury tylko przez trasy, które sprawdzają uprawnienia.
- `GET /api/health` mówi, czy aplikacja działa i ma połączenie z bazą. Używa go Docker i zewnętrzny monitor.
- `GET /api/health/background` odpowiada 503, gdy zadania w tle stoją, sklep nie może wysyłać e-maili albo nie udaje się kopia zapasowa, czyli głównie gdy nie zgłosi awarii sam. Nie mówi, która to awaria.
- **Awarie (Etap 14d, `src/lib/alerts`):** kod, który trafił na awarię, woła `reportProblem(kind)`, a po powodzeniu `reportRecovery(kind)`. `ShopAlert` ma jeden wiersz na rodzaj, a `sendAlert()` wysyła najwyżej jeden e-mail na dobę i tylko wtedy, gdy od poprzedniego coś znów zawiodło. Pulpit sprawdza zadania i nieudane e-maile sam, więc widzi je także przy stojącym cronie. Gdy nie działa poczta, mówią o tym pulpit i monitor, a e-mail przychodzi po naprawie.
- **Kopie** (`deploy/backup`, Etap 15b): co noc `pg_dump` i zdjęcia, zaszyfrowane kluczem publicznym age i wysłane do magazynu poza serwerem. Klucza prywatnego na serwerze nie ma. Wynik trafia do `POST /api/cron/backup`: nieudana kopia albo 30 h bez udanej to awaria `backup`. Odtwarza `deploy/restore.sh`.
- **Produkcja** jest wdrażana tylko ręcznie (`deploy.yml`, pełny SHA commita z `main`), w osobnym środowisku GitHub, które czeka na zatwierdzenie właściciela.
- **Zamknięty sklep** (`SHOP_CLOSED_KEY`): do otwarcia każdy adres sklepu odpowiada stroną „Sklep jest zamknięty” z kodem 503. Panel, logowanie i API działają, a cały sklep widzi admin i osoba z linkiem `?podglad=<klucz>`. To zasłona, a nie zabezpieczenie.
- **Tryb serwisowy** (`/admin/ustawienia/tryb-serwisowy`): to samo z panelu, jeden wiersz `StoreSetting` (`maintenance`, `src/lib/settings/maintenance.ts`). Sklep jest zamknięty, gdy wiersz ma `previewKey`; każde włączenie losuje nowy. `SHOP_CLOSED_KEY` ma pierwszeństwo. `proxy.ts` pyta `findClosedKey()` (`src/lib/shop-closed-store.ts`), które trzyma odpowiedź bazy 2 sekundy, a bez bazy zostaje przy ostatniej.

## 8. Renderowanie, cache i indeksowanie

- Strony katalogu to Server Components, a build w CI nie potrzebuje bazy. Tryb renderowania zależy od strony:
  - `/produkt/[slug]` i `/poradnik/[slug]` mają ISR: `generateStaticParams` zwraca pustą listę, więc strona powstaje przy pierwszym wejściu, a `revalidate = 300` jest siatką bezpieczeństwa.
  - `/`, `/sklep`, `/kategoria/[slug]`, `/poradnik`, `/poradnik/rss.xml` i `sitemap.xml` renderują się na żądanie, bo `searchParams` wyklucza ISR, a strona bez parametrów dynamicznych wymagałaby bazy przy buildzie. Zapytania są w `unstable_cache` z tagiem `catalog`, a cenę liczymy przy każdym żądaniu z zakresów `PriceHistory` trzymanych w cache. Używamy `connection()`, a nie `force-dynamic`, bo `force-dynamic` omija też `unstable_cache`.
  - **Layout sklepu** czyta kategorie do menu i stopki przez `getCategories()` (cache z tagiem `catalog`, bez ciasteczek), więc karta produktu dalej ma ISR. Podczas builda, który nie ma bazy, layout woła `connection()`. Dlatego strony, które byłyby prerenderowane (prawne, `/na-zamowienie`, `/konto-usuniete`), renderują się na żądanie, z menu z cache. W czasie działania layout tego nie robi, bo wyłączyłoby to ISR.
- **Menu kategorii (Etap 11a):** `src/lib/catalog/navigation.ts` decyduje na serwerze, czy kategorie mieszczą się w nagłówku (`fitsInHeader()`: suma szerokości nazw z tabeli szerokości znaków Barlow 600) i w szufladzie (`fitsInDrawer()`: liczba wierszy). Nic nie jest mierzone w przeglądarce, więc menu nie mruga. Po zmianie fontu, odstępów albo przycisków w nagłówku trzeba poprawić stałe w tym pliku; pilnuje tego `tests/e2e/shop-navigation.spec.ts`. Linki kategorii są w HTML-u nagłówka także przy zamkniętej liście. Bez żadnej kategorii w menu i stopce zostaje „Wszystkie produkty”, a kafelki i pigułki na stronie głównej znikają; pusta lista jest w cache jak każda inna, więc zapis kategorii musi rewalidować tag `catalog`.
- **Lista produktów:** kategoria i `/sklep` mają wspólny kod: `requireListing()` (cena, filtr, sortowanie, strona, 404 za ostatnią stroną), `buildListingMetadata()` i komponent `ProductListing`.
- Na tych trasach nie ma `loading.tsx`, a `htmlLimitedBots: /.*/` wyłącza strumieniowanie metadanych. Dzięki temu 404 i przekierowania mają prawdziwe kody HTTP, a canonical i tytuł są zawsze w `<head>`.
- Rewalidacja: tagi po zapisie w panelu oraz zadanie cykliczne dla początku i końca promocji (granice zakresów `PriceHistory`), żeby cena w HTML nie była nieaktualna.
- **Sortowanie po cenie** działa w pamięci na liście produktów kategorii albo całego sklepu, bo cena efektywna wynika z osi czasu. To wystarcza dla małego katalogu. Wracamy do tego, gdy produktów będzie więcej niż ok. 200 (np. sortowanie w SQL).
- **Wyszukiwarka:** zapytanie dzielimy na słowa i każde musi wystąpić w nazwie albo opisie. Porównanie to `unaccent(lower(...)) ILIKE` z escapowaniem `%` i `_`, więc ignoruje polskie znaki i wielkość liter. Rozszerzenie `unaccent` włącza migracja. Wyszukiwanie nie obsługuje odmiany słów (magazynek/magazynki). Rozważymy to później, np. `pg_trgm` albo prosty stemming, gdy katalog urośnie.
- Licznik koszyka i „Zaloguj się / Moje konto” to mała wyspa kliencka pobierająca dane z endpointu `no-store`. Layout sklepu nie czyta ciasteczek, bo wyłączyłoby to ISR.
- `/szukaj`, `/koszyk`, `/kasa`, `/zamowienie`, `/konto`, `/admin` i `/api` renderują się dynamicznie.
- **Indeksowanie:** `robots.txt` blokuje `/admin`, `/konto`, `/koszyk`, `/kasa`, `/zamowienie` i `/api`. Strony `/zamowienie` mają też `noindex` i `Referrer-Policy: no-referrer`, a `/szukaj` ma `noindex, follow` bez blokady w `robots.txt`, bo Google musi móc odczytać tę dyrektywę.
- **Przekierowania:** zmiana sluga dopisuje wiersz do `Redirect` i skraca łańcuchy. Strona produktu, kategorii albo artykułu sprawdza `Redirect` dopiero, gdy nie znajdzie sluga, i robi `permanentRedirect()` (kod 308, który Google traktuje jak 301), więc tabela nie obciąża każdego żądania. Pierwszy render trasy ISR wysyła nagłówek `Location` dwa razy z tą samą wartością. To zachowanie Next.js 16.4, a Chromium i WebKit przechodzą pod właściwy adres.
- **CSP:** nonce wymaga renderowania dynamicznego i wyłącza ISR. Dlatego `/koszyk`, `/kasa`, `/zamowienie`, `/konto`, `/admin` i strony logowania mają politykę z nonce i `strict-dynamic`, a pozostałe strony politykę bez nonce, z `'unsafe-inline'` dla skryptów. Obie buduje `src/lib/security/csp.ts`, a wysyła `src/proxy.ts`, bo zależą od konfiguracji czytanej w czasie działania: domeny analityki, mapy Furgonetki i Przelewy24 pojawiają się tylko wtedy, gdy są włączone. Nową usługę zewnętrzną trzeba tam dopisać.
  - Przejście bez przeładowania zostawia politykę pierwszej strony, więc kasa otwarta z karty produktu działa pod polityką katalogu. Dlatego obie polityki pozwalają na te same usługi, a surowa chroni wejścia bezpośrednie i odświeżenia.
  - Motyw ustawia stały skrypt `src/lib/theme-script.ts`, dozwolony po skrócie SHA-256, bo główny layout jest też w stronach z cache i nie może mieć nonce. Wbudowany skrypt `next-themes` jest wyłączony.
  - `style-src` ma `'unsafe-inline'`, bo React, Radix, dnd-kit i edytor ustawiają atrybuty `style`. Raporty błędów mapy Furgonetki do zewnętrznej firmy są celowo zablokowane.
  - `/api` (poza `/api/admin`) jest poza `proxy.ts`: proxy buforowałoby przesyłane zdjęcia. `/api`, `/media` i `/brand` dostają stałą, wąską politykę z `next.config.ts`, bo brakujący plik odpowiada stroną 404.
  - Pozostałe nagłówki (HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`) są w `src/lib/security/headers.ts` i idą z każdą odpowiedzią przez `next.config.ts`.
- **404 i 500:** nieznany adres obsługuje `(shop)/[...missing]`, więc 404 ma menu, wyszukiwarkę i kategorie. Next.js renderuje każdy `not-found.tsx` razem ze stronami tej grupy, także z ISR, dlatego żaden nie może czytać ciasteczek, nagłówków ani wołać `connection()`. Strony błędu (`error.tsx`, `global-error.tsx`) pokazują tylko numer błędu z logów serwera.

### Zgoda na analitykę (Etap 14)

- **Bez konfiguracji nie ma banera.** Sklep używa bez analityki tylko niezbędnych cookies, a te nie wymagają zgody. Baner, przycisk „Ustawienia cookies” i akapity o analityce pojawiają się dopiero po ustawieniu `GA4_MEASUREMENT_ID` albo `PLAUSIBLE_DOMAIN` (najwyżej jedna; błędna wartość zatrzymuje start produkcji). Zmienne są czytane w czasie działania, więc wystarczy restart.
- **Moduły:** `src/lib/analytics` (`config.ts`, `consent.ts` – ciasteczko i wersja pytania, `measured-pages.ts`, `tracker.ts` – jedyne miejsce, które dodaje skrypt usługi) i `src/components/consent`.
- **ISR:** layout sklepu nie czyta ciasteczek. Baner to wyspa kliencka, która czyta `__Host-consent` w przeglądarce; w HTML-u z serwera nigdy go nie ma. Kasa, koszyk i logowanie mają własne layouty, bez banera i analityki.
- **Wybór:** „Zgadzam się” i „Nie zgadzam się” wyglądają tak samo. `POST /api/consent` zapisuje `Consent` (`COOKIES_ANALYTICS`, źródło `cookie-banner`) tylko z losowym `anonymousId`, bez konta, e-maila i IP, i ustawia ciasteczko na 6 miesięcy z tym samym identyfikatorem. Bez zapisu na serwerze analityka się nie włącza. Wycofanie działa od razu i we wszystkich kartach (`BroadcastChannel`), a gdy serwer nie odpowie, ciasteczko ma stan `unsaved` i kolejna strona wysyła je ponownie. Zmiana pytania to nowa wersja w `consent.ts`, po której sklep pyta każdego od nowa.
- **GA4 – ustawienie w panelu Google (obowiązkowe):** w „Pomiarze zaawansowanym” wyłącz odsłony „na podstawie zdarzeń historii przeglądarki” i wyszukiwanie w witrynie. Sklep sam wysyła odsłony; bez tego Google liczyłby je podwójnie i czytał pełne adresy.
- **Zmiana konfiguracji a ISR:** karta produktu z cache może do 5 minut (i jednego wejścia) pamiętać poprzednią usługę. Wyłączonej usługi przeglądarka i tak nie wczyta, bo CSP z `proxy.ts` czyta zmienne przy każdym żądaniu.
- **Consent Mode v2:** wszystkie cztery sygnały startują jako `denied`, a po zgodzie zmienia się tylko `analytics_storage`. Skrypt Google w ogóle nie jest ładowany przed zgodą. Wycofanie zgody usuwa ciasteczka `_ga*` i przeładowuje stronę.
- **Co mierzymy:** tylko strony z listy w `measured-pages.ts`, z parametrami tylko `utm_*`. Wyszukiwarka jest poza listą, bo w adresie ma to, co wpisał klient. Po pełnym przejściu ze strony spoza listy albo z adresu z innymi parametrami analityka nie startuje, bo usługi same czytają `document.referrer`. Adresy z tokenami (zamówienie, reset hasła, usunięcie konta), koszyk, kasa, konto i panel nigdy tam nie trafiają: `src/instrumentation-client.ts` wstrzymuje pomiar przed zmianą adresu.

## 9. Zadania cykliczne

`POST /api/cron/[job]` z nagłówkiem `Authorization: Bearer ${CRON_SECRET}`. Każde zadanie jest idempotentne. Na serwerze wywołuje je kontener `cron` według harmonogramu z `scripts/cron-scheduler.mts` (czas polski; `retention` o 3:40, `refresh-integration-tokens` o 4:20), a w development uruchamia się je ręcznie skryptem npm. Caddy nie wpuszcza na `/api/cron` nikogo z zewnątrz. Tym samym kluczem kontener `backup` zgłasza wynik kopii (`POST /api/cron/backup`, bez wykonywania zadania). Udany przebieg zapisuje się w `JobRun`, a dopuszczalna cisza każdego zadania jest w `src/lib/cron/job-runs.ts`.

| Zadanie | Częstotliwość | Co robi |
|---|---|---|
| `expire-unpaid-orders` | co 5 min | anuluje zamówienia po terminie płatności, zwalnia kod, wysyła e-mail; przed anulowaniem pyta operatora (`getPaymentStatus()`), więc opłaconego zamówienia nie anuluje, a gdy operator nie odpowiada, zostawia zamówienie do następnego uruchomienia |
| `reconcile-payments` | co 5 min | zapas dla zgubionych powiadomień o płatności: pyta operatora o płatności `PENDING` starsze niż 3 min i młodsze niż 24 h (do 25 na uruchomienie, limit czasu 60 s); opłacona przechodzi przez `transaction/verify` i `markOrderPaid()` z tym samym `eventId` co powiadomienie |
| `revalidate-prices` | co 5 min | rewaliduje produkty, których zakres ceny właśnie się zmienił |
| `retry-post-payment` | co 15 min | ponawia zwroty, których operator nie potwierdził, oraz nieudane i zawieszone e-maile zamówień (`Notification`) i powiadomienia o zapytaniach (przez dobę), a także e-maile z potwierdzeniem newslettera; między zwrotami a e-mailami wystawia zaległe faktury i korekty oraz sprawdza ich stan w KSeF |
| `send-alerts` | co 15 min | sprawdza zadania bez udanego przebiegu (`JobRun`), e-maile, którym skończyły się próby, dostęp do Furgonetki, logowania i pocztę, a potem wysyła e-maile o otwartych awariach |
| `refresh-integration-tokens` | raz dziennie | odświeża tokeny OAuth integracji (Furgonetka) na 7 dni przed wygaśnięciem, pod blokadą wiersza `IntegrationToken`, bo refresh token jest jednorazowy; przy nieudanym odświeżeniu albo bliskim końcu autoryzacji zgłasza awarię `shipping` (`ShopAlert`) |
| `sync-shipments` | co 2 h | zapas dla webhooków wysyłek: pyta brokera (`getTracking()`) o przesyłki niedostarczone, nie starsze niż 30 dni, i przy „dostarczono” zamyka zamówienie (`DELIVERED`); zgłasza paczki bez zmiany statusu od 5 dni; pomija przesyłki wpisane ręcznie |
| `request-reviews` | co godzinę | wysyła prośby o opinię 7 dni po dostawie, za zgodą z kasy (sekcja „Opinie”); nic nie robi, gdy opinie są wyłączone |
| `retention` | raz dziennie | retencja z `docs/SECURITY.md`: koszyki i konta niepotwierdzone 30 dni, zapytania bez zamówienia 12 miesięcy razem ze zdjęciami, `AuditLog` 12 miesięcy, wygasłe `RateLimit`, niepotwierdzone zapisy na newsletter 7 dni, odrzucone opinie 12 miesięcy; do tego zdjęcia starsze niż doba, których nic nie używa |
| `allegro-orders` | od Etapu 16 | import zamówień i wspólne wstrzymanie sprzedaży; stanów nie synchronizujemy |
