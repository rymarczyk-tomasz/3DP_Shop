import type {
  ConnectionTestOutcome,
  IntegrationState,
  IntegrationStatus,
} from "@/lib/types/admin-shipping";
import type { IntegrationId } from "@/lib/validation/shipping-form";
import { adminFailures } from "./admin";

const states: Record<IntegrationState, string> = {
  ready: "Skonfigurowane",
  missing: "Nieskonfigurowane",
  not_connected: "Niepołączone",
  reconnect: "Połącz ponownie",
  planned: "Wkrótce",
};

const integrations: Record<IntegrationId, { name: string; description: string }> = {
  p24: { name: "Przelewy24", description: "BLIK, szybkie przelewy i karty" },
  furgonetka: { name: "Furgonetka", description: "Etykiety, numery przesyłek i paczkomaty" },
  smtp: { name: "Poczta (SMTP)", description: "E-maile do klientów i powiadomienia" },
  fakturownia: { name: "Fakturownia", description: "Faktury VAT i KSeF" },
  allegro: { name: "Allegro", description: "Import zamówień z Allegro" },
};

const testOutcomes: Record<ConnectionTestOutcome, string> = {
  ok: "połączenie działa.",
  not_configured: "brakuje kluczy w pliku .env na serwerze.",
  wrong_keys: "serwer odpowiada, ale odrzuca klucze albo hasło. Sprawdź je w pliku .env.",
  not_connected: "konto nie jest jeszcze połączone ze sklepem.",
  reauth_required: "dostęp wygasł albo został cofnięty. Połącz konto ponownie.",
  no_answer: "brak poprawnej odpowiedzi. Spróbuj ponownie za kilka minut.",
};

// Integrations in the panel (/admin/wysylka), connection pages and alerts, shown to the shop owner.
export const integrationsContent = {
  list: {
    title: "Integracje",
    intro: "Klucze są zapisane w pliku .env na serwerze i nie widać ich w panelu.",
    items: integrations,
    states,
    modes: {
      sandbox: "Konto testowe (sandbox)",
      production: "Konto produkcyjne",
    } satisfies Record<NonNullable<IntegrationStatus["mode"]>, string>,
    missing: (names: readonly string[]) => `Brakuje w .env: ${names.join(", ")}.`,
    mocked: "Sklep używa teraz wbudowanej atrapy, a nie tej integracji.",
    test: "Testuj połączenie",
    testItem: (name: string) => `Testuj połączenie: ${name}`,
    connect: "Połącz z Furgonetką",
    reconnect: "Połącz ponownie",
    result: (name: string, outcome: ConnectionTestOutcome) => `${name}: ${testOutcomes[outcome]}`,
    unsupported: (methods: readonly string[]) =>
      `Konto nie obsługuje włączonych metod dostawy: ${methods.join(", ")}.`,
    leaving: "Przechodzimy do Furgonetki…",
    errors: { ...adminFailures, not_configured: "Najpierw uzupełnij klucze w pliku .env." },
  },
  callback: {
    title: "Połączenie z Furgonetką",
    connected: "Gotowe. Sklep jest połączony z kontem Furgonetki.",
    sandboxNote: "To konto testowe (sandbox): przesyłki nie są realizowane.",
    denied:
      "Dostęp nie został zatwierdzony. Jeśli chcesz połączyć konto, zacznij jeszcze raz w panelu.",
    invalidState: "Link wygasł albo jest nieprawidłowy. Zacznij łączenie jeszcze raz w panelu.",
    failed: "Nie udało się połączyć z Furgonetką. Spróbuj jeszcze raz w panelu.",
    panelLink: "Wróć do panelu: Wysyłka i płatności",
    tooManyRequests: "Zbyt wiele prób. Spróbuj ponownie za kilka minut.",
  },
  alerts: {
    furgonetkaReauth: {
      subject: "[3DP] Furgonetka: połącz konto ponownie",
      body: "Sklep nie może odświeżyć dostępu do Furgonetki albo dostęp wkrótce wygaśnie. Bez tego nie nada paczek ani nie pobierze statusów przesyłek. Zatwierdź dostęp ponownie w panelu: Wysyłka i płatności, przycisk „Połącz ponownie”.",
    },
  },
};
