# Fakturownia i KSeF – instrukcja dla właściciela i zasady integracji

Po opłaceniu zamówienia z zaznaczoną fakturą na firmę sklep wystawia w Fakturowni fakturę VAT i wysyła klientowi PDF. Po każdym wykonanym zwrocie wystawia fakturę korygującą. Do KSeF dokumenty przekazuje Fakturownia, nie sklep.

Bez kluczy sklep działa normalnie. W development i testach używa wbudowanej atrapy (numery `TEST-FV/…`), a na serwerze produkcyjnym po prostu nie wystawia faktur i pokazuje to w panelu.

## Włączenie krok po kroku

1. **Konto testowe.** Fakturownia nie opisuje osobnego sandboxa, więc do prób załóż drugie, darmowe konto. Nigdy nie testuj na koncie firmowym: faktury mają ciągłą numerację.
2. W ustawieniach konta uzupełnij **dane firmy** (sprzedawcy). Sklep ich nie wysyła, więc na fakturze są dokładnie te z konta. Ustaw też numerację faktur i korekt.
3. Skopiuj klucz: **Ustawienia → Ustawienia konta → Integracja → Kod autoryzacyjny API**. Przekaż go jednorazowym linkiem (`docs/PRZELEWY24.md`, „Jak bezpiecznie przekazać klucze”).
4. W pliku `app.env` na serwerze:

   ```
   INVOICE_PROVIDER=fakturownia
   FAKTUROWNIA_DOMAIN=mojafirma        # z adresu mojafirma.fakturownia.pl
   FAKTUROWNIA_API_TOKEN=…
   FAKTUROWNIA_KSEF=false
   ```
5. Uruchom sklep ponownie i kliknij **Testuj połączenie** w panelu: „Wysyłka i płatności” → „Integracje”. Test tylko czyta listę firm z konta.
6. Na koncie testowym wystaw fakturę z rabatem na 3 sztuki, zrób zwrot jednej sztuki, a potem reszty z dostawą. Porównaj sumy na dokumentach z zamówieniem i pokaż je księgowej.

Zamówienia opłacone przed włączeniem nie dostają faktur automatycznie, bo mogły mieć faktury wystawione ręcznie. Służy do tego przycisk „Wystaw fakturę” przy zamówieniu.

## Włączenie KSeF

1. Ustal z księgową datę i zakres (`docs/LEGAL-TODO.md`, punkt 10).
2. W Fakturowni: **Ustawienia → Integracje i dodatki → KSeF** (najpierw „KSeF DEMO”). Aktywuj i autoryzuj integrację (certyfikat albo plik autoryzacyjny z KSeF).
3. **Ustawienia → KSeF → Automatyczna wysyłka:** zostaw wyłączoną. Sklep sam prosi o wysłanie każdego swojego dokumentu, ale najpierw sprawdza jego kwotę. Jeśli wystawiasz w Fakturowni także faktury spoza sklepu i chcesz wysyłać je automatycznie, wybierz „Tylko dokumenty wystawiane dla firm z Polski”; wtedy dokument sklepu może trafić do KSeF, zanim sklep sprawdzi kwotę.
4. Do prób z KSeF DEMO ustaw `FAKTUROWNIA_KSEF=demo`, a do prawdziwej wysyłki `FAKTUROWNIA_KSEF=true`, i uruchom sklep ponownie. Od tej chwili klient dostaje PDF dopiero wtedy, gdy dokument ma numer KSeF.

Stan widać przy zamówieniu w sekcji „Faktury”:

| Stan w panelu | Pole `gov_status` | Co dalej |
|---|---|---|
| w trakcie wysyłki | `processing`, `status_check_error`, brak | sklep pyta co 15 minut; po dobie e-mail do Ciebie |
| przyjęta | `ok` z `gov_id` | numer KSeF w panelu, PDF idzie do klienta |
| wystawiona offline | `offline` | klient dostaje PDF, Fakturownia przekaże dokument sama |
| odrzucona | pozostałe | e-mail do Ciebie; popraw przyczynę w Fakturowni i wyślij tam ponownie, sklep sam to zauważy |
| tylko DEMO | `demo_ok` przy `FAKTUROWNIA_KSEF=demo` | dokument nie trafił do prawdziwego KSeF; przy `true` to stan „odrzucona” |

**Faktury z numerem KSeF nie można zmienić ani usunąć**, tylko skorygować. Sklep nigdy nie edytuje i nie usuwa dokumentów w Fakturowni.

## Jak działa integracja

