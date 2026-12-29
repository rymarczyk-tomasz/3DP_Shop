import type {
  NotificationKind,
  OrderStatus,
  PaymentStatus,
  ShipmentStatus,
} from "@/generated/prisma/enums";
import type { LabelRefusal, OrderActionRefusal } from "@/lib/types/admin-orders";
import { adminFailures } from "./admin";
import { orderStatusLabels } from "./ui";

// /admin/zamowienia, stage 10b.

// Values of ?status= in the address.
export const orderStatusSlugs: Record<OrderStatus, string> = {
  NEW: "nowe",
  AWAITING_PAYMENT: "oczekujace",
  PAID: "oplacone",
  IN_PROGRESS: "w-realizacji",
  SHIPPED: "wyslane",
  DELIVERED: "dostarczone",
  CANCELLED: "anulowane",
  REFUNDED: "zwrocone",
};

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  PENDING: "Oczekuje",
  SUCCEEDED: "Zaksięgowana",
  FAILED: "Nieudana",
  PARTIALLY_REFUNDED: "Częściowo zwrócona",
  REFUNDED: "Zwrócona",
};

export const shipmentStatusLabels: Record<ShipmentStatus, string> = {
  CREATED: "Nadana",
  IN_TRANSIT: "W drodze",
  READY_FOR_PICKUP: "Czeka na odbiór",
  DELIVERED: "Dostarczona",
  RETURNED: "Zwrócona do nadawcy",
  EXCEPTION: "Problem z doręczeniem",
};

const emailKindLabels: Record<NotificationKind, string> = {
  ORDER_PLACED: "Potwierdzenie zamówienia",
  ORDER_PAID: "Zamówienie opłacone",
  ORDER_IN_PROGRESS: "Zamówienie w realizacji",
  ORDER_CANCELLED: "Zamówienie anulowane",
  ORDER_SHIPPED: "Zamówienie wysłane",
  RETURN_RECEIVED: "Potwierdzenie zgłoszenia zwrotu",
  ADMIN_LATE_PAYMENT: "Do Ciebie: spóźniona płatność",
  ADMIN_AMOUNT_MISMATCH: "Do Ciebie: niezgodna kwota płatności",
  ADMIN_DUPLICATE_PAYMENT: "Do Ciebie: podwójna płatność",
  ADMIN_UNRECORDED_PARCEL: "Do Ciebie: dodatkowa paczka w systemie wysyłkowym",
  ADMIN_RETURN_RECEIVED: "Do Ciebie: nowe zgłoszenie zwrotu",
  ORDER_REFUNDED: "Zwrot pieniędzy",
  ADMIN_REFUND_PROBLEM: "Do Ciebie: zwrot pieniędzy wymaga uwagi",
  RETURN_ACCEPTED: "Zgłoszenie uznane",
  RETURN_REJECTED: "Zgłoszenie odrzucone",
  INVOICE_READY: "Faktura",
  ADMIN_INVOICE_PROBLEM: "Do Ciebie: faktura wymaga uwagi",
};

// OrderEvent.type. The technical message of an event stays in the database.
const eventLabels: Record<string, string> = {
  CREATED: "Zamówienie złożone",
  PAYMENT_STARTED: "Płatność rozpoczęta",
  PAYMENT_START_FAILED: "Nie udało się rozpocząć płatności",
  PAYMENT_FAILED: "Płatność nieudana",
  PAYMENT_AMOUNT_MISMATCH: "Wpłata z inną kwotą niż zamówienie",
  PAYMENT_EXPIRED: "Anulowane: minął termin płatności",
  DUPLICATE_PAYMENT: "Podwójna wpłata",
  PAID: "Płatność zaksięgowana",
  LATE_PAYMENT: "Spóźniona wpłata: zamówienie przywrócone",
  NOTE_CHANGED: "Notatka zmieniona",
  MESSAGE_SENT: "Wiadomość do klienta wysłana",
  MESSAGE_FAILED: "Nie udało się wysłać wiadomości do klienta",
  UNRECORDED_PARCEL: "Dodatkowa paczka w systemie wysyłkowym: sprawdź ją i anuluj",
  SHIPPING_UNCERTAIN:
    "System wysyłkowy wcześniej nie odpowiedział: sprawdź, czy nie ma w nim paczki",
  EMAIL_RESENT: "Ponowna wysyłka e-maila",
  REFUND_CREATED: "Zwrot pieniędzy zlecony",
  REFUND_SUCCEEDED: "Zwrot pieniędzy wykonany",
  REFUND_FAILED: "Zwrot pieniędzy nieudany",
  RETURN_ACCEPTED: "Zgłoszenie uznane",
  RETURN_REJECTED: "Zgłoszenie odrzucone",
  RETURN_REFUND_HELD: "Zwrot wstrzymany do odesłania towaru",
  RETURN_REFUND_RESUMED: "Zwrot nie jest już wstrzymany",
  RETURN_EVIDENCE_GOODS: "Zwracany towar dotarł",
  RETURN_EVIDENCE_PROOF_OF_SENDING: "Klient pokazał dowód odesłania",
  RETURN_CLOSED: "Zgłoszenie rozliczone bez zwrotu pieniędzy",
  INVOICE_REQUESTED: "Faktura zlecona",
  INVOICE_ISSUED: "Faktura wystawiona",
  CORRECTION_ISSUED: "Faktura korygująca wystawiona",
  INVOICE_FAILED: "Nie udało się wystawić dokumentu",
  INVOICE_NOT_NEEDED: "Faktura niepotrzebna: całe zamówienie zwrócone",
  INVOICE_KSEF_ACCEPTED: "KSeF przyjął dokument",
  INVOICE_KSEF_REJECTED: "KSeF odrzucił dokument",
  INVOICE_KSEF_OFFLINE: "Dokument wystawiony offline, czeka na przekazanie do KSeF",
  INVOICE_KSEF_DEMO: "Dokument wysłany tylko do KSeF DEMO",
};

