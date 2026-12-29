export type AdminSubscriber = {
  email: string;
  // Null for a consent older than the records.
  consentAt: Date | null;
  // Consent.source.
  source: string | null;
};

export type AdminSubscriberList = {
  subscribers: AdminSubscriber[];
  total: number;
  page: number;
  totalPages: number;
};

export type AdminSubscriberSearchResult = { rows: AdminSubscriber[]; hasMore: boolean };
