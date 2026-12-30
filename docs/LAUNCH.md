# Przed startem – lista dla właściciela

Rób po kolei, bo późniejsze kroki potrzebują wcześniejszych. Kto: **W** – właściciel, **S** – osoba od serwera, **P** – prawnik, **K** – księgowa. Haseł i kluczy nie wpisuj do tego pliku ani do issue: repozytorium jest publiczne. Trzymaj je w menedżerze haseł.

Sklep jest **zamknięty** aż do kroku 9: klienci i Google widzą stronę „Sklep jest teraz zamknięty”, a Ty i osoby z linkiem podglądu widzą wszystko (`docs/DEPLOYMENT.md`, „Zamknięty sklep”).

## 1. Konta i umowy (zacznij od razu, weryfikacje trwają)

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | W | **Domena** na firmę, z automatycznym odnawianiem i 2FA na koncie | Widzisz ją w panelu operatora, data ważności co najmniej za rok |
| [ ] | W | **Serwer** VPS (4 GB RAM). Zalecane dwa: staging i produkcja | Masz adres IPv4 i logujesz się przez SSH |
| [ ] | W | **Przelewy24**, konto produkcyjne, umowa (`docs/PRZELEWY24.md`) | Panel P24 pokazuje ID sprzedawcy. Weryfikację strony dokończysz w kroku 6 |
| [ ] | W | **Furgonetka**, konto firmowe, aplikacja OAuth i klucz mapy (`docs/FURGONETKA.md`) | Masz Client ID i Client Secret; saldo albo umowa pozwala nadać paczkę |
| [ ] | W, K | **Fakturownia** z włączonym KSeF (`docs/FAKTUROWNIA.md`) | Faktura próbna na koncie testowym dostała numer |
| [ ] | W | **Poczta** w Twojej domenie z wysyłką SMTP i limitem co najmniej kilkuset wiadomości dziennie | Wysyłasz i odbierasz zwykłą wiadomość z tego adresu |
| [ ] | W | **Magazyn kopii** u innej firmy niż serwer (`docs/DEPLOYMENT.md`, „Kopie zapasowe”) | Masz pusty, prywatny bucket i klucz tylko do niego |
| [ ] | W | **Monitor dostępności**, konto z powiadomieniem na telefon | Próbny alarm przyszedł na telefon |
| [ ] | W | Konto **Google** firmy: Search Console, a opcjonalnie logowanie Google (`docs/GOOGLE-LOGIN.md`) i analityka | Logujesz się |
| [ ] | W | **2FA** na wszystkich powyższych kontach, na poczcie i na GitHubie | Każde logowanie pyta o kod |
| [ ] | W | **Ochrona brancha `main`:** GitHub → Settings → Rules → New branch ruleset, `main`, wymagany PR i zielone CI, zakaz force push | GitHub pokazuje regułę jako „Active” |
| [ ] | W, P | **Umowy powierzenia danych** z każdym powyżej, kto widzi dane klientów | Masz je zapisane w jednym miejscu |

## 2. Sprawy prawne i księgowe

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | P, K, W | Zamknij **wszystkie punkty** `docs/LEGAL-TODO.md`. Punkt 13 blokuje tylko feed Google, a punkt 15 tylko opinie klientów | Każde pole w tamtym pliku jest zaznaczone |
| [ ] | P | Regulamin, polityka prywatności (także: kopie zapasowe zwykle do 30 dni, dziennik panelu), zwroty, dostawa, cookies | Masz pięć gotowych tekstów |
| [ ] | P, W | Opcjonalnie: po akceptacji tekstów z punktu 15 włącz „Zgoda w kasie” („Ustawienia sklepu”, „Ustawienia opinii”), żeby zbierać zgody od pierwszego zamówienia. Same opinie możesz włączyć później | W kasie widać niezaznaczone pole o e-mailu z prośbą o opinię |
| [ ] | K | Kasa fiskalna albo zwolnienie, paragony, KSeF, pytania z `docs/FAKTUROWNIA.md` | Masz odpowiedzi na piśmie |

