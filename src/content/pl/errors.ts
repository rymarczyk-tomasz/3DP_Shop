export const errorPages = {
  notFound: {
    code: "404",
    metaTitle: "Nie znaleziono strony | 3DP",
    title: "Nie znaleziono strony",
    text: "Tej strony nie ma albo zmieniła adres.",
    searchHint: "Poszukaj produktu albo wybierz kategorię:",
    home: "Strona główna",
    panelText: "Nie ma takiej pozycji w panelu. Mogła zostać usunięta.",
    dashboard: "Wróć na pulpit",
  },
  failure: {
    code: "500",
    title: "Coś poszło nie tak",
    text: "To błąd po naszej stronie. Spróbuj ponownie za chwilę. Zawartość koszyka i złożone zamówienia są bezpieczne.",
    retry: "Spróbuj ponownie",
    home: "Strona główna",
    reference: (digest: string) => `Numer błędu: ${digest}`,
  },
};
