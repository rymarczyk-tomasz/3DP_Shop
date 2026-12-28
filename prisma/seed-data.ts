// Sample data for development only. The owner enters the real catalogue in the admin panel,
// and production runs of the seed skip everything in this file.

import {
  DiscountType,
  ParcelSize,
  ProductAvailability,
  ProductBadge,
  ProductStatus,
  ShippingCarrier,
} from "../src/generated/prisma/enums";

const mountingNote = "Montaż wewnątrz szafy lub sejfu, na wkręty albo taśmę dwustronną.";

export const categories = [
  {
    slug: "uchwyty-na-pistolety",
    name: "Pistolety",
    tileSubtitle: "Uchwyty magnetyczne",
    description:
      "Magnetyczne uchwyty na pistolety do montażu wewnątrz szafy lub sejfu. Każdy pistolet ma swoje stałe miejsce.",
    longDescription:
      "Uchwyty projektujemy i drukujemy w 3D w Polsce. Pomagają uporządkować wnętrze szafy na broń lub sejfu i wykorzystać jego ściany.",
    seoTitle: "Uchwyty magnetyczne na pistolety do szafy i sejfu",
    seoDescription:
      "Magnetyczne uchwyty na pistolety do montażu wewnątrz szafy lub sejfu. Projekt i druk 3D w Polsce.",
    faqs: [
      {
        question: "Jak zamontować uchwyt w szafie?",
        answer: "Przykładowa odpowiedź: uchwyt mocujesz wkrętami albo taśmą dwustronną.",
      },
      {
        question: "Czy magnes nie porysuje broni?",
        answer: "Przykładowa odpowiedź do uzupełnienia przez właściciela.",
      },
    ],
  },
  {
    slug: "uchwyty-na-magazynki",
    name: "Magazynki",
    tileSubtitle: "Na 2, 3 i 4 sztuki",
    description: "Uchwyty na 2, 3 i 4 magazynki do montażu wewnątrz szafy lub sejfu.",
    longDescription:
      "Magazynki trzymasz w jednym miejscu, uporządkowane i łatwe do policzenia. Wybierz wariant na tyle sztuk, ile potrzebujesz.",
    seoTitle: "Uchwyty na magazynki do szafy i sejfu",
    seoDescription: "Uchwyty na 2, 3 i 4 magazynki do montażu wewnątrz szafy lub sejfu.",
    faqs: [
      {
        question: "Ile magazynków mieści uchwyt?",
        answer: "Mamy warianty na 2, 3 i 4 magazynki.",
      },
    ],
  },
  {
    slug: "organizery",
    name: "Organizery",
    tileSubtitle: "Amunicja, czyszczenie",
    description: "Organizery na amunicję i akcesoria do czyszczenia broni.",
    longDescription:
      "Organizery porządkują drobiazgi w szafie lub sejfie, żeby wszystko miało swoje miejsce.",
    seoTitle: "Organizery na amunicję i akcesoria do czyszczenia",
    seoDescription: "Organizery na amunicję i akcesoria do czyszczenia broni z druku 3D.",
    faqs: [
      {
        question: "Czy organizer można zamówić w innym rozmiarze?",
        answer: "Tak, napisz do nas przez formularz zamówień na wymiar.",
      },
    ],
  },
  {
    slug: "akcesoria-strzeleckie",
    name: "Akcesoria",
    tileSubtitle: "Słuchawki, latarki",
    description: "Uchwyty na słuchawki ochronne, latarki i inne akcesoria strzeleckie.",
    longDescription:
      "Akcesoria strzeleckie w jednym miejscu, zawsze gotowe na kolejny wyjazd na strzelnicę.",
    seoTitle: "Akcesoria strzeleckie z druku 3D",
    seoDescription: "Uchwyty na słuchawki ochronne, latarki i inne akcesoria strzeleckie.",
    faqs: [
      {
        question: "Czy uchwyt pasuje do moich słuchawek?",
        answer: "Sprawdź pole „Pasuje do” w opisie produktu albo napisz do nas.",
      },
    ],
  },
];