## 3. Serwer i domena

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | S | Staging: `docs/DEPLOYMENT.md`, kroki 1–6 | Lista z kroku 6 jest zaznaczona |
| [ ] | S | **DNS** produkcji: rekord A dla domeny i `www`, bez AAAA | `nslookup twojadomena.pl` pokazuje adres serwera |
| [ ] | S | **SPF** (rekord TXT domeny), **DKIM** (klucz od dostawcy poczty) i **DMARC** (TXT `_dmarc`, na początek `v=DMARC1; p=none; rua=mailto:…`) | Wiadomość na adres z [mail-tester.com](https://www.mail-tester.com) ma SPF, DKIM i DMARC na zielono. Po 2–4 tygodniach bez problemów zmień `p=none` na `p=quarantine` |
| [ ] | S | Produkcja: `docs/DEPLOYMENT.md`, „Produkcja”. Sekrety zapisane w menedżerze haseł | W GitHubie środowisko `production` ma Ciebie jako „Required reviewer” i cztery sekrety |
| [ ] | S, W | **Klucze produkcyjne** w `app.env`: P24, Furgonetka, Fakturownia, SMTP, mapa | Sklep startuje. Bez kompletu nie wystartuje i powie, czego brakuje |
| [ ] | W | Klucz prywatny kopii: utworzony na Twoim komputerze, w menedżerze haseł i na wydruku | `restore.sh check` otwiera pierwszą kopię |
| [ ] | S | Pierwsze wdrożenie z pełnym SHA wersji sprawdzonej na stagingu | `https://twojadomena.pl` pokazuje „Sklep jest teraz zamknięty”, z kłódką; adres z `www` prowadzi na główny |
| [ ] | W | Konto admina i 2FA (`seed.sh`), kody zapasowe w menedżerze haseł | Wchodzisz do panelu i widzisz sklep |

## 4. Połączenia

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | S | **P24:** adres IP serwera w polu „Adres IP”. Adresu powiadomień nie ustawiasz, sklep wysyła go sam | „Testuj połączenie” jest zielone, także przy produkcyjnych kluczach |
| [ ] | W | **Furgonetka:** adres powrotu aplikacji, „Połącz z Furgonetką” w panelu | Stan „Połączono” |
| [ ] | S | **Webhook Furgonetki:** `https://twojadomena.pl/api/webhooks/shipping/furgonetka`, JSON, token z `app.env` | Status prawdziwej paczki (krok 7) zmienił się sam |
| [ ] | S | **Monitor:** `/api/health` i `/api/health/background` | Oba zielone przez dobę |
| [ ] | S | **Kopia zapasowa** i jedno pełne odtworzenie na stagingu albo na jeszcze pustej produkcji (`restore.sh data`) | Skrypt wypisał te same liczby, a `/api/health/background` odpowiada 200 |

## 5. Zawartość

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | W | **„Zanim otworzysz sklep”** na pulpicie (`docs/INSTRUKCJA.md`, rozdział 2) | Zostało tylko „Otwórz sklep dla klientów” |
| [ ] | W | Opisy produktów napisane od nowa, nie z Allegro, zdjęcia z tekstem alternatywnym, wymiary, waga i materiał | Strona każdego produktu jest kompletna |
| [ ] | W | Opcjonalnie: co najmniej dwa artykuły poradnika bez `TODO`. Pomagają w Google, ale sklep działa bez nich | Widać je na `/poradnik` |

## 6. Próby przed otwarciem

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | S | **Pełny zestaw testów e2e:** GitHub → Actions → CI → „Run workflow” na `main` | Zielony wynik dla tej wersji, którą wdrażasz |
| [ ] | W | **iPhone** ([issue #5](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5)): link podglądu, ciemny motyw, `/koszyk`, `/kasa`, `/logowanie`; całe zamówienie do strony płatności | Etykiety pól są jasne i czytelne, nic nie wystaje, klawiatura nie zasłania pola |
| [ ] | S | **Szybkość:** [PageSpeed Insights](https://pagespeed.web.dev) nie wejdzie do zamkniętego sklepu, więc użyj Lighthouse w Chrome na podglądzie (tryb Mobile, odznaczone „Clear storage”): strona główna, kategoria, produkt | LCP poniżej 2,5 s, CLS poniżej 0,1. Od razu po otwarciu powtórz w PageSpeed |
| [ ] | S | **Hasła starego typu:** nowa baza nie powinna mieć żadnego. Polecenie jest pod tabelą | Wynik `0` |
| [ ] | W | **Weryfikacja strony w Przelewy24:** wyślij im link podglądu | P24 potwierdza, że płatności produkcyjne są włączone |
| [ ] | W, S | Przeczytajcie razem `docs/INCIDENT.md` i wpiszcie kontakty do wydruku | Każde z Was wie, gdzie jest wydruk |

Hasła starego typu (scrypt). Gdy wynik to 0, programista usuwa `verifyLegacyScrypt` (`docs/PROMPTS.md`, „Później”):

```bash
stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -At <<'SQL'
SELECT count(*) FROM account WHERE "providerId" = 'credential' AND password NOT LIKE '$argon2id$%';
SQL
```

## 7. Prawdziwe zamówienie

Sklep jest nadal zamknięty, a zamówienie składasz przez podgląd.

| ✓ | Kto | Co | Skąd wiesz, że działa |
|---|---|---|---|
| [ ] | W | Produkt próbny za 1 zł i na chwilę metoda dostawy za 0 zł. Zapłać prawdziwym BLIK-iem, z fakturą na firmę | Po minucie zamówienie ma „Opłacone”, przyszły e-maile do klienta i do Ciebie, wpłata jest w panelu P24 |
| [ ] | W, K | **Faktura i KSeF** z tego zamówienia | Faktura ma numer KSeF, a PDF otwiera się z e-maila |
| [ ] | W | **Paczka:** drugie zamówienie na własny adres albo paczkomat, nadane z panelu | Etykieta się drukuje, kurier przyjął paczkę, status w sklepie doszedł do „Dostarczone” |
| [ ] | W | **Zwrot** 1 zł z panelu | Pieniądze wróciły na konto, a Fakturownia ma korektę |
| [ ] | W | Przelew tradycyjny: zamówienie i anulowanie go | Numer konta na stronie zamówienia i w e-mailu zgadza się co do cyfry z umową z bankiem |
| [ ] | W | Przywróć ceny dostawy, ukryj produkt próbny | W kasie są prawdziwe ceny |

## 8. Ostatni dzień przed

- [ ] S: na produkcji jest wersja, na której wszystko powyżej przeszło (`stack/deploy/deploy.sh compose ps`).
- [ ] S: dzisiejsza kopia jest na liście `restore.sh list`, a `restore.sh check` ją otwiera.
- [ ] W: na pulpicie nie ma nic pod „Wymaga uwagi”.
- [ ] W: otwierasz w dzień roboczy rano, a nie w piątek po południu.

## 9. Otwarcie

1. **S:** w `app.env` zostaw puste `SHOP_CLOSED_KEY=` i uruchom `stack/deploy/deploy.sh restart`. Otwórz sklep w oknie prywatnym na telefonie bez Wi-Fi: widać stronę główną, a karta „Zanim otworzysz sklep” znika. Jeśli sklep nadal jest zamknięty, wyłącz w panelu „Tryb serwisowy”.
2. **S:** `curl -sI https://twojadomena.pl | grep -i robots` niczego nie wypisuje, a `https://twojadomena.pl/robots.txt` podaje adres mapy strony.
3. **W:** Google Search Console: dodaj domenę (rekord TXT w DNS), zgłoś `https://twojadomena.pl/sitemap.xml`, poproś o zindeksowanie strony głównej. Google potrzebuje zwykle od kilku dni do kilku tygodni.
4. **W:** [Rich Results Test](https://search.google.com/test/rich-results) dla jednego produktu: wykryty „Product”, bez błędów.
5. **W:** link do sklepu na Allegro tylko tak, jak pozwala regulamin Allegro.

## 10. Pierwszy tydzień

| Kiedy | Kto | Co |
|---|---|---|
| Codziennie | W | Pulpit rano i po południu; porównanie zamówień z wpłatami w P24 |
| Codziennie | W | Spam: czy potwierdzenia do klientów tam nie trafiają (zapytaj pierwszych klientów) |
| Dzień 1 i 3 | S | `docker stats --no-stream`, `df -h /`, `compose logs --tail 200 app` bez powtarzających się błędów |
| Dzień 2 | S | `restore.sh list`: jest kopia z tej nocy |
| Dzień 3 | W | Search Console: „Strony” bez błędów, mapa strony odczytana |
| Dzień 7 | W, S | Co poprawić; termin comiesięcznej próby `restore.sh check` w kalendarzu |

Sklep zachowuje się źle? `docs/INCIDENT.md`. Zawsze możesz go znów zamknąć.

## Wszystkie otwarte TODO(owner)

Pełna lista z całego repozytorium, stan na 30.12.2026.

**Decyzje i konta**
- [ ] VPS, domena, subdomena stagingu; drugi serwer dla produkcji (`docs/DEPLOYMENT.md`).
- [ ] 2FA na wszystkich kontach i ochrona brancha `main` (`docs/SECURITY-REVIEW.md`).
- [ ] Magazyn kopii i konto monitora (`docs/DEPLOYMENT.md`).
- [ ] Domena produkcyjna w projekcie Google (`docs/GOOGLE-LOGIN.md`) i ręczny test „Kontynuuj z Google” (`docs/PROMPTS.md`, Etap 8a).
- [ ] Google Analytics 4, Plausible albo nic (`docs/LEGAL-TODO.md`, punkt 12).
- [ ] BLIK z kodem w kasie: czy P24 włączy tę usługę (`docs/PRZELEWY24.md`). Bez niej BLIK działa na stronie P24.
- [ ] Osoba z iPhone'em do testu (`docs/DEPLOYMENT.md`, krok 6).
- [ ] Node 24 na komputerze dewelopera przed kwietniem 2027 (`docs/DEPLOYMENT.md`).
- [ ] Kontakty na wypadek incydentu (`docs/INCIDENT.md`).

**Do wpisania w panelu** (dane przykładowe z `prisma/seed-data.ts` nie trafiają na produkcję)
- [ ] Konto do przelewów, nadawca, paczkomat nadawczy i format etykiety, ceny dostaw, próg darmowej dostawy, czas wysyłki w pasku.
- [ ] Producent (GPSR), ostrzeżenia przy produktach, adres e-mail dla klientów.
- [ ] Szkice poradnika: miejsca z `TODO(owner)` (`prisma/guide-drafts.ts`). Sklep nie opublikuje artykułu, który je zawiera.

**Prawnik**
- [ ] Teksty w kasie, zwrotach, odstąpieniu i banerze cookies (`src/content/pl/checkout.ts`, `returns.ts`, `withdrawal.ts`, `withdrawal-form.ts`, `cookies.ts`).
- [ ] Terminy: reklamacja 2 lata (`src/lib/returns/eligibility.ts`), odpowiedzi i zwrot pieniędzy (`src/lib/returns/deadline.ts`).
- [ ] Okres przechowywania zanonimizowanych zamówień, zgód, korespondencji i kopii zapasowych (`docs/LEGAL-TODO.md`, punkt 12; `docs/DEPLOYMENT.md`).

**Księgowa**
- [ ] Data sprzedaży przy przedpłacie, zwrot przed fakturą, treść korekty i VAT dostawy, początek KSeF i wyjątek 10 000 zł (`docs/FAKTUROWNIA.md`).
- [ ] Paragon albo faktura imienna dla zamówień bez faktury (`src/lib/invoices/queue.ts`).
