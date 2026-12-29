import type { CompanyLookupError } from "@/lib/company-lookup/types";

export const companyLookupContent = {
  button: "Pobierz z GUS",
  pending: "Szukam…",
  done: "Dane firmy uzupełnione. Sprawdź, czy się zgadzają.",
  partly: "Udało się pobrać tylko część danych. Resztę wpisz ręcznie.",
  errors: {
    invalid_nip: "Ten NIP jest niepoprawny. Sprawdź cyfry.",
    not_found: "Nie ma firmy o tym NIP-ie w wykazie podatników VAT. Wpisz dane ręcznie.",
    rate_limited: "Za dużo prób w krótkim czasie. Wpisz dane ręcznie.",
    unavailable: "Nie udało się pobrać danych. Wpisz je ręcznie.",
  } satisfies Record<CompanyLookupError, string>,
};
