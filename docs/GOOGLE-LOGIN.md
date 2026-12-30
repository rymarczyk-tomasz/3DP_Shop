# Logowanie przez Google – konfiguracja dla dewelopera i właściciela

Ta instrukcja prowadzi przez utworzenie w Google danych, których sklep potrzebuje do przycisku „Zaloguj się przez Google”. Konfiguracja obejmuje dwa osobne projekty. Każdy zajmuje około 30 minut i daje własną parę `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET`.

| | Projekt deweloperski | Projekt produkcyjny |
|---|---|---|
| Nazwa projektu | `3DP Shop (dev)` | `3DP Shop` |
| Konto Google | konto dewelopera | firmowe konto właściciela |
| Kto konfiguruje | deweloper | właściciel |
| Authorized redirect URIs | tylko `http://localhost:3000/api/auth/callback/google` | tylko `https://<domena-sklepu>/api/auth/callback/google` |
| Gdzie trafiają dane | lokalny `.env` | `app.env` na serwerze produkcyjnym |
| Tryb | zostaje w **Testing** | przed startem **In production** |

Nie mieszaj tych projektów. Adres localhost nie trafia do projektu produkcyjnego, adres produkcyjny nie trafia do deweloperskiego, a danych produkcyjnych nie wpisuj do lokalnego `.env`. Dzięki temu żaden klient OAuth nie działa w obu środowiskach, a wyciek sekretu z komputera dewelopera nie dotyka produkcji.

Wykonaj kroki 1–6 osobno dla każdego projektu. Krok 7 dotyczy tylko projektu produkcyjnego.

**Kto może logować się przez Google:** tylko klienci. Konto administratora loguje się wyłącznie e-mailem, hasłem i kodem 2FA, a próba wejścia na nie przez Google zostanie odrzucona. To celowe zabezpieczenie, a nie błąd.

Google zmienia wygląd konsoli, więc nazwy mogą się trochę różnić. „OAuth consent screen” nazywa się teraz **Google Auth Platform** i ma zakładki **Branding**, **Audience**, **Clients** i **Data Access**.

## Zanim zaczniesz

**Projekt deweloperski** wymaga tylko konta Google dewelopera.

**Projekt produkcyjny** wymaga:

- firmowego konta Google, czyli konta na firmowy e-mail właściciela, a nie prywatnego,
- adresu sklepu: `TODO(owner): domena produkcyjna`,
- logo w formacie kwadratowym (PNG, 120×120 px, do 1 MB),
- opublikowanych stron `/polityka-prywatnosci` i `/regulamin`. Są potrzebne przed przełączeniem na „In production” (krok 7), ale nie do pierwszych testów.

## 1. Utwórz projekt

