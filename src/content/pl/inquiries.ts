import type { InquiryFailure } from "@/lib/types/inquiries";

// The form of /na-zamowienie, stage 12c.

const errors: Record<InquiryFailure, string> = {
  invalid_input: "Sprawdź wpisane dane i spróbuj ponownie.",
  file_too_large: "Zdjęcie jest za duże. Limit to 10 MB.",
  photos_too_large: "Zdjęcia są razem za duże. Limit to 25 MB.",
  unsupported_type: "To nie jest zdjęcie JPG, PNG ani WebP.",
  too_many_photos: "Możesz dodać najwyżej 5 zdjęć.",
  too_many_pixels: "Zdjęcie ma za dużo pikseli. Limit to 50 megapikseli.",
  broken: "Nie da się odczytać tego zdjęcia. Zapisz je ponownie i spróbuj jeszcze raz.",
  rate_limited:
    "Mamy teraz za dużo zapytań. Spróbuj ponownie za godzinę albo napisz do nas e-mail.",
  forbidden: "Odśwież stronę i spróbuj ponownie.",
  busy: "Formularz jest chwilowo zajęty. Spróbuj ponownie za minutę.",
  server_error: "Nie udało się wysłać zapytania. Spróbuj ponownie za chwilę.",
};

export const inquiryContent = {
  heading: "Wyślij zapytanie",
  description: "Opis potrzeby",
  descriptionHint:
    "Napisz, co ma się zmieścić, jakie są wymiary i gdzie uchwyt ma wisieć. Nie podawaj numerów seryjnych ani numeru pozwolenia.",
  equipment: "Co chcesz przechowywać (opcjonalnie)",
  equipmentHint: "Na przykład: 4 magazynki, latarka, nauszniki.",
  email: "E-mail",
  phone: "Telefon (opcjonalnie)",
  photos: {
    legend: "Zdjęcia (opcjonalnie)",
    add: "Dodaj zdjęcia",
    limits: "Do 5 zdjęć JPG, PNG lub WebP, po 10 MB, razem 25 MB.",
    privacy:
      "Pokaż miejsce montażu albo szkic z wymiarami. Usuwamy z plików lokalizację i dane aparatu, a zdjęcia widzi tylko sklep.",
    list: "Wybrane zdjęcia",
    remove: (name: string) => `Usuń zdjęcie ${name}`,
    refused: (name: string, reason: string) => `${name}: ${reason}`,
  },
  personalData:
    "Podane dane wykorzystamy tylko do odpowiedzi na zapytanie i przygotowania wyceny. Jeśli nie zamówisz, usuniemy je po 12 miesiącach. Więcej w dokumencie:",
  privacyPolicy: "Polityka prywatności",
  submit: "Wyślij zapytanie",
  submitting: "Wysyłam…",
  sent: (number: number) =>
    `Dziękujemy, mamy Twoje zapytanie nr ${number}. Odpowiemy na podany adres e-mail.`,
  errors,
  validation: {
    description: "Opisz, czego potrzebujesz (co najmniej 20 znaków).",
    descriptionTooLong: "Opis może mieć najwyżej 3000 znaków.",
    equipmentTooLong: "Wpisz najwyżej 200 znaków.",
  },
};