type SeedProduct = {
  slug: string;
  sku: string;
  name: string;
  categorySlug: string;
  priceGross: number;
  description: string;
  fitsText?: string;
  availability: ProductAvailability;
  leadTimeDays?: number;
  featured?: boolean;
  badge?: ProductBadge;
  parcelSize?: ParcelSize;
  googleFeedExcluded?: boolean;
  salesPaused?: boolean;
  material?: string;
  color?: string;
  mounting?: string;
  dimensions?: string;
  weightGrams?: number;
  // Shows the Omnibus notice in development: the sale starts after a long regular-price history.
  salePriceGross?: number;
  relatedSlugs?: string[];
};

export const products: SeedProduct[] = [
  {
    slug: "uchwyt-magnetyczny-na-pistolet-2-magazynki",
    sku: "3DP-PST-001",
    name: "Uchwyt magnetyczny na pistolet + 2 magazynki",
    categorySlug: "uchwyty-na-pistolety",
    priceGross: 5999,
    description: `Magnetyczny uchwyt na pistolet z miejscem na 2 magazynki. ${mountingNote}`,
    fitsText: "Popularne pistolety i magazynki dwurzędowe",
    material: "PETG",
    color: "Czarny",
    mounting: "Wkręty albo taśma dwustronna",
    dimensions: "120 × 80 × 40 mm",
    weightGrams: 150,
    availability: ProductAvailability.READY,
    featured: true,
    badge: ProductBadge.BESTSELLER,
    googleFeedExcluded: true,
    relatedSlugs: [
      "uchwyt-magnetyczny-na-3-magazynki",
      "organizer-na-amunicje",
      "uchwyt-na-latarke",
      "uchwyt-na-sluchawki-ochronne",
    ],
  },
  {
    slug: "uchwyt-na-pistolet-do-szafy",
    sku: "3DP-PST-002",
    name: "Uchwyt na pistolet do szafy",
    categorySlug: "uchwyty-na-pistolety",
    priceGross: 5500,
    description: `Uchwyt magnetyczny na jeden pistolet. ${mountingNote}`,
    fitsText: "Większość pistoletów ze stalowym zamkiem",
    availability: ProductAvailability.READY,
    featured: true,
    badge: ProductBadge.NEW,
  },
  {
    slug: "stojak-na-3-pistolety",
    sku: "3DP-PST-003",
    name: "Stojak na 3 pistolety",
    categorySlug: "uchwyty-na-pistolety",
    priceGross: 11500,
    description: `Stojak porządkujący trzy pistolety. ${mountingNote}`,
    availability: ProductAvailability.MADE_TO_ORDER,
    leadTimeDays: 7,
    featured: true,
    parcelSize: ParcelSize.B,
  },
  {
    slug: "uchwyt-magnetyczny-na-2-magazynki",
    sku: "3DP-MAG-002",
    name: "Uchwyt magnetyczny na 2 magazynki",
    categorySlug: "uchwyty-na-magazynki",
    priceGross: 2500,
    description: `Uchwyt magnetyczny na dwa magazynki. ${mountingNote}`,
    availability: ProductAvailability.READY,
    googleFeedExcluded: true,
  },
  {
    slug: "uchwyt-magnetyczny-na-3-magazynki",
    sku: "3DP-MAG-003",
    name: "Uchwyt magnetyczny na 3 magazynki",
    categorySlug: "uchwyty-na-magazynki",
    priceGross: 3000,
    description: `Uchwyt magnetyczny na trzy magazynki. ${mountingNote}`,
    availability: ProductAvailability.READY,
    featured: true,
    googleFeedExcluded: true,
  },
  {
    slug: "uchwyt-na-4-magazynki",
    sku: "3DP-MAG-004",
    name: "Uchwyt na 4 magazynki",
    categorySlug: "uchwyty-na-magazynki",
    priceGross: 4700,
    description: `Uchwyt na cztery magazynki. ${mountingNote}`,
    availability: ProductAvailability.MADE_TO_ORDER,
    leadTimeDays: 5,
    googleFeedExcluded: true,
  },
  {
    slug: "organizer-na-amunicje",
    sku: "3DP-ORG-001",
    name: "Organizer na amunicję",
    categorySlug: "organizery",
    priceGross: 4000,
    description: `Organizer porządkujący amunicję w szafie lub sejfie. ${mountingNote}`,
    availability: ProductAvailability.READY,
    featured: true,
  },
  {
    slug: "organizer-na-akcesoria-do-czyszczenia",
    sku: "3DP-ORG-002",
    name: "Organizer na akcesoria do czyszczenia",
    categorySlug: "organizery",
    priceGross: 3900,
    description: `Organizer na akcesoria do czyszczenia broni. ${mountingNote}`,
    availability: ProductAvailability.MADE_TO_ORDER,
    leadTimeDays: 5,
    salesPaused: true,
  },
  {
    slug: "uchwyt-na-sluchawki-ochronne",
    sku: "3DP-AKC-001",
    name: "Uchwyt na słuchawki ochronne",
    categorySlug: "akcesoria-strzeleckie",
    priceGross: 3500,
    description: `Uchwyt na słuchawki ochronne. ${mountingNote}`,
    availability: ProductAvailability.READY,
  },
  {
    slug: "uchwyt-na-latarke",
    sku: "3DP-AKC-002",
    name: "Uchwyt na latarkę",
    categorySlug: "akcesoria-strzeleckie",
    priceGross: 2600,
    description: `Uchwyt na latarkę. ${mountingNote}`,
    availability: ProductAvailability.READY,
    featured: true,
    salePriceGross: 2200,
  },
];

