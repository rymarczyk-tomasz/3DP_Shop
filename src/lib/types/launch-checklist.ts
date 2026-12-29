// "Zanim otworzysz sklep" on the dashboard.

// In the order of the card.
export const launchItemIds = [
  "company",
  "contact",
  "producer",
  "notifications",
  "terms",
  "privacy",
  "returns",
  "deliveryPage",
  "cookies",
  "bankAccount",
  "payments",
  "delivery",
  "furgonetka",
  "sender",
  "products",
  "sampleProducts",
  "photos",
  "safety",
  "sampleRating",
  "sampleAnswers",
  "sampleCodes",
  "invoices",
  "opening",
] as const;
export type LaunchItemId = (typeof launchItemIds)[number];

export type LaunchProduct = { id: string; name: string };

export type LaunchItem = {
  id: LaunchItemId;
  // Where it is done.
  href: string;
  // The shop can open without it.
  optional: boolean;
  // The products it is about; the first few of `total`.
  products?: { total: number; rows: LaunchProduct[] };
};

// Null once everything that is required is done.
export type LaunchChecklist = { done: number; total: number; open: LaunchItem[] } | null;
