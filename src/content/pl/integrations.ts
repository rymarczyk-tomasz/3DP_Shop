// Integration connection pages and alerts, shown to the shop owner.
export const integrationsContent = {
  callback: {
    title: "Połączenie z Furgonetką",
    connected: "Gotowe. Sklep jest połączony z kontem Furgonetki. Możesz zamknąć tę kartę.",
    sandboxNote: "To konto testowe (sandbox): przesyłki nie są realizowane.",
    denied:
      "Dostęp nie został zatwierdzony. Uruchom ponownie npm run furgonetka:connect, jeśli chcesz połączyć konto.",
    invalidState:
      "Link wygasł albo jest nieprawidłowy. Wygeneruj nowy poleceniem npm run furgonetka:connect.",
    failed:
      "Nie udało się połączyć z Furgonetką. Spróbuj ponownie poleceniem npm run furgonetka:connect.",
    tooManyRequests: "Zbyt wiele prób. Spróbuj ponownie za kilka minut.",
  },
  alerts: {
    furgonetkaReauth: {
      subject: "[3DP] Furgonetka: połącz konto ponownie",
      body: "Sklep nie może odświeżyć dostępu do Furgonetki albo dostęp wkrótce wygaśnie. Bez tego nie nada paczek ani nie pobierze statusów przesyłek. Zatwierdź dostęp ponownie (npm run furgonetka:connect; od Etapu 12 przycisk „Połącz z Furgonetką” w panelu).",
    },
  },
};