export const productStatus = ProductStatus.ACTIVE;

// Sample values that exercise the permanent redirects in development and in e2e tests.
export const redirects = [
  { fromPath: "/produkt/stary-uchwyt-na-latarke", toPath: "/produkt/uchwyt-na-latarke" },
  { fromPath: "/kategoria/stare-organizery", toPath: "/kategoria/organizery" },
];

// Sample value. Production has no rating until the owner enters one, so the card stays hidden.
export const allegroRating = { score: 4.9, count: 128 };

// TODO(owner): the real bank account. Sample data only (the account number is the usual example of
// a valid IBAN), so a development order can be paid by transfer. Production has none until the
// owner enters it in the panel.
export const bankTransferDetails = {
  recipient: "3DP Test",
  accountNumber: "PL61 1090 1014 0000 0712 1981 2874",
  bankName: "Bank testowy",
};

// TODO(owner): the real sender address and drop-off locker. Fictional sandbox data only;
// production has none until the owner enters them, and shipping refuses to start without them.
export const shippingSender = {
  company: "3DP Test",
  name: "Jan Nadawca",
  street: "ul. Testowa 1",
  postalCode: "82-300",
  city: "Elbląg",
  phone: "500600700",
  email: "sklep@example.com",
};

// Owner's choices (stage 9): lockers dropped at a locker, couriers booked in the broker's panel,
// A6 labels for the thermal printer. TODO(owner): the locker code the owner uses.
export const shippingDispatch = {
  lockerDispatch: "drop_off",
  lockerDropOffPointId: "ELB15N",
  courierPickup: "panel",
  labelPageFormat: "a6",
} as const;

// TODO(owner): free shipping threshold. Placeholder: 200 zł.
export const freeShippingThresholdGross = 20000;

// TODO(owner): the dispatch time in the bar above the header.
export const dispatchTime = "24–48 h";

// TODO(owner): real delivery prices. These sample values only keep the fields non-zero.
export const shippingMethods = [
  {
    carrier: ShippingCarrier.INPOST_LOCKER,
    name: "InPost Paczkomat",
    priceGross: 1599,
    sortOrder: 1,
  },
  {
    carrier: ShippingCarrier.INPOST_COURIER,
    name: "Kurier InPost",
    priceGross: 1899,
    sortOrder: 2,
  },
  { carrier: ShippingCarrier.DPD, name: "DPD", priceGross: 1999, sortOrder: 3 },
];

export const discountCodes = [
  { code: "WITAJ10", type: DiscountType.PERCENT, value: 10, firstOrderOnly: true },
  { code: "DOSTAWA0", type: DiscountType.FREE_SHIPPING, value: 0, firstOrderOnly: false },
];
