import type { PeriodPreset } from "@/lib/admin/report-paths";
import type { ChartStep } from "@/lib/admin/sales-figures";
import type { ReportKind } from "@/lib/types/admin-reports";

// Reports of the admin panel (/admin/raporty), stage 12d.

const noCode = "Bez kodu";
const afterRefunds = "Po zwrotach";

export const adminReportsContent = {
  title: "Raporty",
  lead: (from: string, to: string) => `${from} – ${to}, kwoty brutto`,
  period: {
    label: "Okres raportu",
    presets: {
      week: "7 dni",
      days30: "30 dni",
      month: "Ten miesiąc",
      previousMonth: "Poprzedni miesiąc",
      year: "Ten rok",
    } satisfies Record<PeriodPreset, string>,
    from: "Od",
    to: "Do",
    submit: "Pokaż",
    refused:
      "Nie można pokazać tego okresu. Wybierz dni najpóźniej do dziś, najwyżej 3 lata naraz. Poniżej widać ostatnie 30 dni.",
  },
  kpi: {
    sales: "Sprzedaż po zwrotach",
    salesHint: "produkty i dostawa",
    orders: "Opłacone zamówienia",
    averageBasket: (amount: string) => `Śr. koszyk ${amount}`,
    refunds: "Zwroty pieniędzy",
    refundsHint: "wypłacone w tym okresie",
    discounts: "Rabaty",
    discountsHint: "z kodów i zestawów",
  },
  chart: {
    heading: "Sprzedaż po zwrotach",
    units: { day: "zł / dzień", week: "zł / tydzień", month: "zł / miesiąc" } satisfies Record<
      ChartStep,
      string
    >,
    column: "Okres",
    empty: "Brak sprzedaży w tym okresie.",
    summary: (total: string) => `Sprzedaż w wybranym okresie, razem ${total}.`,
    range: (from: string, to: string) => `${from}–${to}`,
  },
  breakdown: {
    title: "Z czego składa się sprzedaż",
    items: "Produkty przed rabatami",
    codes: "Rabaty z kodów",
    bundles: "Rabaty na zestawy",
    shipping: "Dostawa",
    sold: "Opłacone zamówienia",
    refundedItems: "Zwroty za produkty",
    refundedShipping: "Zwroty za dostawę",
    net: "Sprzedaż po zwrotach",
  },
  // Under a table that is too long to show whole.
  limited: (count: number, total: number) =>
    `Pokazujemy ${count} pierwszych pozycji z ${total}. Wszystkie są w pliku CSV i w wierszu „Razem”.`,
  products: {
    title: "Najlepiej sprzedające się produkty",
    caption: "Produkty od najczęściej kupowanych, po odjęciu zwróconych sztuk",
    columns: ["Produkt", "Sprzedane szt.", "Zwrócone szt.", "Sprzedaż", "Zwroty", afterRefunds],
    total: "Razem produkty",
    // Why the total differs from the one of the sales.
    reconciliation: (products: string, shipping: string, sales: string) =>
      `Produkty ${products} + dostawa ${shipping} = sprzedaż po zwrotach ${sales}.`,
    empty: "W tym okresie nie było sprzedaży ani zwrotów produktów.",
  },
  codes: {
    title: "Kody rabatowe",
    caption: "Opłacone zamówienia według kodu rabatowego",
    columns: ["Kod", "Zamówienia", "Rabat z kodu", "Sprzedaż", "Zwroty", afterRefunds],
    noCode,
    freeShipping: "darmowa dostawa",
    total: "Razem",
    note: "Sprzedaż to cała wartość zamówień z dostawą, więc wiersz „Razem” jest równy sprzedaży w okresie.",
    empty: "W tym okresie nikt nie użył kodu.",
  },
  rules: {
    title: "Jak liczymy",
    items: [
      "Sprzedaż to opłacone zamówienia, w dniu wpłaty, a nie złożenia zamówienia. Zamówienia nieopłacone i anulowane się nie liczą, a spóźniona wpłata liczy się w dniu, w którym dotarła.",
      "Zwrot pieniędzy, cały albo częściowy, odejmujemy w dniu wypłaty, także gdy zamówienie opłacono w innym okresie. Dlatego wynik może być ujemny. Zwroty w toku jeszcze się nie liczą.",
      "Druga wpłata za to samo zamówienie nie jest sprzedażą, a jej odesłanie nie jest zwrotem.",
      "Kwoty pochodzą z zamówień, więc zmiana ceny lub nazwy produktu nie zmienia historii. Obniżki cen z promocji są już w cenie produktów, a rabaty pokazują tylko kody i zestawy.",
      "Kod na darmową dostawę ma rabat 0 zł, bo obniża tylko koszt dostawy. Licznik użyć w „Promocje i kody” bywa wyższy: obejmuje całą historię i zamówienia czekające na wpłatę.",
    ],
  },
  export: {
    buttons: {
      sales: "Pobierz sprzedaż CSV",
      products: "Pobierz produkty CSV",
      codes: "Pobierz kody CSV",
    } satisfies Record<ReportKind, string>,
    pending: "Przygotowuję plik…",
    done: "Plik CSV jest gotowy.",
    fileNames: {
      sales: "sprzedaz",
      products: "produkty",
      codes: "kody-rabatowe",
    } satisfies Record<ReportKind, string>,
    fileName: (report: string, from: string, to: string) => `raport-${report}-${from}_${to}.csv`,
    columns: {
      sales: [
        "Dzień",
        "Opłacone zamówienia",
        "Produkty przed rabatami (zł)",
        "Rabaty z kodów (zł)",
        "Rabaty na zestawy (zł)",
        "Dostawa (zł)",
        "Sprzedaż (zł)",
        "Zwroty za produkty (zł)",
        "Zwroty za dostawę (zł)",
        "Sprzedaż po zwrotach (zł)",
      ],
      products: [
        "Produkt",
        "SKU",
        "Sprzedane sztuki",
        "Zwrócone sztuki",
        "Sprzedaż bez dostawy (zł)",
        "Zwroty bez dostawy (zł)",
        "Po zwrotach (zł)",
      ],
      codes: [
        "Kod",
        "Opłacone zamówienia",
        "Rabat z kodu (zł)",
        "Sprzedaż z dostawą (zł)",
        "Zwroty (zł)",
        "Po zwrotach (zł)",
      ],
    } satisfies Record<ReportKind, readonly string[]>,
    noCode,
  },
};
