# Sprawy prawne i księgowe – zadania dla właściciela

Te punkty muszą rozstrzygnąć właściciel, prawnik albo księgowa. Kod przyjmuje bezpieczne ustawienia domyślne opisane przy każdym punkcie. Źródła w tym pliku to punkt wyjścia do rozmowy ze specjalistą, a nie porada prawna ani podatkowa.

**Wszystkie punkty zamknij przed startem sklepu.** Punkt 13 blokuje feed Google.

## 9. Przekaz o przechowywaniu broni

- [ ] Prawnik albo osoba z pozwoleniem sprawdza hasła, opisy produktów i poradnik pod kątem przepisów o przechowywaniu broni.
- [ ] Właściciel decyduje, co z produktem sprzedawanym jako „Uchwyt na pistolet pod biurko”: zmiana nazwy i opisu, inne zastosowanie albo wycofanie ze sklepu.

**Dlaczego:** [rozporządzenie o przechowywaniu broni](https://api.sejm.gov.pl/eli/acts/DU/2023/364/text.html) wymaga urządzeń co najmniej klasy S1 według PN-EN 14450 oraz broni rozładowanej i z odłączonym magazynkiem na czas przechowywania.

**Co już przyjęto:** hasło strony głównej to „Porządek w szafie na broń. Wszystko na swoim miejscu.”, a opisy mówią o montażu wewnątrz szafy lub sejfu. Przykładowy produkt w danych testowych nazywa się „Uchwyt na pistolet do szafy”, a frazy „pod biurko” nie ma w `docs/SEO.md`.

## 10. KSeF i dokumenty sprzedaży

- [ ] Księgowa potwierdza, od kiedy firma ma obowiązek wystawiania faktur w KSeF.
- [ ] Księgowa ustala, czy ma zastosowanie wyjątek dla sprzedaży do 10 000 zł miesięcznie.
- [ ] Księgowa ustala, czy sprzedaż B2C wymaga kasy fiskalnej i paragonu, czy firma korzysta ze zwolnienia. Sklep nie drukuje paragonów, więc obowiązek kasy oznacza dodatkową pracę.
- [ ] Właściciel potwierdza, że konto Fakturowni ma włączoną wysyłkę do KSeF.

**Dlaczego:** obowiązek wchodzi etapami i źródła różnią się co do tego, kogo obejmuje wyjątek 10 000 zł. Według [PKO BP](https://www.pkobp.pl/firmy/uslugi-dla-firm/e-ksiegowosc/faktury-elektroniczne) od stycznia 2027 r. dotyczy wszystkich przedsiębiorców. Sprawdź to w [odpowiedziach MF](https://www.podatki.biz/artykuly/ksef-2-0-w-pytaniach-i-odpowiedziach-mf-czesc-i_34_59974.htm) i ustawie o VAT.

**Co już przyjęto:** faktury VAT na firmę i korekty po zwrotach tworzy Fakturownia (Etap 13). Klient dostaje PDF, a przy włączonym KSeF dopiero z numerem KSeF. Pytania do księgowej o daty, zwroty przed wystawieniem faktury i treść korekty są w `docs/FAKTUROWNIA.md`. Paragon albo faktura imienna dla pozostałych zamówień pozostają `TODO(owner)`: sklep ich nie wystawia.

## 11. Oceny z Allegro

- [ ] Właściciel ustala, czy „[OCENA] · [LICZBA] opinii” to ocena sklepu, czy konkretnego produktu.
- [ ] Prawnik potwierdza, jak opisać pochodzenie opinii i sposób ich weryfikacji.

**Dlaczego:** ocena sklepu pokazana przy produkcie może wyglądać jak opinia o tym produkcie, a sprzedawca musi informować, czy i jak sprawdza autentyczność opinii.

**Co już przyjęto:** do czasu decyzji pokazujemy tylko ocenę sklepu na stronie głównej, z dopiskiem, że pochodzi z Allegro. Na karcie produktu oceny nie ma, choć jest na ekranie 02. `AggregateRating` liczymy tylko z opinii o produktach wystawionych w sklepie (punkt 15), nigdy z oceny z Allegro.

## 12. Prawo konsumenckie i produkt

- [ ] **Omnibus a kody rabatowe:** prawnik ocenia, czy publicznie dostępne kody (WITAJ10, DOSTAWA0) i promocja „−15% na wszystko” wymagają pokazania najniższej ceny z 30 dni.
- [ ] **Omnibus – reguły liczenia ceny:** prawnik weryfikuje poniższą interpretację, wdrożoną w Etapie 4 (`src/lib/pricing`):
  1. Ponowny zapis trwającej promocji nie zmienia daty jej początku, więc najniższą cenę z 30 dni liczymy od prawdziwego początku obniżki.
  2. Ta sama promocja, która się pogłębia, to jedna obniżka i porównuje się z ceną sprzed jej startu. Inna promocja zaraz po pierwszej albo podniesiona cena promocyjna to nowa obniżka, porównywana z 30 dniami przed nią, więc także z wcześniejszą ceną promocyjną (od Etapu 12a, ostrożniej niż w Etapie 4).
  3. Zwykłe obniżenie ceny bazowej nie jest promocją: bez ceny przekreślonej i bez informacji Omnibus.
  4. Produkt w promocji od pierwszego dnia sprzedaży pokazuje jako najniższą cenę z 30 dni samą cenę promocyjną.
  5. Promocja zakończona przed czasem i włączona ponownie to nowa obniżka: w jej 30 dniach jest już poprzednia cena promocyjna.
- [ ] **Rabat na zestaw a Omnibus (Etap 12a):** rabat widać dopiero w koszyku, nie zmienia ceny produktu i nie trafia do historii cen. Prawnik ocenia, czy wymaga informacji o najniższej cenie z 30 dni i jak go opisać w regulaminie.
- [ ] **Zwrot części zestawu (Etap 12a):** klient, który odstępuje od umowy tylko co do części zestawu, dostaje kwotę zapłaconą za zwracane sztuki (po rabacie), a rabat na zatrzymane sztuki zostaje. Prawnik potwierdza to rozwiązanie i zapis w regulaminie.
- [ ] **GPSR:** prawnik potwierdza obowiązki informacyjne przy produkcie: dane producenta, oznaczenie, ostrzeżenia dotyczące magnesów, małych elementów i montażu. Miejsce na te dane jest w sklepie (Etap 14c), a sklep niczego nie wpisuje sam. TODO(owner): podać producenta w „Ustawienia” → „Producent (GPSR)” oraz sprawdzone ostrzeżenia i informacje przy każdym produkcie (formularz produktu).
- [ ] **Odstąpienie od umowy:** prawnik potwierdza, że projekty „na wymiar” są wyłączone z 14-dniowego prawa odstąpienia, a zwykły produkt drukowany na zamówienie nie jest.
- [ ] **Regulamin:** prawnik przygotowuje albo sprawdza regulamin, politykę prywatności i politykę zwrotów.
- [ ] **Zwroty i reklamacje w sklepie (Etap 8b-2):** prawnik sprawdza (a) brzmienie formularza odstąpienia i reklamacji oraz e-maila potwierdzającego przyjęcie zgłoszenia (`src/content/pl/returns.ts`), w tym zdanie o zwrocie ceny produktów i najtańszej dostawy; (b) termin reklamacji: sklep przyjmuje ją przez 2 lata od dostarczenia (TODO(owner): potwierdzić termin i podstawę); (c) że odstąpienie i reklamację można zgłosić przed dostarczeniem. Regulamin opisuje oba sposoby zgłoszenia: z konta albo ze strony zamówienia.
- [ ] **Terminy i decyzje w panelu zwrotów (Etap 10c):** prawnik sprawdza (a) termin zwrotu pieniędzy przy odstąpieniu: 14 dni od dnia otrzymania oświadczenia, bez liczenia tego dnia i bez przesuwania z weekendów i świąt; (b) wstrzymanie zwrotu do otrzymania towaru albo dowodu jego odesłania: panel nie skraca wtedy 14 dni, a gdy dowód przyjdzie później, pokazuje termin w dniu jego otrzymania; (c) 14 dni na odpowiedź na reklamację i skutek braku odpowiedzi; (d) zwrot kosztu dostawy przy odstąpieniu tylko od części zamówienia: panel zostawia go decyzji admina; (e) brzmienie e-maili o decyzji i zwrocie (`src/content/pl/emails.ts`). TODO(owner): stały tekst z adresem do odesłania towaru, dziś wpisywany ręcznie w wiadomości do klienta.
- [ ] **Gość po 90 dniach:** link do zamówienia wygasa po 90 dniach, a reklamacja przysługuje dłużej. Strona zamówienia i e-mail potwierdzający informują, że po wygaśnięciu linku reklamację zgłasza się na adres e-mail sklepu ze strony Kontakt. TODO(owner): wpisz adres w panelu, „Ustawienia” → „Kontakt dla klientów”; bez niego strona Kontakt i stopka e-maili nie pokazują adresu. Regulamin podaje ten adres jako kanał reklamacji.
- [ ] **Usunięcie konta i anonimizacja:** po usunięciu konta zostają zamówienia bez danych osobowych (pozycje, kwoty, daty, statusy; dane do faktury tylko przy zamówieniu z fakturą), zamknięte zgłoszenia bez opisu, zgody bez identyfikatora konta oraz `emailHmac`. Konta nie można usunąć przy zamówieniu w realizacji ani otwartym zgłoszeniu. Prawnik ocenia zakres i opis w polityce prywatności. TODO(owner): okres przechowywania zanonimizowanych zamówień (5 lat księgowych) i zgód.
- [ ] **Zgoda w kasie:** prawnik sprawdza brzmienie jedynego obowiązkowego checkboxa „Akceptuję regulamin i zapoznałem/am się z polityką prywatności” (`src/content/pl/checkout.ts`). Zaznaczenie zapisuje dwa wpisy w `Consent` (`TERMS` i `PRIVACY`) z wersją dokumentu. Do oceny: czy jeden checkbox wystarcza i czy forma „zapoznałem/am się” jest właściwa dla polityki prywatności, która jest obowiązkiem informacyjnym, a nie zgodą.
- [ ] **Szkice stron prawnych:** regulamin, polityka prywatności, zwroty i „Dostawa i płatności” mają w Etapie 6 szkice opisujące działanie kasy (terminy płatności 30 minut i 3 dni, czas wysyłki, brak odbioru osobistego i pobrania, odbiorcy danych: Przelewy24, Furgonetka, Fakturownia). Pola w nawiasach kwadratowych i całość tekstu sprawdza prawnik przed startem. Ostateczne teksty wkleja i publikuje właściciel w panelu, „Ustawienia” → „Regulamin i dokumenty” (Etap 12b-2); do tego czasu klient widzi szablon bez akapitów z pustymi miejscami, a wyszukiwarki go nie pokazują. **Regulamin i politykę prywatności trzeba opublikować przed startem:** szablon ma stałą wersję `2026-11-draft`, choć jego treść zależy od danych firmy, więc nie jest dowodem zaakceptowanego tekstu.
- [ ] **Pseudonim e-maila (`emailHmac`) i rejestr zgód:** sklep przechowuje HMAC znormalizowanego e-maila (klucz `IDENTITY_HMAC_KEY`, `docs/ARCHITECTURE.md`, sekcja 6) przy zamówieniach, użyciach kodów rabatowych i zgodach (`Consent`, od Etapu 8b). HMAC zostaje także po usunięciu konta i anonimizacji zamówienia, bo pozwala (a) egzekwować limity kodów „na klienta” i „tylko pierwsze zamówienie” oraz (b) wykazać udzielenie albo wycofanie zgody (art. 7 ust. 1 RODO) na żądanie organu. Prawnik ocenia podstawę (prawnie uzasadniony interes, art. 6 ust. 1 lit. f) i opis w polityce prywatności. TODO(owner): okres przechowywania zgód i HMAC (np. okres przedawnienia roszczeń albo 5 lat jak dokumenty księgowe).
- [ ] **Newsletter (Etap 14c):** prawnik sprawdza (a) treść zgody w kasie i w koncie oraz e-maila z potwierdzeniem (`src/content/pl/checkout.ts`, `account.ts`, `newsletter.ts`) i opis w polityce prywatności; (b) że zgoda klienta z kontem nie wymaga osobnego potwierdzenia, bo adres potwierdziła rejestracja; (c) że goście, którzy zaznaczyli zgodę przed Etapem 14c bez potwierdzenia adresu, nie są na liście; (d) czy link w e-mailu z potwierdzeniem i strona `/newsletter` spełniają wymóg łatwego wycofania zgody. **Każda kampania z zewnętrznego narzędzia musi zawierać link wypisania z eksportu listy, a eksport trzeba pobierać tuż przed wysyłką,** bo wypisanie w sklepie nie zmienia listy skopiowanej wcześniej. TODO(owner): okres przechowywania zgód (punkt o pseudonimie e-maila).
- [ ] **Dane zapisane w koncie:** klient sam zapisuje adresy dostawy, ulubione paczkomaty i dane firm do faktury (do 10 każdego rodzaju, Etap 8b). Usuwa je sam albo razem z kontem. Polityka prywatności opisuje ten cel (wygoda przy kolejnych zamówieniach) i podstawę (umowa o prowadzenie konta).
- [ ] **Dziennik akcji admina (`AuditLog`):** panel zapisuje każdą akcję admina z jego pełnym adresem IP, datą i zmianą (statusy i kwoty, bez danych klientów), a wiersze starsze niż 12 miesięcy usuwa zadanie `retention` (Etap 10a). Prawnik ocenia, czy polityka prywatności ma opisać to przetwarzanie (dane osób obsługujących sklep, cel: bezpieczeństwo i rozliczalność, art. 6 ust. 1 lit. f) i czy 12 miesięcy to właściwy okres.
- [ ] **Kopie zapasowe:** usunięte dane zostają w zaszyfrowanych kopiach jeszcze 30 dni (plus czas wersji w magazynie), a po odtworzeniu usunięcia są powtarzane (`docs/DEPLOYMENT.md`, „Odtworzenie z kopii”). Prawnik potwierdza ten okres i zapis w polityce prywatności.
- [ ] **Kopie wiadomości do klientów:** „Napisz do klienta” w panelu (Etap 10b-2) wysyła kopię na skrzynkę sklepu (adresy powiadomień z „Ustawień”, a bez nich `ADMIN_NOTIFY_EMAIL`), a sklep zapisuje tylko fakt wysłania. TODO(owner): ustalić, jak długo te wiadomości zostają w skrzynce, i opisać korespondencję w polityce prywatności.
- [ ] **„Pobierz z GUS”:** po kliknięciu serwer sklepu wysyła NIP do wykazu podatników VAT Ministerstwa Finansów (bez adresu IP i innych danych klienta, `docs/FAKTUROWNIA.md`). Prawnik ocenia, czy polityka prywatności ma o tym wspomnieć.
- [ ] **Mapa punktów w kasie:** z kluczem mapy kasa ładuje skrypt `furgonetka.pl` dopiero po kliknięciu „Wybierz na mapie”. Od tej chwili przeglądarka klienta łączy się z Furgonetką (adres IP, ewentualne pliki cookies tej strony). Prawnik ocenia, czy polityka prywatności ma o tym mówić i czy mapa wymaga osobnej zgody. Przyjęto, że nie: mapa ładuje się wyłącznie na żądanie klienta, przy przycisku jest o tym informacja, a paczkomat można wybrać z listy.
- [ ] **Polityka cookies i baner (Etap 14):** prawnik sprawdza (a) szablon „Polityka cookies” (`src/content/pl/legal.ts`) i tekst banera (`src/content/pl/cookies.ts`); (b) że bez analityki sklep może nie pokazywać banera, bo używa tylko niezbędnych cookies, w tym „znanego urządzenia” na rok; (c) ważność wyboru (6 miesięcy) i okres przechowywania zapisów w `Consent`. TODO(owner): wybrać Google Analytics 4 albo Plausible (albo nic) i podać zmienną; przy GA4 zawrzeć umowę powierzenia, ustawić w Google okres przechowywania danych i wyłączyć automatyczne odsłony (`docs/ARCHITECTURE.md`, „Zgoda na analitykę”).
- [ ] **Wzór formularza odstąpienia (Etap 14):** strona `/formularz-odstapienia` ma wzór z załącznika nr 2 do ustawy o prawach konsumenta z danymi sprzedawcy z „Ustawień”. Prawnik sprawdza treść (`src/content/pl/withdrawal-form.ts`), adres do zwrotów.
- [ ] **Odstąpienie przez internet i trwały nośnik (Etap 14c):** prawnik sprawdza (a) teksty dwóch kroków, przycisków i e-maila potwierdzającego (`src/content/pl/withdrawal.ts`, `returns.ts`); (b) czy treść regulaminu, dokumentu „Zwroty” i wzoru w e-mailu z potwierdzeniem zamówienia wystarcza jako trwały nośnik i pouczenie; (c) przyjmowanie oświadczeń po 14 dniach: sklep je zapisuje i oznacza, a decyduje właściciel. **Opublikowany dokument „Zwroty” trafia do e-maila jako pouczenie, więc musi zawierać pełne pouczenie o odstąpieniu.** Bez opublikowanych dokumentów i danych firmy e-mail wychodzi bez nich. TODO(owner): opublikować oba dokumenty i wpisać dane firmy przed startem.

**Co już przyjęto:** Omnibus jest liczony dla cen promocyjnych i promocji zaplanowanych, a kody są poza historią cen. Dane GPSR pokazujemy na stronie produktu dopiero po ich wpisaniu.

## 13. Google Merchant Center i reklamy

- [ ] Właściciel zakłada konto Merchant Center i sprawdza, czy produkty 3DP przechodzą [zasady dotyczące niebezpiecznych produktów](https://support.google.com/merchants/answer/6150004).
- [ ] Właściciel zgłasza wynik, a dopiero potem włączamy feed `/feed/google.xml`.

**Dlaczego:** polityka zakazuje części do broni i wymienia magazynki. Uchwyty nie są częściami broni, ale automatyczna klasyfikacja może je zablokować, a naruszenia mogą skutkować zawieszeniem konta. Polityka obejmuje także stronę docelową.

**Co już przyjęto:** feed jest wstrzymany. Produkty na magazynki mają `googleFeedExcluded=true` i nie trafią do niego także po włączeniu.

## 14. Zasady sprzedaży (decyzje właściciela)

- [ ] **Próg darmowej dostawy a rabat:** właściciel decyduje, czy próg liczyć od kwoty przed rabatem, czy po nim.
- [ ] **Ubezpieczenie przesyłek:** sklep nie deklaruje w Furgonetce wartości paczki, więc przesyłki nie mają dodatkowego ubezpieczenia (deklaracja wartości dolicza ubezpieczenie do każdej paczki, na sandboxie ok. 1,85 zł brutto przy 60 zł). Właściciel potwierdza, że przyjmuje ryzyko zgubienia lub uszkodzenia paczki do limitu odpowiedzialności przewoźnika, i ustala z prawnikiem, jak regulamin opisuje odpowiedzialność za przesyłkę.

**Co już przyjęto (wysyłka):** decyzja właściciela z 4.11.2026: bez deklarowanej wartości. Zmiana to pole `value` w `parcelBody()` (`src/lib/integrations/furgonetka/shipping.ts`) i test w `tests/unit/furgonetka-shipping.test.ts`.

**Co już przyjęto (próg):** próg liczymy po rabacie (`itemsGross - discountGross >= próg`), a koszyk pokazuje pod paskiem dopisek „Liczone od kwoty po rabacie.”. Zmiana to jedno miejsce: wywołanie `freeShippingProgress()` w `calculateCart()` (`src/lib/pricing/cart-totals.ts`), które dostaje sumę po rabacie, plus dopisek w `src/content/pl/cart.ts` i testy w `tests/unit/cart-totals.test.ts`.

## 15. Opinie klientów

Opinie i pole zgody w kasie są wyłączone, dopóki prawnik nie sprawdzi tych punktów. Teksty: `src/content/pl/reviews.ts` i `admin-reviews.ts`.

- [ ] **Zgoda na e-mail:** czy treść pola w kasie wystarcza i czy prośba o opinię to informacja handlowa, która wymaga tej zgody. Przyjęto, że wymaga. Pole jest osobne od newslettera i niezaznaczone.
- [ ] **Zbieranie zgód na zapas:** czy można pytać o zgodę, zanim opinie ruszą, i jak długo taka zgoda jest ważna.
- [ ] **Wycofanie zgody:** czy wystarcza link w e-mailu i przycisk na stronie. Link z e-maila obejmuje dotychczasowe zamówienia, link przy zamówieniu tylko to jedno, a przy następnym klient decyduje od nowa.
- [ ] **Informacja o sprawdzaniu opinii** na stronie produktu: czy opis (opinia tylko od kupującego, sprawdzenie po zamówieniu, publikacja dobrych i złych) spełnia obowiązek informacyjny i czy powtórzyć go w regulaminie.
- [ ] **Zasady moderacji:** czy lista powodów odrzucenia jest właściwa, czy klient ma dostać powód e-mailem (teraz widzi go przy zamówieniu) i czy potrzebna jest droga odwołania albo zgłoszenia cudzej opinii.
- [ ] **Usunięcie danych:** opublikowana opinia zostaje bez podpisu, jako „Klient sklepu”, z oceną i treścią. Czy to wystarcza, czy trzeba usuwać całość, także gdy klient napisał coś o sobie w treści.
- [ ] **Okresy przechowywania:** odrzucone opinie 12 miesięcy od decyzji, opublikowane bez terminu, dopóki istnieje produkt.
- [ ] **Regulamin i polityka prywatności:** kto może wystawić opinię, na jakiej podstawie ją publikujemy, prawa do treści, cel i okres przetwarzania. W szablonie polityki jest krótki opis do sprawdzenia, w regulaminie nie ma nic.

**Dlaczego:** sprzedawca musi informować, czy i jak sprawdza, że opinie pochodzą od kupujących, a ukrywanie złych opinii może być nieuczciwą praktyką rynkową.

**Co już przyjęto:** jedna prośba na zamówienie, 7 dni po dostawie, bez nagród za opinię. Opinię może wystawić także klient, który zwrócił towar.
