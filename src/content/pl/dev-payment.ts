// Development only: the mock operator's payment page.
export const devPaymentContent = {
  metaTitle: "Symulacja płatności | 3DP (dev)",
  heading: "Symulacja płatności",
  notice: "Testowy operator płatności. Żadne pieniądze nie są pobierane.",
  order: (number: number) => `Zamówienie ${number}`,
  amount: "Kwota",
  succeed: "Płatność udana",
  fail: "Płatność odrzucona",
  wrongAmount: "Udana, ale z inną kwotą",
  wrongAmountHint: "Sprawdza, czy sklep odrzuci płatność niezgodną z zamówieniem.",
};