export function orderEventLabel(type: string): string {
  const status = /^STATUS_(.+)$/.exec(type)?.[1];
  if (status && status in orderStatusLabels) {
    return `Status: ${orderStatusLabels[status as OrderStatus]}`;
  }
  return eventLabels[type] ?? type;
}

const refusals: Record<OrderActionRefusal, string> = {
  not_found: "Nie ma już takiego zamówienia.",
  status_changed: "Stan zamówienia zmienił się w międzyczasie. Sprawdź go i spróbuj ponownie.",
  already_paid: "Ta wpłata jest już potwierdzona.",
  paid_meanwhile:
    "Płatność właśnie dotarła, więc zamówienie jest opłacone i nie zostało anulowane.",
  payment_problem:
    "Operator ma wpłatę, która nie zgadza się z zamówieniem. Wyjaśnij ją w panelu operatora, zanim anulujesz zamówienie.",
  payment_check_failed:
    "Nie udało się sprawdzić u operatora, czy klient zapłacił. Zamówienie nie zostało anulowane. Spróbuj za chwilę.",
  already_shipped: "Ta paczka jest już nadana.",
  shipping_in_progress:
    "System wysyłkowy mógł już przyjąć tę paczkę. Użyj „Nadaj paczkę”, a jeśli to nie pomoże, odczekaj 5 minut i sprawdź ją w jego panelu.",
  refund_pending:
    "Zwrot części produktów jest w toku, więc nie wiadomo jeszcze, co wysłać. Poczekaj na jego wynik albo zapisz go ręcznie w sekcji „Zwroty pieniędzy”.",
  missing_address: "Zamówienie nie ma pełnego adresu dostawy.",
  missing_pickup_point: "Zamówienie nie ma wybranego paczkomatu.",
  provider_error:
    "System wysyłkowy nie przyjął paczki albo nie odpowiada. Zamówienie zostaje bez zmian. Spróbuj ponownie za chwilę.",
  customer_removed: "Dane klienta są usunięte, więc nie można do niego napisać.",
  email_failed: "Nie udało się wysłać e-maila. Spróbuj ponownie za chwilę.",
  email_not_failed: "Ten e-mail nie wymaga już wysyłki.",
  refund_changed:
    "Zwroty tego zamówienia zmieniły się po otwarciu strony. Sprawdź listę zwrotów, zanim spróbujesz ponownie.",
  refund_invalid: "Tych produktów albo dostawy nie można już zwrócić. Sprawdź wybrane ilości.",
  refund_exceeds_payment: "Suma zwrotów byłaby większa niż wpłata klienta.",
  refund_not_covering:
    "Zwrot ze zgłoszenia musi objąć wszystkie zgłoszone sztuki. Jeśli część z nich jest w innym zwrocie w toku, poczekaj na jego wynik.",
  refund_on_hold:
    "Zwrot za te sztuki jest wstrzymany w zgłoszeniu klienta. Najpierw zakończ tam wstrzymanie.",
  refund_held:
    "Zwrot nie został wysłany: wcześniejszy zwrot, zapisany jako nieudany, w międzyczasie jednak doszedł. Sprawdź listę zwrotów i zdecyduj, czy ten jest jeszcze potrzebny.",
  refund_unanswered:
    "Operator nie odpowiedział, więc zwrot może się jeszcze pojawić. Jako nieudany zapiszesz go po 24 godzinach od zlecenia i co najmniej godzinę po ostatniej próbie.",
  refund_while_shipping:
    "Ta paczka jest właśnie nadawana. Odczekaj 5 minut i sprawdź zamówienie, zanim zwrócisz całość.",
  refund_unavailable: "Operator tej płatności nie jest skonfigurowany, więc zwrot jest niemożliwy.",
  refund_rejected:
    "Operator odrzucił zwrot i klient nie dostał pieniędzy. Sprawdź przyczynę w panelu operatora, zanim spróbujesz ponownie.",
  refund_settled: "Ten zwrot ma już wynik albo czeka na odpowiedź operatora.",
  refund_in_progress: "Sklep właśnie pyta operatora o ten zwrot. Spróbuj ponownie za 2 minuty.",
  transfer_date_invalid: "Data przelewu nie może być z przyszłości ani sprzed złożenia zamówienia.",
  invoice_exists: "To zamówienie ma już fakturę.",
  invoice_in_progress:
    "Faktura jest właśnie wystawiana albo Fakturownia nie odpowiedziała. Odśwież stronę za chwilę i sprawdź jej stan w sekcji „Faktury”.",
  invoice_unavailable: "Wystawianie faktur nie jest skonfigurowane.",
  invoice_refused: "Dokument nie powstał. Przyczyna jest w sekcji „Faktury”.",
  invoice_too_soon: "Stan był sprawdzany przed chwilą. Spróbuj ponownie za minutę.",
  invoice_no_answer: "Fakturownia nie odpowiada. Spróbuj ponownie za kilka minut.",
  return_not_found: "Nie ma już takiego zgłoszenia.",
  return_changed: "Stan zgłoszenia zmienił się w międzyczasie. Sprawdź go i spróbuj ponownie.",
};

