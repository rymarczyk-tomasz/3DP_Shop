// The model withdrawal form (annex 2 to the Polish Consumer Rights Act).
// TODO(owner): the lawyer checks the wording and the address for returns (docs/LEGAL-TODO.md,
// point 12).
export const withdrawalFormContent = {
  path: "/formularz-odstapienia",
  linkLabel: "Wzór formularza odstąpienia od umowy (do druku)",
  title: "Formularz odstąpienia od umowy",
  metaTitle: "Wzór formularza odstąpienia od umowy | 3DP",
  metaDescription:
    "Wzór formularza odstąpienia od umowy zawartej w sklepie 3DP. Wydrukuj go, wypełnij i odeślij albo złóż oświadczenie własnymi słowami, na przykład e-mailem.",
  intro:
    "Wypełnij i odeślij ten formularz tylko wtedy, gdy chcesz odstąpić od umowy. Nie musisz z niego korzystać: wystarczy każde jednoznaczne oświadczenie, na przykład e-mail.",
  print: "Drukuj",
  addressee: "Adresat:",
  email: (email: string) => `E-mail: ${email}`,
  statement:
    "Ja/My(*) niniejszym informuję/informujemy(*) o moim/naszym odstąpieniu od umowy sprzedaży następujących rzeczy(*):",
  fields: [
    "Numer zamówienia (nieobowiązkowo):",
    "Data zawarcia umowy(*)/odbioru(*):",
    "Imię i nazwisko konsumenta(-ów):",
    "Adres konsumenta(-ów):",
    "Podpis konsumenta(-ów), tylko jeżeli formularz jest przesyłany w wersji papierowej:",
    "Data:",
  ],
  footnote: "(*) Niepotrzebne skreślić.",
};
