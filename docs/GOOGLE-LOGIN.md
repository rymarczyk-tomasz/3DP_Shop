# Logowanie przez Google – konfiguracja dla właściciela

Ta instrukcja prowadzi przez utworzenie w Google danych, których sklep potrzebuje do przycisku „Zaloguj się przez Google”. Zajmuje około 30 minut. Na końcu otrzymasz dwie wartości: `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET`.

**Kto może logować się przez Google:** tylko klienci. Konto administratora loguje się wyłącznie e-mailem, hasłem i kodem 2FA, a próba wejścia na nie przez Google zostanie odrzucona. To celowe zabezpieczenie, a nie błąd.

Google zmienia wygląd konsoli, więc nazwy mogą się trochę różnić. „OAuth consent screen” nazywa się teraz **Google Auth Platform** i ma zakładki **Branding**, **Audience**, **Clients** i **Data Access**.

## Zanim zaczniesz

Przygotuj:

- firmowe konto Google, czyli konto na firmowy e-mail właściciela, a nie prywatne,
- adres sklepu: `TODO(owner): domena produkcyjna`,
- logo w formacie kwadratowym (PNG, 120×120 px, do 1 MB),
- opublikowane strony `/polityka-prywatnosci` i `/regulamin`. Są potrzebne przed przełączeniem na „In production” (krok 7), ale nie do pierwszych testów.

## 1. Utwórz projekt

1. Zaloguj się firmowym kontem na [console.cloud.google.com](https://console.cloud.google.com).
2. Rozwiń listę projektów na górze strony i wybierz **New Project**.
3. Nazwij projekt `3DP Shop` i kliknij **Create**.
4. Upewnij się, że ten projekt jest wybrany na górze strony.

## 2. Ustaw ekran zgody (Branding)

To okno widzi klient przy pierwszym logowaniu.

1. Otwórz **Google Auth Platform** → **Branding** (albo **APIs & Services** → **OAuth consent screen**) i kliknij **Get started**, jeśli konsola o to poprosi.
2. Uzupełnij:

| Pole | Wartość |
|---|---|
| App name | `3DP` |
| User support email | firmowy e-mail |
| App logo | logo 120×120 px |
| Application home page | `https://<domena-sklepu>` |
| Application privacy policy link | `https://<domena-sklepu>/polityka-prywatnosci` |
| Application terms of service link | `https://<domena-sklepu>/regulamin` |
| Authorized domains | `<domena-sklepu>`, bez `https://` |
| Developer contact information | firmowy e-mail |

3. W **Audience** wybierz typ **External**, bo klienci mają zwykłe konta Google.

## 3. Ustaw zakresy (Data Access)

1. Otwórz **Data Access** → **Add or Remove Scopes**.
2. Zaznacz tylko te trzy:
   - `openid`,
   - `.../auth/userinfo.email`,
   - `.../auth/userinfo.profile`.
3. Zapisz. Nie dodawaj żadnych innych zakresów.

Sklep dostaje dzięki temu tylko imię i nazwisko, adres e-mail, informację o jego potwierdzeniu i zdjęcie profilowe. Nie widzi skrzynki, kontaktów ani plików.

## 4. Utwórz klienta OAuth (Clients)

1. Otwórz **Clients** → **Create Client**.
2. Jako **Application type** wybierz **Web application**.
3. Nazwij klienta `3DP Shop – strona`.
4. W **Authorized redirect URIs** dodaj dokładnie te adresy:

```text
http://localhost:3000/api/auth/callback/google
https://<domena-sklepu>/api/auth/callback/google
```

5. Kliknij **Create**.

Adres musi zgadzać się co do znaku, łącznie z `https` i brakiem ukośnika na końcu. Inaczej Google pokaże błąd `redirect_uri_mismatch`. Jeśli powstanie serwer testowy (staging), dodaj też jego adres w tej samej postaci.

**Pola Authorized JavaScript origins** nie trzeba wypełniać, bo logowanie obsługuje serwer sklepu.

## 5. Zapisz dane w `.env`

Po utworzeniu klienta Google pokaże **Client ID** i **Client secret**. Sekret może być widoczny tylko teraz, więc skopiuj go od razu.

Wpisz obie wartości do pliku `.env`:

```bash
GOOGLE_CLIENT_ID=twoj-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=twoj-client-secret
```

Na serwerze produkcyjnym ustaw te same zmienne w jego konfiguracji.

**Sekret traktuj jak hasło:** nie wysyłaj go e-mailem ani na czacie, nie rób zrzutów ekranu i nie zapisuj w repozytorium. Jeśli wycieknie, utwórz w **Clients** nowy sekret, wpisz go do `.env` i usuń stary.

## 6. Sprawdź w trybie „Testing”

Nowy projekt działa w trybie **Testing**.

1. W **Audience** → **Test users** dodaj adresy Google osób testujących. Limit to 100 osób.
2. Uruchom sklep i zaloguj się przez Google jednym z tych kont.

Sprawdź, że:

- nowe konto Google tworzy konto klienta,
- e-mail administratora nie loguje się przez Google,
- ekran zgody pokazuje poprawną nazwę sklepu.

Lokalnie działa adres `http://localhost:3000`. Test na telefonie przez adres IP nie zadziała z Google, bo tego adresu nie ma na liście z kroku 4.

## 7. Przed startem sklepu przełącz na „In production”

**To obowiązkowy krok przed startem.** W trybie „Testing” zalogują się tylko osoby z listy testowej, a pozostali klienci zobaczą błąd.

1. Sprawdź, że `/polityka-prywatnosci` i `/regulamin` są już opublikowane pod adresami z kroku 2.
2. Sprawdź, że polityka prywatności wspomina o logowaniu przez Google i o danych, które sklep dostaje.
3. Otwórz **Audience** i kliknij **Publish app**, a potem potwierdź.
4. Sprawdź stan w **Verification Center**.
5. Zaloguj się na produkcyjnym adresie kontem spoza listy testowej.

Przy zakresach z kroku 3 Google nie wymaga pełnej weryfikacji dla danych wrażliwych. Nazwa i logo mogą jednak wymagać osobnego sprawdzenia, zanim pojawią się na ekranie zgody. Zrób to z wyprzedzeniem, bo może potrwać kilka dni. Jeśli Google poprosi o potwierdzenie domeny, przejdź to w **Google Search Console** tym samym kontem.

## Gdy coś nie działa

| Objaw | Przyczyna | Co zrobić |
|---|---|---|
| `redirect_uri_mismatch` | Adres różni się od listy z kroku 4 | Porównaj adres znak po znaku |
| `access_denied` lub „app is in testing” | Konto spoza listy, tryb Testing | Dodaj osobę do listy albo wykonaj krok 7 |
| `invalid_client` | Błędny identyfikator lub sekret | Sprawdź `.env` i uruchom sklep ponownie |
| Klient widzi prośbę o potwierdzenie e-maila | Ma konto z niepotwierdzonym e-mailem | Niech kliknie link z e-maila i spróbuje ponownie |
| Administrator nie może wejść przez Google | Działa zabezpieczenie | Zaloguj się e-mailem, hasłem i kodem 2FA |

## „Zaloguj się przez Apple”

To opcja na później i nie ma jej w Etapie 8. Wymaga płatnego konta Apple Developer. Dodatkowo klienci mogą ukrywać prawdziwy adres e-mail, więc łączenie kont po adresie nie zawsze zadziała.