- **Jedna faktura na zamówienie.** Wiersz `Invoice` powstaje w transakcji płatności, a korekty w transakcji zwrotu. Unikalny `dedupeKey` dopuszcza jedną fakturę na zamówienie i jedną korektę na zwrot. Przed wywołaniem sklep zajmuje wiersz (dzierżawa 3 minuty), a sam API woła poza transakcją.
- Każda próba wysyła ten sam numer `oid` (`<nr zamówienia>-<końcówka id>[-K-<końcówka id zwrotu>]`) z `oid_unique: "yes"`. Po próbie bez odpowiedzi i po odmowie sklep najpierw szuka dokumentu po `oid`.
- **Ponawianie:** `retry-post-payment`, odstępy 2, 4, 8… minut do 6 godzin, po 5 próbach e-mail do admina. Odmowa danych (400, 409, 422) zatrzymuje dokument do decyzji admina.
- **Kwoty:** pozycje idą jako `total_price_gross` (kwota zapłacona za całą pozycję, po rabacie) z `calculating_strategy` `keep_gross`, więc nie dzielimy ich na ceny jednostkowe. Netto i VAT liczy Fakturownia. Sklep porównuje `price_gross` faktury z kwotą zamówienia, a korekty z kwotą zwrotu (ze znakiem minus). Przy różnicy albo braku kwoty wstrzymuje wysłanie do KSeF i do klienta i pisze do admina. Darmowa dostawa nie jest pozycją.
- **Daty** (czas polski): sprzedaż i zapłata to dzień opłacenia, wystawienie to dzień wywołania. Na korekcie data zapłaty to dzień zwrotu.
- **Korekty** idą w kolejności zwrotów i czekają, aż wcześniejsze dokumenty będą gotowe (a przy KSeF przyjęte). Zwrot nadpłaty nie ma korekty. Gdy całe zamówienie wróci, zanim faktura powstała, nie powstaje ani faktura, ani korekta. Jeśli wcześniejsza próba nie dostała odpowiedzi, sklep szuka jej dokumentu jeszcze przez godzinę. „Wystaw fakturę” po częściowym zwrocie wystawia pełną fakturę i korekty.
- **PDF** sklep pobiera za każdym razem z Fakturowni i nie trzyma kopii. Daje go właścicielowi zamówienia, posiadaczowi linku do zamówienia i adminowi. Publicznych linków Fakturowni nie używamy.
- **Dane osobowe:** klucz idzie tylko w nagłówku. W logach i w `AuditLog` nie ma NIP-u, nazwy ani adresu, a z odmowy zapisujemy tylko nazwy pól.

## Dane firmy po NIP

Przycisk „Pobierz z GUS” (kasa, konto, okno „Wystaw fakturę”) woła `POST /api/gus`, a sklep pyta **wykaz podatników VAT** Ministerstwa Finansów.

- **Dlaczego wykaz, a nie GUS:** nie wymaga klucza ani rejestracji i odpowiada jednym zapytaniem JSON. API GUS (BIR1) wymaga klucza i SOAP. Minus: wykaz nie zna firm, które nigdy nie były zgłoszone do VAT. Te wpisują dane ręcznie.
- **Limit wykazu:** 100 zapytań na dobę z jednego adresu IP, potem blokada do północy. Sklep zatrzymuje się na 90, pamięta odpowiedzi przez dobę (tylko w pamięci serwera) i przyjmuje z jednego adresu 10 prób na 15 minut i 20 na dobę. Po błędzie wykazu przez minutę nikogo nie pyta.
- Cyfra kontrolna NIP-u jest sprawdzana przed zapytaniem. Po 5 sekundach bez odpowiedzi albo przy błędzie klient widzi prośbę o ręczne wpisanie danych, a formularz działa dalej.
- Z odpowiedzi bierzemy tylko nazwę i adres (siedziba, a gdy jej brak, miejsce działalności). Nazwy dłuższej niż pole w formularzu nie skracamy, klient wpisuje ją sam. Rachunki bankowe i nazwiska pomijamy. NIP nie trafia do logów ani do adresu w sklepie.
- Poza produkcją działa atrapa, która zna tylko NIP `1234563218`. Prawdziwy wykaz włącza `COMPANY_LOOKUP_PROVIDER=vat-register`.

## Do sprawdzenia na koncie testowym

Bez konta nie dało się potwierdzić (testy używają atrapy napisanej według dokumentacji):

- [ ] wyszukiwanie `oid` i odpowiedź przy powtórzonym `oid_unique`,
- [ ] kwoty przy `keep_gross`, gdy pozycja nie dzieli się równo, i suma VAT przy kilku stawkach,
- [ ] wygląd korekty: znak kwot, „do zwrotu”, status `paid` i `paid_date`,
- [ ] czy klient o tym samym NIP-ie nie dostaje na fakturze starszych danych z kartoteki Fakturowni,
- [ ] statusy KSeF przy włączonej automatycznej wysyłce i komunikaty odrzucenia,
- [ ] limit zapytań konta (dokumentacja go nie podaje; 429 sklep ponawia).

## Do decyzji księgowej

- [ ] TODO(owner): data sprzedaży przy przedpłacie (przyjęto dzień opłacenia, a nie wysyłki),
- [ ] TODO(owner): zwrot przed wystawieniem faktury (przyjęto pełną fakturę i korektę, a przy zwrocie całości brak dokumentów),
- [ ] TODO(owner): treść przyczyny korekty („Zwrot towaru lub kosztów dostawy”) i stawka VAT dostawy,
- [ ] TODO(owner): paragon albo faktura imienna dla pozostałych zamówień; miejsce w kodzie: `queueInvoiceOfPaidOrder()`,
- [ ] TODO(owner): początek obowiązku KSeF i wyjątek 10 000 zł.

## Źródła (stan na 29.12.2026)

- [API Fakturowni, README](https://github.com/fakturownia/api) (uwierzytelnienie, `oid`, `oid_unique`, `total_price_gross`, korekty, PDF)
- [KSeF w API Fakturowni](https://github.com/fakturownia/api/blob/master/KSeF.md) (`gov_status`, `gov_id`, `send_to_ksef`)
- [Skrót API](https://fakturownia.pl/api.md)
- [API wykazu podatników VAT](https://www.gov.pl/web/kas/api-wykazu-podatnikow-vat) (adres od 15.10.2026, limity, budowa odpowiedzi)
- [Metody przeliczania kwot na fakturach](https://fakturownia.pl/metody-przeliczania-kwot-na-fakturach-vat)
