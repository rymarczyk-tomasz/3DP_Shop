// Sign-in, registration, password reset and two-factor texts (stage 8a).

export const authContent = {
  tabs: { label: "Konto", signIn: "Logowanie", signUp: "Rejestracja" },
  backToShop: "Wróć do sklepu",
  signIn: {
    metaTitle: "Logowanie | 3DP",
    heading: "Witaj ponownie",
    email: "E-mail",
    password: "Hasło",
    remember: "Zapamiętaj mnie",
    forgot: "Nie pamiętasz hasła?",
    submit: "Zaloguj się",
    submitting: "Logowanie…",
    or: "lub",
    google: "Kontynuuj z Google",
    // One message for a wrong e-mail and a wrong password, so the form never tells which
    // accounts exist.
    invalid: "Nieprawidłowy e-mail lub hasło.",
    notVerified: "Potwierdź najpierw adres e-mail. Link wysłaliśmy po rejestracji.",
    resend: "Wyślij link ponownie",
    resent: "Jeśli konto wymaga potwierdzenia, wysłaliśmy nowy link. Sprawdź skrzynkę.",
    verified: "Adres e-mail potwierdzony. Możesz się zalogować.",
    passwordChanged: "Hasło zmienione. Zaloguj się nowym hasłem.",
    sessionExpired: "Sesja wygasła. Zaloguj się ponownie.",
    // Better Auth answers account_not_linked when Google and the local account disagree on a
    // verified e-mail (docs/ARCHITECTURE.md, "Logowanie Google").
    accountNotLinked:
      "To konto ma jeszcze niepotwierdzony e-mail. Zaloguj się hasłem i potwierdź adres, a potem połączysz je z Google.",
    googleFailed: "Logowanie przez Google nie powiodło się. Spróbuj ponownie albo użyj hasła.",
  },
  signUp: {
    metaTitle: "Rejestracja | 3DP",
    heading: "Załóż konto",
    name: "Imię i nazwisko",
    email: "E-mail",
    password: "Hasło",
    passwordHint: "Co najmniej 10 znaków. Sprawdzamy, czy hasło nie wyciekło w znanych bazach.",
    terms: "Akceptuję regulamin i politykę prywatności",
    termsLink: "Regulamin",
    privacyLink: "Polityka prywatności",
    submit: "Załóż konto",
    submitting: "Zakładanie konta…",
    googleTerms:
      "Zakładając konto przez Google, akceptujesz regulamin i politykę prywatności sklepu.",
    // The same answer for a new and an existing e-mail (docs/SECURITY.md, section 2).
    done: {
      heading: "Sprawdź skrzynkę",
      text: "Jeśli adres jest poprawny, wysłaliśmy na niego link. Kliknij go, żeby potwierdzić e-mail i dokończyć rejestrację.",
    },
  },
  benefits: {
    heading: "Co daje konto?",
    items: [
      "Historia zamówień i ich status na bieżąco",
      "Numer przesyłki i śledzenie paczki",
      "Zapisane adresy i ulubiony paczkomat",
      "Faktury do pobrania",
    ],
    guest: "Możesz też kupić bez zakładania konta.",
  },
  reset: {
    metaTitle: "Reset hasła | 3DP",
    heading: "Nie pamiętasz hasła?",
    text: "Podaj e-mail konta. Wyślemy link do ustawienia nowego hasła, ważny 30 minut.",
    email: "E-mail",
    submit: "Wyślij link",
    submitting: "Wysyłanie…",
    sent: "Jeśli konto z tym adresem istnieje, wysłaliśmy link do zmiany hasła. Sprawdź skrzynkę.",
    back: "Wróć do logowania",
  },
  newPassword: {
    metaTitle: "Nowe hasło | 3DP",
    heading: "Ustaw nowe hasło",
    password: "Nowe hasło",
    confirm: "Powtórz hasło",
    submit: "Zapisz hasło",
    submitting: "Zapisywanie…",
    mismatch: "Hasła różnią się.",
    invalidLink: "Link wygasł albo został już użyty. Poproś o nowy.",
    requestNew: "Poproś o nowy link",
  },
  twoFactor: {
    metaTitle: "Weryfikacja dwuetapowa | 3DP",
    heading: "Weryfikacja dwuetapowa",
    text: "Wpisz 6-cyfrowy kod z aplikacji uwierzytelniającej.",
    code: "Kod z aplikacji",
    submit: "Potwierdź",
    submitting: "Sprawdzanie…",
    useBackup: "Użyj kodu zapasowego",
    useTotp: "Użyj kodu z aplikacji",
    backupCode: "Kod zapasowy",
    invalid: "Nieprawidłowy kod.",
    expired: "Czas na wpisanie kodu minął. Zaloguj się ponownie.",
  },
  setup: {
    metaTitle: "Zabezpieczenia konta | 3DP",
    heading: "Włącz weryfikację dwuetapową",
    required:
      "Konto administratora wymaga weryfikacji dwuetapowej. Panel otworzy się po jej włączeniu.",
    password: "Twoje hasło",
    start: "Rozpocznij",
    starting: "Przygotowywanie…",
    scan: "Zeskanuj kod w aplikacji uwierzytelniającej (np. Google Authenticator, Aegis, 1Password).",
    manual: "Nie możesz zeskanować? Wpisz ten klucz ręcznie:",
    qrAlt: "Kod QR do dodania konta 3DP w aplikacji uwierzytelniającej",
    code: "Kod z aplikacji",
    confirm: "Włącz weryfikację",
    confirming: "Sprawdzanie…",
    backupHeading: "Kody zapasowe",
    backupText:
      "Zapisz je w bezpiecznym miejscu. Każdy działa raz, gdy nie masz dostępu do aplikacji. Nie pokażemy ich ponownie.",
    backupDone: "Zapisałem kody, przejdź do panelu",
    enabled: "Weryfikacja dwuetapowa jest włączona.",
    wrongPassword: "Nieprawidłowe hasło.",
  },
  account: {
    signOut: "Wyloguj się",
  },
  header: { account: "Moje konto" },
  errors: {
    rateLimited: "Za dużo prób w krótkim czasie. Odczekaj kilka minut i spróbuj ponownie.",
    locked: "Za dużo błędnych kodów. Spróbuj ponownie za 15 minut.",
    weakPassword: "Hasło musi mieć co najmniej 10 znaków.",
    compromisedPassword:
      "To hasło pojawiło się w wycieku danych. Wybierz inne, którego nie używasz nigdzie indziej.",
    termsChanged:
      "Regulamin albo polityka prywatności właśnie się zmieniły. Przeczytaj nową wersję i zaznacz zgodę jeszcze raz.",
    generic: "Coś poszło nie tak. Spróbuj ponownie.",
  },
  validation: {
    email: "Podaj poprawny adres e-mail.",
    name: "Podaj imię i nazwisko.",
    password: "Podaj hasło.",
    passwordLength: "Hasło musi mieć od 10 do 128 znaków.",
    terms: "Zaakceptuj regulamin i politykę prywatności.",
    code: "Kod ma 6 cyfr.",
    backupCode: "Podaj kod zapasowy.",
  },
};

