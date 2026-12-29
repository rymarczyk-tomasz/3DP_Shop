import type { NewsletterActionError } from "@/lib/types/newsletter";

// Confirming the address and leaving the list. The shop itself sends no campaigns.

export const newsletterPaths = {
  // Asks for the link when the newsletter with it is gone.
  request: "/newsletter",
  unsubscribe: "/newsletter/wypisz",
  confirm: "/newsletter/potwierdz",
};

export const newsletterContent = {
  // At the checkout, below the box of a guest.
  guestHint:
    "Wyślemy Ci e-mail z linkiem. Dopiero po potwierdzeniu adresu zapiszemy Cię na newsletter.",
  request: {
    path: newsletterPaths.request,
    linkLabel: "Rezygnacja z newslettera",
    title: "Rezygnacja z newslettera",
    metaTitle: "Rezygnacja z newslettera | 3DP",
    metaDescription:
      "Nie chcesz już newslettera sklepu 3DP? Podaj adres e-mail, a wyślemy na niego link, którym się wypiszesz.",
    intro:
      "Link do wypisania jest w każdym newsletterze. Nie masz go pod ręką? Podaj adres, na który przychodzi newsletter, a wyślemy link jeszcze raz.",
    account: "Masz konto? Newsletter wyłączysz też w jego ustawieniach, bez linku.",
    accountLink: "Ustawienia konta",
    email: "E-mail",
    submit: "Wyślij link",
    submitting: "Wysyłanie…",
    sent: "Jeśli ten adres jest zapisany na newsletter, link do wypisania jest już w drodze. Sprawdź też folder ze spamem.",
  },
  unsubscribe: {
    title: "Wypisz się z newslettera",
    metaTitle: "Wypisz się z newslettera | 3DP",
    text: "Kliknij przycisk, a na adres, na który przyszedł ten link, nie wyślemy już newslettera. Wiadomości o Twoich zamówieniach będą przychodzić dalej.",
    submit: "Wypisz mnie",
    pending: "Wypisywanie…",
    done: "Gotowe. Ten adres nie dostanie już newslettera.",
    invalid: "Ten link jest niepełny. Skopiuj go z e-maila w całości albo poproś o nowy.",
    newLink: "Poproś o nowy link",
  },
  confirm: {
    title: "Potwierdź newsletter",
    metaTitle: "Potwierdź newsletter | 3DP",
    text: "Kliknij przycisk, aby dostawać e-maile o nowościach i promocjach. Wypiszesz się w każdej chwili linkiem z każdego newslettera.",
    submit: "Zapisz mnie",
    pending: "Zapisywanie…",
    done: "Gotowe. Adres jest potwierdzony i zapisany na newsletter.",
    invalid:
      "Ten link wygasł albo został już użyty. Na newsletter zapiszesz się przy następnym zamówieniu albo w ustawieniach konta.",
  },
  backToShop: "Wróć do sklepu",
  errors: {
    invalid_input: "Podaj poprawny adres e-mail.",
    rate_limited: "Za dużo prób w krótkim czasie. Spróbuj ponownie później.",
    server_error: "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
  } satisfies Record<Exclude<NewsletterActionError, "invalid_token">, string>,
  emails: {
    confirm: {
      subject: "Potwierdź zapis na newsletter – 3DP",
      preview: "Jeszcze jeden krok do newslettera.",
      heading: "Potwierdź zapis na newsletter",
      text: "Przy zamówieniu w sklepie 3DP zaznaczono zgodę na newsletter z nowościami i promocjami na ten adres. Otwórz link i potwierdź zapis. Link działa 7 dni.",
      button: "Potwierdź zapis",
      footer: "To nie Ty? Zignoruj tę wiadomość, a niczego więcej nie wyślemy.",
    },
    unsubscribe: {
      subject: "Link do wypisania z newslettera – 3DP",
      preview: "Otwórz link i potwierdź rezygnację.",
      heading: "Rezygnacja z newslettera",
      text: "Otwórz link i potwierdź, że nie chcesz już dostawać newslettera sklepu 3DP.",
      button: "Wypisz mnie",
      footer: "To nie Ty prosisz o link? Zignoruj tę wiadomość, nic się nie zmieni.",
    },
  },
};
