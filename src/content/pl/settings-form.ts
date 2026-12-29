import type { SettingsActionRefusal } from "@/lib/types/admin-settings";
import { adminFailures } from "./admin";

// /admin/ustawienia, stage 12b.

export const settingsActionErrors: Record<
  keyof typeof adminFailures | SettingsActionRefusal,
  string
> = {
  ...adminFailures,
  settings_changed:
    "Te dane zmieniono w międzyczasie, na przykład w innej karcie. Wczytaj zapisaną wersję i wprowadź zmiany jeszcze raz.",
  not_confirmed:
    "Hasło albo kod z aplikacji się nie zgadza. Każdy kod działa raz, więc przy kolejnej próbie poczekaj na nowy.",
  email_taken: "Ten adres ma już konto w sklepie.",
  same_email: "To jest obecny adres.",
  invalid_token: "Link wygasł, został już użyty albo jest z innego konta. Zacznij jeszcze raz.",
  placeholders_left:
    "W tekście są jeszcze miejsca do uzupełnienia w nawiasach kwadratowych, np. [NIP]. Uzupełnij je, zapisz i opublikuj.",
  photo_missing: "Tego zdjęcia nie ma już na serwerze. Usuń je i dodaj ponownie.",
  nothing_to_publish: "Nie ma zapisanych zmian do opublikowania.",
};