export const authEmailContent = {
  verify: {
    subject: "Potwierdź adres e-mail w 3DP",
    heading: "Potwierdź adres e-mail",
    text: "Kliknij przycisk, żeby potwierdzić adres i dokończyć zakładanie konta w sklepie 3DP.",
    button: "Potwierdź e-mail",
    ignore: "Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.",
  },
  existing: {
    subject: "Próba założenia konta w 3DP",
    heading: "Ktoś próbował założyć konto na ten adres",
    text: "Ten adres ma już konto w sklepie 3DP, więc nowego nie założyliśmy. Jeśli to Ty, zaloguj się albo zresetuj hasło.",
    button: "Przejdź do logowania",
    ignore: "Jeśli to nie Ty, nic nie musisz robić. Twoje konto jest bezpieczne.",
  },
  reset: {
    subject: "Ustaw nowe hasło w 3DP",
    heading: "Ustaw nowe hasło",
    text: "Dostaliśmy prośbę o zmianę hasła do konta w sklepie 3DP. Link działa 30 minut i tylko raz.",
    button: "Ustaw nowe hasło",
    ignore: "Jeśli to nie Ty, zignoruj tę wiadomość. Hasło się nie zmieni.",
  },
  newDevice: {
    subject: "Nowe logowanie do konta 3DP",
    heading: "Nowe logowanie do Twojego konta",
    text: (when: string, device: string) =>
      `Ktoś zalogował się do Twojego konta ${when} z urządzenia: ${device}.`,
    ok: "Jeśli to Ty, nic nie musisz robić.",
    notYou: "Jeśli to nie Ty, od razu zmień hasło przez „Nie pamiętasz hasła?”.",
    button: "Zmień hasło",
    unknownDevice: "nieznana przeglądarka",
  },
  // Stage 8b-2: the e-mail change starts with a link to the current address.
  changeEmail: {
    subject: "Potwierdź zmianę adresu e-mail w 3DP",
    heading: "Zmiana adresu e-mail",
    text: (newEmail: string) =>
      `Dostaliśmy prośbę o zmianę adresu e-mail konta w sklepie 3DP na ${newEmail}. Potwierdź ją przyciskiem, a potem kliknij link, który wyślemy na nowy adres.`,
    button: "Potwierdź zmianę",
    ignore: "Jeśli to nie Ty, zignoruj tę wiadomość i zmień hasło. Adres się nie zmieni.",
  },
  emailChanged: {
    subject: "Adres e-mail konta 3DP został zmieniony",
    heading: "Adres został zmieniony",
    text: (newEmail: string) =>
      `Adres e-mail Twojego konta w sklepie 3DP to teraz ${newEmail}. Na wszystkich innych urządzeniach zostałeś wylogowany.`,
    google: "Jeśli logujesz się przez Google, to logowanie nadal działa.",
    notYou: "Jeśli to nie Ty, odpowiedz na tę wiadomość albo napisz do nas przez stronę Kontakt.",
  },
  adminEmail: {
    confirm: {
      subject: "Potwierdź nowy adres administratora 3DP",
      heading: "Nowy adres administratora",
      text: "Ten adres ma się stać loginem do panelu sklepu 3DP. Otwórz link w przeglądarce, w której jesteś zalogowany do panelu, i potwierdź. Link działa godzinę i tylko raz.",
      button: "Przejdź do potwierdzenia",
      ignore:
        "Jeśli to nie Ty, zignoruj tę wiadomość. Bez zalogowania do panelu nic się nie zmieni.",
    },
    requested: {
      subject: "Prośba o zmianę adresu administratora 3DP",
      heading: "Zmiana adresu administratora",
      text: (newEmail: string) =>
        `W panelu sklepu 3DP poproszono o zmianę loginu administratora na ${newEmail}. Zmiana nastąpi dopiero po potwierdzeniu linkiem wysłanym na nowy adres.`,
    },
    changed: {
      subject: "Adres administratora 3DP został zmieniony",
      heading: "Adres administratora został zmieniony",
      text: (newEmail: string) =>
        `Do panelu sklepu 3DP logujesz się teraz adresem ${newEmail}. Hasło i weryfikacja dwuetapowa są bez zmian, a pozostałe sesje zostały zakończone.`,
    },
    notYou: "Jeśli to nie Ty, natychmiast zmień hasło do panelu i sprawdź, kto ma do niego dostęp.",
  },
  recipients: {
    subject: "Zmieniono adresy powiadomień sklepu 3DP",
    heading: "Adresy powiadomień",
    text: "W panelu sklepu 3DP zmieniono adresy, na które przychodzą powiadomienia o zamówieniach i kopie wiadomości do klientów.",
    notYou:
      "Jeśli to nie Ty, natychmiast zmień hasło do panelu i sprawdź adresy w ustawieniach sklepu.",
  },
  bankAccount: {
    subject: "Zmieniono konto do przelewów w sklepie 3DP",
    heading: "Konto do przelewów",
    changed: (ending: string) =>
      `Klienci sklepu 3DP dostają teraz do przelewów numer konta kończący się na ${ending}.`,
    removed: "Numer konta do przelewów został usunięty, więc przelewu nie ma teraz w kasie.",
    notYou:
      "Jeśli to nie Ty, natychmiast zmień hasło do panelu i popraw numer konta: klienci mogą wpłacać pieniądze komuś innemu.",
  },
  deleteAccount: {
    subject: "Potwierdź usunięcie konta w 3DP",
    heading: "Usunięcie konta",
    text: "Dostaliśmy prośbę o usunięcie Twojego konta w sklepie 3DP. Otwórz link, zaloguj się i potwierdź. Link działa godzinę i tylko raz. Tej operacji nie da się cofnąć.",
    button: "Przejdź do potwierdzenia",
    ignore: "Jeśli to nie Ty, zignoruj tę wiadomość i zmień hasło. Konto zostanie bez zmian.",
  },
  accountDeleted: {
    subject: "Konto w 3DP zostało usunięte",
    heading: "Konto usunięte",
    text: "Usunęliśmy Twoje konto w sklepie 3DP razem z adresami, zapisanymi danymi i zgodami marketingowymi. Dane zamówień, które musimy przechowywać dla celów księgowych, zostały zanonimizowane.",
    thanks: "Dziękujemy za zakupy. Nowe konto możesz założyć w każdej chwili.",
  },
  customerDataDeleted: {
    subject: "Twoje dane w 3DP zostały usunięte",
    heading: "Dane usunięte",
    text: "Usunęliśmy Twoje dane osobowe z zamówień w sklepie 3DP, a jeśli zapisano Cię do newslettera, także ten zapis. Zostały tylko informacje, które musimy przechowywać dla celów księgowych.",
    thanks: "Dziękujemy za zakupy.",
  },
};