1. Zaloguj się na [console.cloud.google.com](https://console.cloud.google.com) kontem właściwym dla projektu: kontem dewelopera albo firmowym kontem właściciela.
2. Rozwiń listę projektów na górze strony i wybierz **New Project**.
3. Nazwij projekt `3DP Shop (dev)` albo `3DP Shop` i kliknij **Create**.
4. Upewnij się, że ten projekt jest wybrany na górze strony.

## 2. Ustaw ekran zgody (Branding)

To okno widzi klient przy pierwszym logowaniu.

1. Otwórz **Google Auth Platform** → **Branding** (albo **APIs & Services** → **OAuth consent screen**) i kliknij **Get started**, jeśli konsola o to poprosi.
2. Uzupełnij:

| Pole | `3DP Shop (dev)` | `3DP Shop` |
|---|---|---|
| App name | `3DP (dev)` | `3DP` |
| User support email | e-mail dewelopera | firmowy e-mail |
| App logo | puste | logo 120×120 px |
| Application home page | puste | `https://<domena-sklepu>` |
| Application privacy policy link | puste | `https://<domena-sklepu>/polityka-prywatnosci` |
| Application terms of service link | puste | `https://<domena-sklepu>/regulamin` |
| Authorized domains | puste | `<domena-sklepu>`, bez `https://` |
| Developer contact information | e-mail dewelopera | firmowy e-mail |

3. W **Audience** wybierz typ **External** w obu projektach, bo klienci i testerzy mają zwykłe konta Google.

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
3. Nazwij klienta `3DP Shop (dev) – strona` albo `3DP Shop – strona`.
4. W **Authorized redirect URIs** dodaj dokładnie jeden adres, właściwy dla projektu.

   W projekcie `3DP Shop (dev)`:

   ```text
   http://localhost:3000/api/auth/callback/google
   ```

   W projekcie `3DP Shop`:

   ```text
   https://<domena-sklepu>/api/auth/callback/google
   ```

5. Kliknij **Create**.

Adres musi zgadzać się co do znaku, łącznie z protokołem i brakiem ukośnika na końcu. Inaczej Google pokaże błąd `redirect_uri_mismatch`. Serwer testowy (staging) nie należy do żadnej z tych list. Jeśli powstanie, jego konfiguracja wymaga osobnej decyzji.

**Pola Authorized JavaScript origins** nie trzeba wypełniać, bo logowanie obsługuje serwer sklepu.

## 5. Zapisz dane w pliku ze zmiennymi

Po utworzeniu klienta Google pokaże **Client ID** i **Client secret**. Sekret może być widoczny tylko teraz, więc skopiuj go od razu.

Zmienne nazywają się tak samo w obu środowiskach, ale mają inne wartości:

- dane z `3DP Shop (dev)` wpisz do lokalnego `.env` na komputerze dewelopera,
- dane z `3DP Shop` wpisz do `app.env` na serwerze produkcyjnym.

```bash
GOOGLE_CLIENT_ID=twoj-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=twoj-client-secret
```

**Sekret traktuj jak hasło:** nie wysyłaj go e-mailem ani na czacie, nie rób zrzutów ekranu i nie zapisuj w repozytorium. Deweloper nie potrzebuje sekretu produkcyjnego. Jeśli sekret wycieknie, utwórz w **Clients** tego projektu nowy sekret, wpisz go do właściwego pliku i usuń stary.

## 6. Sprawdź w trybie „Testing”

Nowy projekt działa w trybie **Testing**. Projekt deweloperski zostaje w nim na stałe.

1. W **Audience** → **Test users** dodaj adresy Google osób testujących. Limit to 100 osób.
2. Uruchom sklep lokalnie (`3DP Shop (dev)`) albo otwórz go na domenie produkcyjnej (`3DP Shop`) i zaloguj się przez Google jednym z tych kont.

Sprawdź, że:

- nowe konto Google tworzy konto klienta,
- e-mail administratora nie loguje się przez Google,
- ekran zgody pokazuje poprawną nazwę sklepu.

Lokalnie działa tylko adres `http://localhost:3000`. Test na telefonie przez adres IP nie zadziała z Google, bo tego adresu nie ma na liście z kroku 4.

## 7. Przed startem sklepu przełącz projekt `3DP Shop` na „In production”

**To obowiązkowy krok przed startem i dotyczy tylko projektu `3DP Shop`.** W trybie „Testing” zalogują się tylko osoby z listy testowej, a pozostali klienci zobaczą błąd. Projektu `3DP Shop (dev)` nie publikuj.

1. Sprawdź, że `/polityka-prywatnosci` i `/regulamin` są już opublikowane pod adresami z kroku 2.
2. Sprawdź, że polityka prywatności wspomina o logowaniu przez Google i o danych, które sklep dostaje.
3. Otwórz **Audience** i kliknij **Publish app**, a potem potwierdź.
4. Sprawdź stan w **Verification Center**.
5. Zaloguj się na produkcyjnym adresie kontem spoza listy testowej.

Przy zakresach z kroku 3 Google nie wymaga pełnej weryfikacji dla danych wrażliwych. Nazwa i logo mogą jednak wymagać osobnego sprawdzenia, zanim pojawią się na ekranie zgody. Zrób to z wyprzedzeniem, bo może potrwać kilka dni. Jeśli Google poprosi o potwierdzenie domeny, przejdź to w **Google Search Console** tym samym kontem.

## Gdy coś nie działa

| Objaw | Przyczyna | Co zrobić |
|---|---|---|
| `redirect_uri_mismatch` | Adres różni się od listy z kroku 4 albo plik ma dane z drugiego projektu | Porównaj adres znak po znaku i sprawdź, czy plik (`.env` lokalnie, `app.env` na serwerze) pasuje do środowiska |
| `access_denied` lub „app is in testing” | Konto spoza listy, tryb Testing | Dodaj osobę do listy albo wykonaj krok 7 |
| `invalid_client` | Błędny identyfikator lub sekret | Sprawdź plik ze zmiennymi tego środowiska i uruchom sklep ponownie |
| Klient widzi prośbę o potwierdzenie e-maila | Ma konto z niepotwierdzonym e-mailem | Niech kliknie link z e-maila i spróbuje ponownie |
| Administrator nie może wejść przez Google | Działa zabezpieczenie | Zaloguj się e-mailem, hasłem i kodem 2FA |

## „Zaloguj się przez Apple”

To opcja na później i nie ma jej w Etapie 8. Wymaga płatnego konta Apple Developer. Dodatkowo klienci mogą ukrywać prawdziwy adres e-mail, więc łączenie kont po adresie nie zawsze zadziała.
