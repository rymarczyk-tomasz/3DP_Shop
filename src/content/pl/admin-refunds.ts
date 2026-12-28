import type { PaymentStatus } from "@/generated/prisma/enums";

// Refunds in the admin panel, stage 10c: on an order and on a return request.

const statuses: Record<PaymentStatus, string> = {
  PENDING: "W toku",
  SUCCEEDED: "Wykonany",
  FAILED: "Nieudany",
  // A refund never has these two; they belong to the payment.
  PARTIALLY_REFUNDED: "Wykonany",
  REFUNDED: "Wykonany",
};

export const adminRefundsContent = {
  heading: "Zwroty pieniędzy",
  statuses,
  waiting: {
    held: "Sklep nie wyśle tej dyspozycji sam: wcześniejszy zwrot, zapisany jako nieudany, jednak doszedł. Sprawdź, czy ten jest jeszcze potrzebny. Jeśli tak, ponów go, a jeśli nie, zapisz go jako nieudany.",
    queued: "Operator jeszcze nie odpowiedział. Sklep ponawia tę samą dyspozycję automatycznie.",
    operator: "Operator ma tę dyspozycję. Wynik pojawi się tu po jego powiadomieniu.",
  },
  created: (date: string) => `Zlecony ${date}`,
  settled: (date: string) => `Pieniądze wyszły ${date}`,
  line: (name: string, quantity: number) => `${name} × ${quantity}`,
  shippingLine: "Dostawa",
  overpaymentLine: "Zwrot podwójnej wpłaty",
  reference: (reference: string) => `Przelew: ${reference}`,
  forReturn: (number: number) => `Zgłoszenie #${number}`,
  form: {
    button: "Zwrot pieniędzy",
    title: "Zwrot pieniędzy",
    description:
      "Pieniądze wrócą do klienta przez operatora płatności. Tej dyspozycji nie da się cofnąć.",
    transferDescription:
      "Najpierw zrób przelew na konto klienta w swoim banku. Tu zapisujesz, że pieniądze już wyszły, a klient dostanie e-mail.",
    itemsLegend: "Co zwracasz",
    quantity: (name: string) => `Ilość do zwrotu: ${name}`,
    left: (left: number, quantity: number) =>
      left === 0 ? "już zwrócone" : `do zwrotu: ${left} z ${quantity} szt.`,
    shipping: (amount: string) => `Zwróć też koszt dostawy (${amount})`,
    shippingDone: "Koszt dostawy jest już zwrócony.",
    amount: "Kwota zwrotu",
    nothing: "Wybierz produkt albo dostawę.",
    whole: "To zwróci całe zamówienie: dostanie status „Zwrócone”.",
    submit: (amount: string) => `Zwróć ${amount}`,
    transferSubmit: (amount: string) => `Zapisz zwrot ${amount}`,
    pending: "Zlecam zwrot…",
  },
  overpayment: {
    button: (amount: string) => `Zwróć podwójną wpłatę ${amount}`,
    title: "Podwójna wpłata",
    description: (amount: string) =>
      `Klient zapłacił za to zamówienie więcej niż raz. Zwrócisz drugą wpłatę, ${amount}, a zamówienie zostanie opłacone.`,
  },
  transfer: {
    day: "Data przelewu",
    reference: "Numer albo tytuł przelewu (opcjonalnie)",
    referenceHint: "Widoczny tylko w panelu.",
  },
  outcomes: {
    succeeded: "Zwrot wykonany. Klient dostanie e-mail.",
    pending: "Operator przyjął zwrot. Wynik pojawi się tu po jego powiadomieniu.",
    not_sent:
      "Zwrot jest zapisany, ale operator nie odpowiedział. Sklep sam ponowi dyspozycję. Nie zlecaj zwrotu drugi raz.",
  },
  retry: "Ponów teraz",
  resolve: {
    button: "Zapisz wynik ręcznie",
    title: "Wynik zwrotu",
    description: (amount: string) =>
      `Sprawdź zwrot ${amount} w panelu operatora i zapisz, co się z nim stało. Użyj tego tylko wtedy, gdy powiadomienie nie dociera.`,
    legend: "Co pokazuje panel operatora?",
    succeeded: "Pieniądze wyszły",
    failed: "Zwrotu nie ma albo jest odrzucony",
    failedLater:
      "Operator nie odpowiedział na tę dyspozycję, więc może się ona jeszcze pojawić. Jako nieudaną zapiszesz ją najwcześniej po 24 godzinach.",
    submit: "Zapisz wynik",
    done: "Wynik zwrotu zapisany.",
  },
};
