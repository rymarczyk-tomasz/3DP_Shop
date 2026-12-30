# Instrukcja prowadzenia sklepu

Dla osoby, która prowadzi sklep na co dzień. Nie trzeba znać się na programowaniu. Nazwy w cudzysłowie to dokładnie te napisy, które widać w panelu.

Najpierw przeczytaj rozdziały 1–3. Do reszty wracaj wtedy, gdy czegoś potrzebujesz.

**Spis treści**

1. [Logowanie i bezpieczeństwo](#1-logowanie-i-bezpieczeństwo)
2. [Zanim otworzysz sklep](#2-zanim-otworzysz-sklep)
3. [Codzienna praca](#3-codzienna-praca)
4. [Zamówienie od początku do końca](#4-zamówienie-od-początku-do-końca)
5. [Poprawianie, anulowanie i kontakt z klientem](#5-poprawianie-anulowanie-i-kontakt-z-klientem)
6. [Paczki i etykiety](#6-paczki-i-etykiety)
7. [Zwroty i reklamacje](#7-zwroty-i-reklamacje)
8. [Zwrot pieniędzy](#8-zwrot-pieniędzy)
9. [Faktury](#9-faktury)
10. [Produkty, zdjęcia i kategorie](#10-produkty-zdjęcia-i-kategorie)
11. [Promocje i kody rabatowe](#11-promocje-i-kody-rabatowe)
12. [Klienci i ich dane](#12-klienci-i-ich-dane)
13. [Newsletter](#13-newsletter)
14. [Opinie klientów](#14-opinie-klientów)
15. [Zapytania na wymiar i poradnik](#15-zapytania-na-wymiar-i-poradnik)
16. [Teksty i ustawienia](#16-teksty-i-ustawienia)
17. [Raporty](#17-raporty)
18. [Komunikaty „Wymaga uwagi”](#18-komunikaty-wymaga-uwagi)
19. [Do kogo z czym](#19-do-kogo-z-czym)

---

## 1. Logowanie i bezpieczeństwo

### Jak się zalogować

1. Wejdź na stronę sklepu, dopisz na końcu adresu `/admin` i naciśnij Enter.
2. Wpisz e-mail i hasło, kliknij „Zaloguj się”.
3. Otwórz w telefonie aplikację z kodami (np. Google Authenticator), przepisz 6 cyfr i kliknij „Potwierdź”.

Do panelu nie zalogujesz się przez Google. Po 8 godzinach sklep poprosi o ponowne logowanie. Na telefonie menu otwiera przycisk z trzema kreskami w lewym górnym rogu.

### Pierwsze logowanie

Sklep poprosi o włączenie weryfikacji dwuetapowej: podajesz hasło, skanujesz kod QR w aplikacji i wpisujesz 6 cyfr. Potem raz pokaże **kody zapasowe**. Zapisz je w menedżerze haseł albo wydrukuj i schowaj w bezpiecznym miejscu. Nie trzymaj ich tylko w tym samym telefonie.

### Zgubiony albo nowy telefon

1. Przy logowaniu, zamiast wpisywać kod, kliknij „Użyj kodu zapasowego” i wpisz jeden z kodów. Każdy działa tylko raz.
2. Poproś osobę, która opiekuje się serwerem, o **zresetowanie weryfikacji dwuetapowej**. W panelu nie da się tego zrobić samemu.
3. Zaloguj się ponownie. Sklep pokaże nowy kod QR i nowe kody zapasowe, jak za pierwszym razem.

Kod zapasowy wystarcza do zalogowania, ale nie do zmiany konta bankowego, loginu ani do usunięcia danych klienta. Do tego potrzebny jest kod z aplikacji.

**Zmieniasz telefon planowo?** Najpierw przenieś konta w samej aplikacji z kodami (większość aplikacji ma taką funkcję) i sprawdź logowanie, dopiero potem wyczyść stary telefon.

### Hasło i zasady

- Zapomniane hasło: na stronie logowania kliknij „Nie pamiętasz hasła?”. Link z e-maila działa 30 minut.
- Zmiana hasła: na stronie sklepu „Moje konto”, potem „Ustawienia i hasło”.
- Zmiana adresu, którym się logujesz: „Ustawienia sklepu”, karta „Login administratora”, przycisk „Zmień adres e-mail”.
- Po e-mailu „Nowe logowanie do konta”, jeśli to nie Ty, od razu zmień hasło.
- Nikt, także opiekun serwera, bank ani operator płatności, nie potrzebuje Twojego hasła ani kodu z aplikacji.
- Na cudzym komputerze po pracy kliknij „Wyloguj się”.

---

## 2. Zanim otworzysz sklep

Na stronie „Pulpit” jest karta „Zanim otworzysz sklep”. Pokazuje, co jeszcze zostało, a każda pozycja prowadzi do miejsca, w którym się to robi. Karta zniknie sama, gdy wszystko, co wymagane, będzie gotowe. Pozycje „opcjonalnie” możesz pominąć.

Karta niczego nie blokuje. Sklep działa także wtedy, gdy coś jest niezrobione, dlatego przejdź całą listę **przed** ogłoszeniem startu.

Kluczy do Przelewy24, Furgonetki, Fakturowni i poczty nie wpisuje się w panelu. Robi to opiekun serwera. W panelu sprawdzasz tylko, czy działają: „Wysyłka i płatności”, „Integracje”, „Testuj połączenie”.

**Do otwarcia sklep jest zamknięty.** Klienci widzą stronę „Sklep jest zamknięty”, a Ty po zalogowaniu do panelu cały sklep. Możesz też wysłać komuś link do podglądu, ma go opiekun serwera. On też otwiera sklep, gdy powiesz, że wszystko gotowe. Pełna lista rzeczy do zrobienia, krok po kroku, jest w `docs/LAUNCH.md`.

Na koniec zrób zakupy we własnym sklepie, najlepiej z telefonu: zamów, zapłać, nadaj paczkę i zwróć pieniądze.

---

## 3. Codzienna praca

Wystarczy raz lub dwa razy dziennie otworzyć „Pulpit” i przejść po kolei:

1. **„Wymaga uwagi”** – jeśli jest taka karta, coś przestało działać. Co zrobić, opisuje rozdział 18.
2. **„Przelewy do potwierdzenia”** – porównaj z wyciągiem z banku i potwierdź te, które wpłynęły.
3. **„Do wydrukowania”** – lista produktów i sztuk z opłaconych zamówień.
4. **„Do wysłania”** – opłacone zamówienia, które czekają na nadanie.
5. **„Zgłoszenia do załatwienia”** – zwroty i reklamacje, z terminem. Czerwone jest pilne.
6. **„Paczki do sprawdzenia”** – paczki, które wracają albo stoją w miejscu.
7. „Zapytania „na wymiar”” w menu – nowe pytania klientów.

Liczba przy „Zamówienia” w menu to opłacone zamówienia, które czekają na realizację.

O nowym zamówieniu przychodzi e-mail: po opłaceniu online albo od razu po złożeniu zamówienia z przelewem. Wyłączysz go w „Ustawienia sklepu”, przełącznikiem „E-mail o każdym nowym zamówieniu”.

---

## 4. Zamówienie od początku do końca

| Status | Co oznacza | Co robisz |
|---|---|---|
| „Oczekuje na płatność” | Klient zamówił, ale pieniędzy jeszcze nie ma | Przy przelewie sprawdzasz konto. Płatność online potwierdza się sama |
| „Opłacone” | Pieniądze są | Drukujesz i pakujesz |
| „W realizacji” | Kliknięto „Rozpocznij realizację” | Drukujesz i pakujesz |
| „Wysłane” | Paczka ma numer przesyłki | Nic, sklep sprawdza paczkę sam. Tylko paczkę z ręcznie wpisanym numerem oznaczasz jako dostarczoną |
| „Dostarczone” | Klient odebrał paczkę | Nic. Od tego dnia liczy się 14 dni na zwrot |
| „Anulowane” | Minął termin zapłaty albo ktoś anulował | Nic |
| „Zwrócone” | Oddano całą kwotę | Nic |

Krok po kroku:

1. Otwórz „Zamówienia” i kliknij zamówienie. Zakładki nad listą pokazują zamówienia według statusu. Znajdziesz je też po numerze, nazwisku albo e-mailu.
2. **Przelew tradycyjny:** gdy na koncie jest **cała** kwota, kliknij „Potwierdź przelew”, a potem „Tak, wpłynęła cała kwota”.
3. Jeśli druk potrwa, kliknij „Rozpocznij realizację”. Klient dostanie e-mail, że nad tym pracujesz. Ten krok możesz pominąć.
4. Kliknij „Kartka do paczki” i wydrukuj ją. Jest na niej, co spakować. Nie ma cen, więc można ją włożyć do środka.
5. Kliknij „Nadaj paczkę” (rozdział 6). Klient dostanie e-mail z numerem przesyłki.

**Sklep sam anuluje nieopłacone zamówienia:** po 3 dniach przy przelewie i po 30 minutach przy płatności online. Jeśli pieniądze przyjdą później, nic nie szkodzi: spóźniona płatność online przywraca zamówienie sama i dostajesz o tym e-mail, a przy przelewie otwórz anulowane zamówienie i kliknij „Potwierdź przelew”.

**Wpłynęła inna kwota?** Nie potwierdzaj przelewu. Kliknij „Napisz do klienta” i poproś o dopłatę albo oddaj nadwyżkę w swoim banku.

Na dole zamówienia jest „Historia”: kto, co i kiedy zrobił. W polu „Notatka wewnętrzna” możesz zapisać coś dla siebie. Klient jej nie widzi.

---

## 5. Poprawianie, anulowanie i kontakt z klientem

**Klient pomylił adres, telefon albo paczkomat.** Kliknij „Popraw dane”, zmień i zapisz. Działa do chwili nadania paczki, a dane do faktury do jej wystawienia. Sposobu dostawy i cen nie da się zmienić. Sklep nie pisze do klienta o zmianach, z jednym wyjątkiem: po zmianie adresu e-mail wysyła potwierdzenie z nowym linkiem na nowy adres, a stary link przestaje działać.

Zanim poprawisz e-mail albo adres, upewnij się, że prosi o to naprawdę ten klient, na przykład oddzwaniając na numer z zamówienia.

**Klient chce zrezygnować:**

- przed zapłatą: kliknij „Anuluj zamówienie”. Klient dostanie e-mail,
- po zapłacie: nie ma już „Anuluj zamówienie”, oddajesz pieniądze (rozdział 8).

**Chcesz napisać do klienta.** Kliknij „Napisz do klienta”. Kopia przyjdzie na Twój e-mail. Sklep nie zapisuje treści.

**„Nieudane e-maile”.** Jeśli przy zamówieniu jest taka ramka, sprawdź adres klienta, popraw go w razie potrzeby i kliknij „Wyślij ponownie”.

---

## 6. Paczki i etykiety

### Nadanie z panelu

1. Przy zamówieniu kliknij „Nadaj paczkę” i potwierdź. Sklep zamawia przesyłkę na Twoim koncie Furgonetki, a **opłata idzie według jej cennika**.
2. Kliknij „Pobierz etykietę”, wydrukuj ją i naklej.
3. Zanieś paczkę do paczkomatu albo oddaj kurierowi. Kuriera zamawiasz w panelu Furgonetki, nie w sklepie.

Jeśli panel napisze „Brak wagi w produktach”, przyjął 500 g na sztukę. Wpisz prawdziwą wagę w produkcie, żeby uniknąć dopłat.

**Panel napisał, że system wysyłkowy nie odpowiada.** Kliknij „Nadaj paczkę” jeszcze raz. Sklep rozpozna tę samą paczkę i nie zamówi drugiej. Jeśli to nie pomoże, odczekaj 5 minut i sprawdź paczkę w panelu Furgonetki.

### Paczka nadana poza sklepem

Kliknij „Wpisz numer przesyłki”, podaj numer i zapisz. Takiej paczki sklep nie śledzi sam, więc gdy dojdzie, kliknij „Oznacz jako dostarczone”.

### „Paczka wraca” i „Paczka stoi”

- „Paczka wraca” – klient jej nie odebrał albo był błąd w adresie. Napisz do klienta i ustal, czy wysyłasz ponownie. Drugą paczkę nadaj w panelu Furgonetki, bo zamówienie ma już swoją przesyłkę.
- „Paczka stoi” – od 5 dni nic się nie zmieniło. Sprawdź śledzenie i w razie potrzeby złóż reklamację u przewoźnika przez Furgonetkę.

O każdej takiej paczce przychodzi jeden e-mail.

---

## 7. Zwroty i reklamacje

Klient wysyła zgłoszenie ze swojego zamówienia. Ty dostajesz e-mail, a zgłoszenie jest w menu „Zwroty i reklamacje”, w zakładce „Otwarte”. Termin widać przy każdym zgłoszeniu.

### Zwrot (odstąpienie od umowy)

Klient ma na to 14 dni od otrzymania paczki i nie musi podawać powodu. Ty masz **14 dni od dnia zgłoszenia** na oddanie pieniędzy.

1. Otwórz zgłoszenie. Jeśli jest ostrzeżenie, że wpłynęło po terminie, sprawdź datę odbioru u przewoźnika.
2. Kliknij „Uznaj zgłoszenie” i napisz klientowi, na jaki adres i jak ma odesłać towar.
3. Chcesz poczekać na towar? Kliknij „Wstrzymaj zwrot do odesłania towaru”. Gdy dojdzie, kliknij „Towar dotarł”, a gdy klient przyśle potwierdzenie nadania, „Jest dowód odesłania”.
4. Kliknij „Zwrot pieniędzy” na stronie zgłoszenia (rozdział 8). Oddajesz cenę produktów i, przy zwrocie całego zamówienia, koszt najtańszej dostawy.

Zgłoszenia złożonego w terminie zwykle nie wolno odrzucić.

### Reklamacja (wada produktu)

Masz **14 dni na odpowiedź**. Brak odpowiedzi zwykle oznacza, że reklamacja jest uznana, więc nie przegap terminu.

- Uznajesz: „Uznaj zgłoszenie” i napisz, co zrobisz: naprawa, wymiana albo zwrot pieniędzy.
- Nie uznajesz: „Odrzuć zgłoszenie” i podaj uzasadnienie.
- Po naprawie albo wymianie kliknij „Rozlicz bez zwrotu pieniędzy”.

W spornej sprawie zapytaj prawnika, zanim odpowiesz.

---

## 8. Zwrot pieniędzy

Zrób go ze strony **zgłoszenia**, jeśli klient je wysłał, a w pozostałych przypadkach ze strony **zamówienia**. Przycisk nazywa się „Zwrot pieniędzy”.

1. Wybierz, ile sztuk zwracasz, i zaznacz koszt dostawy, jeśli też go oddajesz. Kwotę sklep liczy sam, z uwzględnieniem rabatów.
2. **Płatność online:** kliknij „Zwróć …”. Pieniądze wracają przez operatora płatności. Tego nie da się cofnąć.
3. **Przelew tradycyjny:** najpierw zrób przelew w swoim banku, a potem wpisz jego datę i kliknij „Zapisz zwrot …”.

Klient dostanie e-mail, a jeśli miał fakturę, sklep wystawi korektę.

- **„W toku”** – poczekaj. Sklep ponawia sam. **Nie zlecaj zwrotu drugi raz.**
- **„Nieudany”** – sprawdź przyczynę w panelu operatora, na przykład brak środków na koncie.
- **„Zwróć podwójną wpłatę”** – pojawia się, gdy klient zapłacił dwa razy. Oddaje tylko drugą wpłatę.
- **Ostrzeżenie o możliwym podwójnym zwrocie** – zanim cokolwiek klikniesz, sprawdź oba zwroty w panelu operatora.

---

## 9. Faktury

Jeśli klient zaznaczył w kasie fakturę na firmę, sklep po opłaceniu sam wystawia ją w Fakturowni i wysyła e-mailem. Po zwrocie pieniędzy sam wystawia korektę. Stan widać przy zamówieniu, w sekcji „Faktury”.

- **Klient poprosił o fakturę później:** kliknij „Wystaw fakturę” i uzupełnij dane firmy. Po wystawieniu nie da się ich zmienić.
- **„Nie wystawiono”:** przeczytaj powód obok, popraw i kliknij „Spróbuj teraz”.
- **Dokument poprawiony w Fakturowni:** kliknij „Sprawdź stan”.
- **Nie wystawiaj faktury ręcznie**, gdy jest napisane „Czeka na wystawienie”. Powstałyby dwie.

„Wystawianie faktur nie jest skonfigurowane” oznacza, że Fakturownia nie jest podłączona. Wtedy faktury wystawiasz sam, poza sklepem.

O sprzedaż bez faktury (ewidencja, kasa fiskalna) i o KSeF zapytaj księgową.

---

## 10. Produkty, zdjęcia i kategorie

### Nowy produkt

1. „Produkty”, „Dodaj produkt”.
2. Wpisz nazwę i opis, dodaj zdjęcia, cenę, kategorię i SKU, czyli własny symbol produktu.
3. W części „Dostępność i wysyłka” wybierz „Gotowy” (wysyłka w 24–48 h) albo „Na zamówienie” i liczbę dni. Uzupełnij wagę i gabaryt.
4. W części „Bezpieczeństwo produktu (GPSR)” wpisz ostrzeżenia i zasady używania. Tylko sprawdzone informacje.
5. „Status” ustaw na „Widoczny w sklepie” albo zostaw „Szkic”, jeśli chcesz dokończyć później.
6. Zapisz. Link „Podgląd” na dole ekranu pokazuje, jak produkt wygląda w sklepie. Szkic widzisz tylko Ty.

### Podobny produkt

Otwórz produkt, który już jest, i kliknij „Utwórz kopię”. Powstanie szkic z tym samym opisem, zdjęciami, ceną i specyfikacją. Zmień nazwę, SKU i to, czym się różni, a potem ustaw „Widoczny w sklepie”. Cena promocyjna, plakietka i teksty dla Google się nie kopiują. Promocja na cały sklep albo na tę samą kategorię obejmie też kopię. Usunięcie jednego z tych produktów nie zabiera zdjęć drugiemu.

### Zdjęcia

- JPG, PNG albo WebP, do 10 MB. Najlepiej jasne, ostre i kwadratowe.
- Pierwsze zdjęcie jest główne. Kolejność zmienisz, przeciągając je, albo strzałkami.
- Przy każdym zdjęciu wpisz, co na nim widać. To ważne dla Google i dla osób niewidomych.
- Fotografuj produkty w szafie albo sejfie.

### Ukryć, wstrzymać czy usunąć?

| Co chcesz zrobić | Jak | Co widzi klient |
|---|---|---|
| Chwilowo nie sprzedawać | „Wstrzymana sprzedaż” na liście produktów | Produkt z napisem „Chwilowo niedostępny” |
| Schować produkt | wyłącz „Widoczny” na liście | Nic |
| Usunąć | „Usuń” | Nic, a adres prowadzi do kategorii |

Usunięty produkt przywrócisz: filtr „Widoczność”, „Usunięte”, „Przywróć”. Stare zamówienia zawsze zachowują nazwę i cenę z dnia zakupu.

Sklep **nie liczy sztuk w magazynie**. Jeśli czegoś nie możesz teraz wydrukować, wstrzymaj sprzedaż albo ustaw „Na zamówienie”.

### Kategorie

W „Kategorie” zmieniasz nazwy, kolejność, zdjęcia kafelków i to, co jest w menu. Usunąć można tylko kategorię bez produktów. Przy zmianie adresu strony stary adres sam przekierowuje na nowy.

---

## 11. Promocje i kody rabatowe

Wszystko jest w „Promocje i kody”, a pojedynczą cenę obniżysz też w produkcie („Cena promocyjna”).

| Co chcesz | Gdzie |
|---|---|
| Obniżyć cenę jednego produktu | produkt, „Cena promocyjna” |
| Obniżyć ceny w całym sklepie albo kategorii, np. na Black Friday | „Nowa promocja” |
| Dać rabat za kupienie kilku rzeczy razem | „Nowy zestaw” |
| Dać kod do wpisania w kasie | „Nowy kod” |
| Darmowa dostawa od kwoty | „Wysyłka i płatności”, „Darmowa dostawa od (zł)” |

Ważne zasady:

- Daty „Od” i „Do” obejmują oba dni w całości.
- Promocje się nie sumują. Klient płaci najniższą z cen.
- W zamówieniu działa jeden kod i nie obniża produktów, które już są tańsze albo są w zestawie.
- Próg darmowej dostawy liczy się po rabatach.
- Użytego kodu nie da się usunąć ani zmienić jego rabatu. Wyłącz go i dodaj nowy.

### Najniższa cena z 30 dni (Omnibus)

Prawo wymaga, żeby przy każdej obniżce podać najniższą cenę z 30 dni **przed** obniżką. Sklep zapisuje historię cen i pokazuje tę kwotę sam. Nic nie musisz liczyć.

Przykład: produkt kosztował 60 zł, przez tydzień był za 50 zł, a potem znowu za 60 zł. Jeśli dwa tygodnie później zrobisz promocję na 45 zł, sklep napisze, że najniższa cena z 30 dni to 50 zł, a nie 60 zł.

Dlatego nie podnoś ceny tuż przed promocją, żeby rabat wyglądał na większy. To zabronione, a sklep i tak pokaże prawdziwą najniższą cenę. O zniżkach nie pisz też w nazwie ani w opisie produktu.

---

## 12. Klienci i ich dane

W „Klienci” są osoby z kontem i goście, ich zamówienia i zgody.

**Klient pisze, że nie dostał linku do konta.** Takie konto ma czerwoną plakietkę „Niepotwierdzone od…”, a przycisk „Niepotwierdzone konta” pokazuje tylko te konta. Otwórz klienta i kliknij „Wyślij link ponownie”. Poproś też, żeby sprawdził spam. Sklep widzi tylko e-mail odrzucony od razu. Gdy poczta klienta zablokuje go później, informacja przyjdzie na skrzynkę, z której sklep wysyła, więc zaglądaj do niej. Klient bez potwierdzonego konta może kupić jako gość.

**Klient prosi o swoje dane albo o ich usunięcie (RODO).** Masz na to miesiąc.

1. Upewnij się, że prośba przyszła z adresu e-mail tego klienta.
2. Otwórz klienta i przejdź do „Dane osobowe (RODO)”.
3. Kopia danych: „Pobierz dane (JSON)”, wyślij plik klientowi i usuń go z komputera.
4. Usunięcie: „Usuń dane klienta”. Potrzebne jest hasło i kod z aplikacji. **Tego nie da się cofnąć.** Zamówienia zostają bez danych osobowych, a faktury bez zmian, bo wymagają tego przepisy.

Jeśli klient ma zamówienie w realizacji albo otwarte zgłoszenie, najpierw je dokończ.

**Zasady, których warto pilnować:** nie wysyłaj list klientów zwykłym e-mailem, nie trzymaj pobranych plików dłużej, niż trzeba, i nikomu nie mów, kto kupił w sklepie. Jeśli dane mogły trafić w niepowołane ręce, zadzwoń od razu do opiekuna serwera. Poważny wyciek trzeba zgłosić do UODO w ciągu 72 godzin.

---

## 13. Newsletter

Sklep zbiera zgody, ale sam nie wysyła newslettera. Robisz to w osobnym programie do wysyłki.

**Przed każdą wysyłką:**

1. Otwórz „Newsletter” i kliknij „Pobierz listę (CSV)”. Zawsze pobierz **nowy plik**, bo ktoś mógł się właśnie wypisać.
2. Wczytaj plik do programu do wysyłki **zamiast** starej listy, a nie obok niej.
3. Wstaw do wiadomości link z kolumny „Link wypisania”. Każda osoba ma własny.
4. Po wysyłce usuń plik z komputera.

Na liście są tylko osoby, które wyraziły zgodę i potwierdziły adres. Nie dopisuj nikogo ręcznie, także klientów z Allegro. Prośbę „proszę mnie wypisać” załatwia strona „Rezygnacja z newslettera” w stopce sklepu.

---

## 14. Opinie klientów

Opinię wystawia tylko osoba, która kupiła produkt i dostała paczkę. Każda opinia czeka, aż ją sprawdzisz.

**Włączenie.** W „Ustawieniach sklepu” kliknij „Ustawienia opinii”. Są tam dwa przełączniki, na start wyłączone. Włącz je dopiero, gdy prawnik sprawdzi teksty.

- **„Zgoda w kasie”** – klient może zaznaczyć w kasie, że chce dostać e-mail z prośbą o opinię. Możesz to włączyć wcześniej, żeby zbierać zgody od pierwszego zamówienia.
- **„Opinie w sklepie”** – klienci mogą wystawiać opinie, a opublikowane widać na stronach produktów. Kto wyraził zgodę, dostaje jeden e-mail 7 dni po dostawie. Do starszych zamówień sklep nie napisze.

**Sprawdzanie.** Pulpit pokazuje, ile opinii czeka. Otwórz „Opinie”, przeczytaj i kliknij „Opublikuj” albo „Odrzuć”. Przy odrzuceniu wybierz powód, klient zobaczy go przy swoim zamówieniu.

**Niska ocena nie jest powodem do odrzucenia.** Odrzucaj tylko wulgaryzmy, spam, dane osobowe, treść niezgodną z prawem i opinie nie na temat. Ukrywanie złych opinii wprowadza klientów w błąd i może być naruszeniem przepisów.

**Klient chce zmienić albo usunąć opinię.** Upewnij się, że pisze z adresu z zamówienia. Opublikowaną opinię zdejmij przyciskiem „Wycofaj” z powodem „na prośbę autora”, a czekającą odrzuć z tym samym powodem. Nowej opinii o tym samym produkcie z tego zamówienia klient nie wystawi, dopóki sklep pamięta poprzednią (odrzucone i wycofane usuwa po 12 miesiącach).

---

## 15. Zapytania na wymiar i poradnik

**Zapytania.** W „Zapytania „na wymiar”” otwórz wiadomość i kliknij „Odpowiedz e-mailem”. Jeśli to wycena, zaznacz „To wycena: ustaw status „Wysłano wycenę””. Gdy z zapytania powstanie zamówienie, wpisz jego numer. Zapytania bez zamówienia sklep usuwa po 12 miesiącach.

**Poradnik.** Artykuły pomagają klientom i pozycji w Google. W „Poradnik” są gotowe szkice. Miejsca oznaczone TODO trzeba uzupełnić przed włączeniem przełącznika „Opublikowany”. Teksty pisz sam i nie kopiuj ich z innych stron.

---

## 16. Teksty i ustawienia

### „Ustawienia sklepu”

- **„Dane firmy”** i **„Kontakt dla klientów”** – stopka, strona Kontakt i e-maile.
- **„Producent (GPSR)”** – dane na stronie każdego produktu, wymagane przepisami.
- **„Strona sklepu”** – tekst w pasku nad nagłówkiem i ocena z Allegro. Wpisuj tylko prawdziwą ocenę.
- **„Powiadomienia dla sklepu”** – na jakie adresy przychodzą e-maile o zamówieniach i awariach.
- **„Strona główna”**, „Zmień pierwszą kartę” – hasło, tekst, przyciski i duże zdjęcie na górze strony głównej. W przycisku wpisujesz adres strony w sklepie bez nazwy domeny, na przykład `/sklep`.
- **„Konto do przelewów”**, „Zmień konto” – potrzebne jest hasło i kod z aplikacji. O zmianie przychodzi e-mail. Jeśli to nie Ty, natychmiast zmień hasło.
- **„Regulamin i dokumenty”** – zmieniasz tekst, zapisujesz i klikasz „Opublikuj”. Dopóki nie opublikujesz, klienci widzą poprzednią wersję. Teksty daj najpierw do sprawdzenia prawnikowi.

### „Tryb serwisowy”

W „Ustawieniach sklepu” kliknij „Otwórz tryb serwisowy”, włącz przełącznik i zapisz. Po kilku sekundach klienci widzą stronę „Sklep jest teraz zamknięty” z Twoim komunikatem, a Ty nadal cały sklep. Osobie, która ma coś sprawdzić, wyślij link do podglądu z tej samej strony. Złożone zamówienia, wpłaty i paczki działają dalej.

Dopóki tryb jest włączony, przypomina o nim „Pulpit”. Po pracach wyłącz przełącznik i zapisz. Na urlop lepiej nie zamykać sklepu na długo, bo może wypaść z wyników Google: wpisz informację w pasku nad nagłówkiem albo wstrzymaj sprzedaż produktów.

### „Wysyłka i płatności”

Ceny i włączanie metod dostawy, darmowa dostawa, metody płatności, „Dane nadawcy” na etykiety i „Integracje”. Czerwony napis „Klienci nie mogą teraz składać zamówień” oznacza, że trzeba włączyć co najmniej jedną metodę dostawy i jedną metodę płatności.

### Ktoś zmienił to w innej karcie

Panel nie nadpisuje cudzych zmian. Jeśli odmówi zapisu, skopiuj swój tekst, kliknij „Wczytaj zapisaną wersję” i wprowadź zmianę jeszcze raz. Tak samo jest, gdy masz tę samą stronę otwartą dwa razy.

---

## 17. Raporty

W „Raporty” wybierasz okres i widzisz sprzedaż, najlepsze produkty i użycie kodów. Pliki do arkusza kalkulacyjnego pobierają przyciski „Pobierz sprzedaż CSV”, „Pobierz produkty CSV” i „Pobierz kody CSV”. Listę zamówień pobierzesz w „Zamówienia” przyciskiem „Eksport CSV”.

Sprzedaż liczy się w dniu wpłaty, a zwrot odejmuje się w dniu wypłaty. Szczegóły są na dole strony, w „Jak liczymy”. Raport nie zastępuje księgowości.

---

## 18. Komunikaty „Wymaga uwagi”

Karta na pulpicie i e-mail mówią to samo. O jednym rodzaju problemu przychodzi najwyżej jeden e-mail dziennie. Gdy problem minie, na pulpicie przez 3 dni widać „Znów działa”.

| Komunikat | Co zrobić |
|---|---|
| „Sklep nie wysyła e-maili” | „Wysyłka i płatności”, „Integracje”, „Testuj połączenie” przy poczcie. Sprawdź, czy skrzynka nie jest pełna albo nieopłacona. Jeśli test się nie udaje, zadzwoń do opiekuna serwera. Zaległe e-maile sklep wyśle sam |
| „E-maile, które nie wyszły” | Otwórz podane zamówienie, sprawdź adres klienta i kliknij „Wyślij ponownie” |
| „Zadania w tle nie działają” | Zadzwoń do opiekuna serwera **tego samego dnia**. Sklep sprzedaje, ale nie śledzi paczek, nie zmienia cen promocji i nie ponawia e-maili |
| „Operator płatności nie odpowiada” | Zajrzyj do panelu Przelewy24 i użyj „Testuj połączenie”. Jeśli trwa to ponad godzinę, zadzwoń do Przelewy24. Klienci mogą w tym czasie płacić przelewem |
| „Furgonetka: połącz konto ponownie” | „Wysyłka i płatności”, „Połącz ponownie”, zaloguj się do Furgonetki i zatwierdź |
| „Fakturownia nie wystawia faktur” | Poczekaj kilka godzin, sklep próbuje sam. Potem sprawdź konto w Fakturowni i „Testuj połączenie”. Nie wystawiaj tych faktur ręcznie |
| „Kopia zapasowa się nie udała” | Sklep działa. Zadzwoń do opiekuna serwera **tego samego dnia**, bo bez kopii po awarii stracisz zamówienia |
| „Nieudane logowania do panelu” | Jeśli to nie Ty pomyliłeś hasło, zmień je na nowe i poinformuj opiekuna serwera |

**Sklep w ogóle się nie otwiera.** Sprawdź na telefonie z wyłączonym Wi-Fi. Jeśli tam też nie działa, zadzwoń do opiekuna serwera. Nie zmieniaj w tym czasie ustawień.

---

## 19. Do kogo z czym

Wydrukuj tę tabelę i wpisz numery ręcznie. Nie dopisuj ich w tym pliku, bo każdy może go przeczytać.

| Sprawa | Do kogo | Telefon |
|---|---|---|
| Sklep nie działa, zadania w tle, poczta, klucze, reset weryfikacji dwuetapowej, wyciek danych | Osoba, która opiekuje się serwerem | |
| Płatności online, wypłaty, zwroty | Przelewy24 | |
| Etykiety, kurier, reklamacja paczki | Furgonetka | |
| Faktury i KSeF od strony technicznej | Fakturownia | |
| VAT, korekty, kasa fiskalna, KSeF | Księgowa | |
| Regulamin, reklamacje, RODO, bezpieczeństwo produktów | Prawnik | |

Gdy zgłaszasz problem, podaj: co chciałeś zrobić, co kliknąłeś, jaki był dokładny napis na ekranie i o której godzinie. Zrzut ekranu pomaga, ale zasłoń na nim dane klientów. Nigdy nie wysyłaj hasła ani kodów.
