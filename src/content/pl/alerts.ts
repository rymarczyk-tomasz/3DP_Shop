import type { AlertKind } from "@/lib/alerts/kinds";
import type { CronJobName } from "@/lib/cron/job-names";
import { plural } from "./plural";

// Failures the owner has to know about: the card on the dashboard and the e-mails.

type AlertText = {
  title: string;
  // What it means for the shop and what to do. The same on the dashboard and in the e-mail.
  text: string;
  recovered: string;
};

const texts: Record<AlertKind, AlertText> = {
  email: {
    title: "Sklep nie wysyła e-maili",
    text: "Serwer poczty odrzuca wiadomości albo nie odpowiada, więc klienci nie dostają potwierdzeń. Sprawdź konto pocztowe i ustawienia SMTP, a potem użyj „Testuj połączenie” w „Wysyłce i płatnościach”. Zaległe e-maile sklep ponawia sam.",
    recovered: "E-maile znów wychodzą",
  },
  undelivered_emails: {
    title: "E-maile, które nie wyszły",
    text: "Sklep próbował kilka razy i przestał. Sprawdź adres klienta i użyj przy zamówieniu „Wyślij ponownie”.",
    recovered: "Nie ma już zaległych e-maili",
  },
  jobs: {
    title: "Zadania w tle nie działają",
    text: "Bez nich sklep nie ponawia e-maili, nie sprawdza płatności, nie zmienia cen promocji i nie śledzi paczek. Przekaż to osobie, która opiekuje się serwerem: trzeba sprawdzić kontener „cron”.",
    recovered: "Zadania w tle znów działają",
  },
  payments: {
    title: "Operator płatności nie odpowiada",
    text: "Klienci mogą nie móc zapłacić online, a wpłaty mogą pojawiać się z opóźnieniem. Sprawdź panel Przelewy24 i użyj „Testuj połączenie” w „Wysyłce i płatnościach”.",
    recovered: "Płatności online znów działają",
  },
  shipping: {
    title: "Furgonetka: połącz konto ponownie",
    text: "Sklep nie może odświeżyć dostępu do Furgonetki albo dostęp wkrótce wygaśnie. Bez tego nie nada paczek ani nie pobierze statusów przesyłek. Zatwierdź dostęp ponownie w panelu: Wysyłka i płatności, przycisk „Połącz ponownie”.",
    recovered: "Furgonetka jest połączona",
  },
  invoices: {
    title: "Fakturownia nie wystawia faktur",
    text: "Fakturownia nie odpowiada albo odmawia dostępu. Sklep ponawia próby sam. Jeśli to potrwa, sprawdź klucz API i konto Fakturowni oraz „Testuj połączenie” w „Wysyłce i płatnościach”.",
    recovered: "Faktury znów się wystawiają",
  },
  backup: {
    title: "Kopia zapasowa się nie udała",
    text: "Nocna kopia bazy i zdjęć nie dotarła do magazynu poza serwerem. Sklep działa, ale po awarii serwera stracisz dane od ostatniej udanej kopii. Przekaż to osobie, która opiekuje się serwerem: trzeba sprawdzić kontener „backup” i plik backup.env. Serwer sam próbuje co godzinę.",
    recovered: "Kopie zapasowe znów się udają",
  },
  admin_sign_in: {
    title: "Nieudane logowania do panelu",
    text: "Ktoś kilka razy podał złe hasło albo kod do konta administratora. Jeśli to nie Ty, zmień hasło. Samo konto jest chronione limitem prób i kodem z aplikacji.",
    recovered: "Od doby nie było kolejnych nieudanych logowań",
  },
};

const jobLabels: Record<CronJobName, string> = {
  "expire-unpaid-orders": "anulowanie nieopłaconych zamówień",
  "reconcile-payments": "sprawdzanie płatności",
  "revalidate-prices": "ceny promocji",
  "retry-post-payment": "ponawianie e-maili, faktur i zwrotów",
  "send-alerts": "powiadomienia o awariach",
  "sync-shipments": "statusy paczek",
  "request-reviews": "prośby o opinię",
  "refresh-integration-tokens": "dostęp do Furgonetki",
  retention: "usuwanie starych danych",
};

const emails = (count: number) => plural(count, { one: "e-mail", few: "e-maile", many: "e-maili" });

export const alertsContent = {
  texts,
  heading: "Wymaga uwagi",
  headingRecovered: "Znów działa",
  since: (date: string) => `Od ${date}`,
  jobs: {
    neverStarted: "Żadne zadanie jeszcze się nie uruchomiło.",
    list: (jobs: readonly CronJobName[]) =>
      `Bez udanego przebiegu: ${jobs.map((job) => jobLabels[job]).join(", ")}.`,
  },
  undelivered: {
    count: (count: number) => `${count} ${emails(count)} do wysłania ręcznie.`,
    orders: "Zamówienia:",
  },
  email: {
    subject: (title: string) => `[3DP] ${title}`,
    // Sent once e-mail works again, because nothing could be sent before.
    recovered: {
      subject: "[3DP] E-maile znów wychodzą",
      body: "Sklep przez pewien czas nie mógł wysyłać e-maili, a teraz znów może. Zaległe wiadomości wysyła sam; te, które się nie udały, znajdziesz na pulpicie panelu.",
    },
    link: "Otwórz panel",
  },
};