const labelRefusals: Record<LabelRefusal, string> = {
  label_missing: "To zamówienie nie ma etykiety.",
  label_failed: "Etykieta nie jest jeszcze gotowa. Spróbuj ponownie za chwilę.",
};

export const adminOrdersContent = {
  title: "Zamówienia",
  orderTitle: (number: number) => `Zamówienie #${number}`,
  failures: adminFailures,
  tabs: { label: "Status zamówień", all: "Wszystkie" },
  list: {
    caption: "Lista zamówień",
    number: "Nr",
    customer: "Klient",
    date: "Data",
    amount: "Kwota",
    status: "Status",
    anonymized: "dane usunięte",
    empty: "Brak zamówień o tym statusie.",
    open: (number: number) => `Otwórz zamówienie ${number}`,
  },
  pagination: {
    label: "Strony zamówień",
  },
  search: {
    label: "Szukaj zamówienia",
    placeholder: "Nr, klient, e-mail…",
    tooShort: "Wpisz numer albo co najmniej 2 znaki.",
  },
  export: {
    button: "Eksport CSV",
    pending: "Przygotowuję plik…",
    done: "Plik CSV jest gotowy.",
    fileName: (date: string) => `zamowienia-${date}.csv`,
    columns: {
      number: "Numer",
      createdAt: "Data zamówienia",
      paidAt: "Data opłacenia",
      status: "Status",
      payment: "Płatność",
      items: "Produkty (zł)",
      discount: "Rabat (zł)",
      discountCode: "Kod rabatowy",
      shipping: "Dostawa (zł)",
      total: "Razem (zł)",
      customer: "Klient",
      email: "E-mail",
    },
  },
  details: {
    back: "Wszystkie zamówienia",
    placed: (date: string) => `Złożone ${date}`,
    customer: "Klient",
    account: "Klient z kontem",
    guest: "Zakup bez konta",
    openCustomer: "Dane i zamówienia klienta",
    anonymized: "Dane klienta usunięte",
    delivery: "Dostawa",
    dispatch: (days: number) => (days <= 2 ? "Wysyłka w 24–48 h" : `Wysyłka w ${days} dni`),
    trackingNumber: "Numer przesyłki",
    track: "Śledź przesyłkę",
    newWindow: "(otwiera się w nowej karcie)",
    payment: "Płatność",
    paidAt: (date: string) => `Zaksięgowano ${date}`,
    deadline: (date: string) => `Termin wpłaty: ${date}`,
    payments: "Próby płatności",
    invoice: "Dane do faktury",
    nip: (nip: string) => `NIP ${nip}`,
    products: "Produkty",
    sku: (sku: string) => `SKU ${sku}`,
    quantity: (quantity: number) => `${quantity} szt.`,
    itemsTotal: "Produkty",
    shipping: "Dostawa",
    total: "Razem",
    returns: "Zwroty i reklamacje",
    history: "Historia",
  },
  actors: {
    admin: "Admin",
    customer: "Klient",
    guest: "Klient bez konta",
    webhook: "Operator (powiadomienie)",
    cron: "Zadanie automatyczne",
    system: "Sklep",
  },
  actions: {
    heading: "Akcje",
    pending: "Chwila…",
    back: "Wróć",
    refusals,
    startProgress: "Rozpocznij realizację",
    progressStarted: "Zamówienie jest w realizacji.",
    transfer: {
      button: "Potwierdź przelew",
      title: "Potwierdź przelew",
      description: (amount: string) =>
        `Potwierdź tylko wtedy, gdy na koncie jest cała kwota: ${amount}.`,
      late: "Zamówienie jest anulowane. Po potwierdzeniu wróci do realizacji jako opłacone.",
      submit: "Tak, wpłynęła cała kwota",
      done: "Przelew potwierdzony. Zamówienie jest opłacone.",
      restored: "Przelew potwierdzony. Zamówienie zostało przywrócone jako opłacone.",
    },
    ship: {
      button: "Nadaj paczkę",
      title: "Nadaj paczkę",
      description:
        "Zamówimy przesyłkę w systemie wysyłkowym (opłata według jego cennika) i wyślemy klientowi e-mail z numerem.",
      submit: "Nadaj paczkę",
      pending: "Nadaję, to może potrwać do pół minuty…",
      done: "Paczka nadana.",
      unweighed: (skus: string) =>
        `Brak wagi w produktach: ${skus}. Przyjęliśmy 500 g na sztukę, więc sprawdź, czy nie będzie dopłaty.`,
    },
    manual: {
      button: "Wpisz numer przesyłki",
      title: "Numer przesyłki",
      description:
        "Dla paczki nadanej poza systemem wysyłkowym. Zamówienie dostanie status „Wysłane”, a klient e-mail z numerem.",
      number: "Numer przesyłki",
      url: "Link do śledzenia (opcjonalnie)",
      urlHint: "Pełny adres zaczynający się od https://",
      submit: "Zapisz i oznacz jako wysłane",
      done: "Numer zapisany. Zamówienie jest wysłane.",
    },
    deliver: {
      button: "Oznacz jako dostarczone",
      title: "Paczka dostarczona?",
      description: "Od tej chwili liczy się termin na zwrot. Klient nie dostanie e-maila.",
      submit: "Tak, dostarczona",
      done: "Zamówienie jest dostarczone.",
    },
    cancel: {
      button: "Anuluj zamówienie",
      title: "Anulować zamówienie?",
      description:
        "Klient dostanie e-mail bez podania powodu, a użyty kod rabatowy wróci do puli. Najpierw sprawdzimy u operatora, czy nie zapłacił.",
      transferDescription:
        "Klient dostanie e-mail bez podania powodu, a użyty kod rabatowy wróci do puli. Najpierw sprawdź na koncie, czy przelew nie dotarł.",
      submit: "Anuluj zamówienie",
      done: "Zamówienie anulowane.",
    },
    message: {
      button: "Napisz do klienta",
      title: "Napisz do klienta",
      description: (email: string) =>
        `Na adres ${email}. Kopię dostaniesz na swój e-mail. Sklep nie zapisuje treści.`,
      label: "Treść wiadomości",
      submit: "Wyślij",
      pending: "Wysyłam…",
      done: "Wiadomość wysłana.",
      withoutCopy: "Wiadomość wysłana do klienta, ale kopia do Ciebie nie dotarła.",
    },
    mock: {
      heading: "Przesyłka testowa (tylko development)",
      label: "Status przesyłki",
      submit: "Ustaw status",
      done: "Status przesyłki zmieniony.",
    },
  },
  emails: {
    heading: "Nieudane e-maile",
    kinds: emailKindLabels,
    lastAttempt: (date: string) => `Ostatnia próba: ${date}`,
    resend: "Wyślij ponownie",
    resendKind: (kind: string) => `Wyślij ponownie: ${kind}`,
    done: "E-mail wysłany.",
  },
  label: {
    button: "Pobierz etykietę",
    pending: "Pobieram…",
    done: "Etykieta pobrana.",
    fileName: (number: number) => `etykieta-${number}.pdf`,
    refusals: labelRefusals,
  },
  note: {
    label: "Notatka wewnętrzna",
    hint: "Widoczna tylko w panelu. Usuwa się razem z danymi klienta.",
    save: "Zapisz notatkę",
    saving: "Zapisuję…",
    saved: "Notatka zapisana.",
    notFound: "Nie ma już takiego zamówienia.",
  },
};

// For useAdminAction(): every answer of an action on an order, a refund or a return.
export const orderActionErrors = { ...adminFailures, ...refusals };