export const settingsFormContent = {
  title: "Ustawienia sklepu",
  back: "Ustawienia sklepu",
  company: {
    title: "Dane firmy",
    intro:
      "Pokazujemy je w stopce, na stronie Kontakt i w szablonach regulaminu. Zostaw wszystkie pola puste, jeśli sklep ma ich jeszcze nie pokazywać.",
    name: "Pełna nazwa firmy",
    nip: "NIP",
    regon: "REGON (opcjonalnie)",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
  },
  contact: {
    title: "Kontakt dla klientów",
    intro: "W stopce, na stronie Kontakt i w e-mailach. Puste pole znika ze sklepu.",
    email: "E-mail",
    phone: "Telefon",
  },
  shop: {
    title: "Strona sklepu",
    infoBarText: "Tekst na końcu paska nad nagłówkiem",
    infoBarHint:
      "Puste pole: „Projekt i druk 3D w Polsce”. Próg darmowej dostawy i czas wysyłki ustawiasz w „Wysyłka i płatności”.",
    score: "Ocena na Allegro (0–5)",
    count: "Liczba opinii na Allegro",
    ratingHint: "Przepisz z profilu sprzedawcy. Puste pola: strona główna nie pokazuje oceny.",
  },
  producer: {
    title: "Producent (GPSR)",
    intro:
      "Te dane pokazujemy na stronie każdego produktu, w części „Bezpieczeństwo produktu”. Wypełnij wszystkie pola albo zostaw wszystkie puste.",
    missing:
      "Brakuje danych producenta. Strony produktów ich nie pokazują, a przepisy o bezpieczeństwie produktów (GPSR) wymagają ich w sprzedaży online.",
    copy: "Wpisz dane firmy i kontakt",
    copyHint: "Sprawdź je przed zapisaniem: producentem może być inna firma.",
    name: "Nazwa producenta lub marki",
    street: "Ulica i numer",
    postalCode: "Kod pocztowy",
    city: "Miejscowość",
    email: "E-mail producenta",
  },
  notifications: {
    title: "Powiadomienia dla sklepu",
    emails: "Adresy e-mail",
    hint: "Jeden adres w wierszu, najwyżej 5. Puste pole: adres ADMIN_NOTIFY_EMAIL z pliku .env.",
    newOrders: "E-mail o każdym nowym zamówieniu",
    newOrdersHint:
      "Po opłaceniu online albo od razu po złożeniu zamówienia z przelewem. Tylko numer, kwota i link do panelu.",
  },
  links: {
    homeTitle: "Strona główna",
    homeText: "Zdjęcie, hasło i przyciski pierwszej karty.",
    homeOpen: "Zmień pierwszą kartę",
    bankTitle: "Konto do przelewów",
    bankReady: (ending: string) => `Klienci wpłacają na konto kończące się na ${ending}.`,
    bankMissing: "Brak numeru konta, więc przelewu nie ma w kasie.",
    bankOpen: "Zmień konto",
    documentsTitle: "Regulamin i dokumenty",
    documentPublished: (version: string) => `wersja ${version}`,
    documentTemplate: "szablon",
    documentDraft: "niepublikowane zmiany",
    emailTitle: "Login administratora",
    emailOpen: "Zmień adres e-mail",
  },
  confirmation: {
    intro: "Ta zmiana wymaga hasła i kodu z aplikacji.",
    password: "Hasło do panelu",
    code: "Kod z aplikacji (6 cyfr)",
  },
  bank: {
    title: "Konto do przelewów",
    intro:
      "Ten numer dostają klienci, którzy płacą przelewem. Po każdej zmianie wyślemy e-mail na adres administratora i na adresy powiadomień.",
    earlierOrders:
      "Zmiana dotyczy też zamówień, które czekają na wpłatę: ich strona pokaże nowe dane, ale klient mógł już dostać e-mail ze starym numerem.",
    recipient: "Odbiorca",
    accountNumber: "Numer konta",
    accountHint: "26 cyfr. Sprawdzamy sumę kontrolną.",
    bankName: "Nazwa banku (opcjonalnie)",
    submit: "Zapisz konto",
    saved: "Zapisano konto. Wysłaliśmy powiadomienie e-mailem.",
    removed: "Usunięto konto. Przelewu nie ma już w kasie.",
    notNotified:
      "Zmiana jest zapisana, ale nie udało się wysłać powiadomienia e-mailem. Sprawdź pocztę w integracjach.",
    remove: "Usuń konto",
    removeDialog: {
      title: "Usunąć konto do przelewów?",
      description: "Przelew zniknie z kasy, dopóki nie wpiszesz nowego numeru konta.",
      submit: "Usuń konto",
    },
  },
  adminEmail: {
    title: "Adres administratora",
    current: (email: string) => `Do panelu logujesz się teraz adresem ${email}.`,
    intro:
      "Wyślemy link na nowy adres i powiadomienie na obecny. Login zmieni się dopiero, gdy otworzysz link i potwierdzisz zmianę, zalogowany do panelu. Hasło i kody z aplikacji zostają te same.",
    email: "Nowy adres e-mail",
    submit: "Wyślij link",
    sent: "Wysłaliśmy link na nowy adres. Działa godzinę i tylko raz.",
    confirmTitle: "Potwierdź nowy adres",
    confirmText:
      "Po potwierdzeniu będziesz logować się nowym adresem, a pozostałe urządzenia zostaną wylogowane.",
    confirm: "Zmień adres",
    openAgain: "Jesteś w panelu. Otwórz teraz link z e-maila jeszcze raz.",
    confirmed: "Adres został zmieniony. Od teraz loguj się nowym adresem.",
    confirmedNotNotified:
      "Adres został zmieniony, ale nie udało się wysłać powiadomienia e-mailem. Od teraz loguj się nowym adresem.",
    again: "Zacznij jeszcze raz",
  },
  document: {
    editor: "Treść",
    template:
      "Klienci widzą teraz szablon, bez akapitów z pustymi miejscami w nawiasach kwadratowych. Wyszukiwarki go nie pokazują. Wklej ostateczny tekst sprawdzony przez prawnika.",
    draft: "Są zapisane zmiany, których klienci jeszcze nie widzą.",
    publishTitle: "Publikacja",
    publishIntro:
      "Publikacja tworzy nową wersję z dzisiejszą datą. Opublikowanej wersji nie da się zmienić ani usunąć, bo klienci ją zaakceptowali.",
    publish: "Opublikuj",
    publishDialog: {
      title: "Opublikować nową wersję?",
      description:
        "Klienci zobaczą ją od razu. Kto jest teraz w kasie, zaakceptuje dokument jeszcze raz.",
      submit: "Opublikuj",
    },
    saveFirst: "Najpierw zapisz zmiany.",
    published: "Opublikowano nową wersję.",
    versions: "Opublikowane wersje",
    noVersions: "Jeszcze żadna.",
    inForce: "obowiązuje",
    versionTitle: (title: string, version: string) => `${title}, wersja ${version}`,
  },
  errors: {
    companyName: "Podaj nazwę firmy.",
    producerName: "Podaj nazwę producenta.",
    regon: "Sprawdź REGON: 9 albo 14 cyfr.",
    email: "Podaj poprawny adres e-mail.",
    phone: "Podaj 9 cyfr numeru telefonu.",
    score: "Podaj ocenę od 0 do 5, np. 4,98.",
    ratingPair: "Uzupełnij oba pola albo zostaw oba puste.",
    notificationEmails: (max: number) => `Podaj poprawne adresy, najwyżej ${max}.`,
    recipient: "Podaj nazwę odbiorcy.",
    accountNumber: "Sprawdź numer konta: ma 26 cyfr i pasuje do sumy kontrolnej.",
    password: "Wpisz hasło.",
    code: "Wpisz 6 cyfr z aplikacji.",
    document: "Wpisz treść dokumentu.",
  },
};
