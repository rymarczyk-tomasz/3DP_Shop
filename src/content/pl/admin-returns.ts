import type { ReturnEvidence } from "@/generated/prisma/enums";
import type { ReturnTab } from "@/lib/types/admin-returns";

// /admin/zwroty, stage 10c. Names of types and statuses come from ./returns.

const tabs: Record<ReturnTab, string> = { open: "Otwarte", closed: "Zamknięte" };

const evidence: Record<ReturnEvidence, string> = {
  GOODS: "Towar dotarł",
  PROOF_OF_SENDING: "Klient pokazał dowód odesłania",
};

export const adminReturnsContent = {
  title: "Zwroty i reklamacje",
  tabs: { label: "Zgłoszenia", ...tabs },
  pagination: "Strony zgłoszeń",
  list: {
    caption: "Lista zgłoszeń",
    number: "Nr",
    type: "Rodzaj",
    customer: "Klient",
    order: "Zamówienie",
    date: "Zgłoszone",
    deadline: "Termin",
    status: "Status",
    anonymized: "dane usunięte",
    empty: { open: "Żadne zgłoszenie nie czeka.", closed: "Nie ma zamkniętych zgłoszeń." },
    open: (number: number) => `Otwórz zgłoszenie ${number}`,
  },
  deadline: {
    refund: (day: string) => `Zwróć do ${day}`,
    reply: (day: string) => `Odpowiedz do ${day}`,
    held: "Zwrot wstrzymany",
    overdue: "po terminie",
    none: "–",
  },
  details: {
    back: "Wszystkie zgłoszenia",
    created: (date: string) => `Zgłoszone ${date}`,
    order: "Zamówienie",
    orderLink: (number: number) => `Zamówienie #${number}`,
    deadline: "Termin",
    refundRule: "14 dni od otrzymania oświadczenia o odstąpieniu.",
    replyRule: "14 dni od otrzymania reklamacji.",
    heldRule: "Czeka na towar albo dowód jego odesłania. Potem zwróć pieniądze bez zwłoki.",
    late: (date: string) =>
      `Oświadczenie wpłynęło po terminie: 14 dni od dostarczenia minęło ${date}. Sprawdź datę odbioru u przewoźnika i zdecyduj, czy je uznać.`,
    noDeadline: "Nic nie czeka na termin.",
    held: (date: string) => `Zwrot wstrzymany ${date}`,
    evidence: (kind: ReturnEvidence, date: string) => `${evidence[kind]}, ${date}`,
    items: "Zgłoszone produkty",
    quantity: (count: number) => `${count} szt.`,
    reason: "Opis klienta",
    decision: "Odpowiedź do klienta",
    decidedAt: (date: string) => `Decyzja ${date}`,
  },
  actions: {
    heading: "Akcje",
    accept: {
      button: "Uznaj zgłoszenie",
      title: "Uznać zgłoszenie?",
      description: "Klient dostanie e-mail z decyzją i Twoją wiadomością.",
      label: "Wiadomość do klienta",
      hint: "Przy zwrocie podaj adres do odesłania i jak zapakować towar. Przy reklamacji napisz, co zrobisz: naprawa, wymiana albo zwrot pieniędzy.",
      submit: "Uznaj i wyślij e-mail",
      done: "Zgłoszenie uznane.",
    },
    reject: {
      button: "Odrzuć zgłoszenie",
      title: "Odrzucić zgłoszenie?",
      description:
        "Klient dostanie e-mail z decyzją i uzasadnieniem. Odstąpienia złożonego w terminie zwykle nie można odrzucić.",
      label: "Uzasadnienie dla klienta",
      hint: "Napisz, dlaczego odrzucasz zgłoszenie i co klient może zrobić dalej.",
      submit: "Odrzuć i wyślij e-mail",
      done: "Zgłoszenie odrzucone.",
    },
    hold: "Wstrzymaj zwrot do odesłania towaru",
    holdDone: "Zwrot wstrzymany do otrzymania towaru albo dowodu odesłania.",
    resume: "Nie wstrzymuj zwrotu",
    resumeDone: "Zwrot nie jest już wstrzymany.",
    goodsArrived: "Towar dotarł",
    proofOfSending: "Jest dowód odesłania",
    evidenceDone: "Zapisane.",
    close: {
      button: "Rozlicz bez zwrotu pieniędzy",
      title: "Rozliczone bez zwrotu?",
      description:
        "Użyj po naprawie, wymianie albo gdy pieniądze wróciły wcześniej. Klient nie dostanie e-maila.",
      submit: "Tak, rozliczone",
      done: "Zgłoszenie rozliczone.",
    },
  },
};
