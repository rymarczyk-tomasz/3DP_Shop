# Gdy coś się stanie

Dla właściciela i osoby, która opiekuje się serwerem. Znajdź swój przypadek i idź po kolei. Polecenia wpisujesz na serwerze jako `deploy`, w `/opt/3dp-shop`. Adresy, nazwiska i szczegóły zdarzenia zapisuj u siebie, **nie w repozytorium ani w issue: są publiczne**.

| Co widzisz | Rozdział |
|---|---|
| Dane klientów mogły trafić do kogoś obcego | [1](#1-wyciek-danych-klientów) |
| Klucz albo hasło trafiło w niepowołane miejsce | [2](#2-wyciekł-klucz) |
| Ktoś obcy był w panelu | [3](#3-przejęte-konto-administratora) |
| Klienci nie mogą zapłacić | [4](#4-nie-działają-płatności) |
| Sklep się nie otwiera | [5](#5-sklep-nie-działa) |
| Sklep zepsuł się po aktualizacji | [6](#6-złe-wdrożenie) |
| Baza jest uszkodzona albo pusta | [7](#7-utracona-baza) |

## Kontakty

Wpisz je do wydruku albo menedżera haseł, nie tutaj.

- TODO(owner): osoba, która opiekuje się serwerem, i jej zastępca.
- TODO(owner): prawnik od RODO.
- TODO(owner): telefon i numer klienta u dostawcy serwera, domeny, poczty i magazynu kopii.
- TODO(owner): opiekun w Przelewy24, Furgonetce i Fakturowni.

## Pierwsze kroki przy każdym ataku

1. **Zapisz godzinę**, od kiedy wiesz. Od niej liczy się 72 godziny (rozdział 1).
2. **Odetnij dostęp.** Zamknięcie sklepu zostawia panel, webhooki i linki do zamówień:

   ```bash
   sed -i '/^SHOP_CLOSED_KEY=/d' app.env && printf '\nSHOP_CLOSED_KEY=%s\n' "$(openssl rand -hex 32)" >> app.env && stack/deploy/deploy.sh restart
   curl -s -o /dev/null -w '%{http_code}\n' https://example.com      # adres sklepu; ma być 503
   ```

   Gdy dane dalej wyciekają, wyłącz stronę całkiem. Płatności rozpoczęte w tym czasie sklep sprawdzi później sam:

   ```bash
   stack/deploy/deploy.sh compose stop caddy      # z powrotem: compose start caddy
   ```

3. **Zachowaj ślady, zanim cokolwiek naprawisz.** Logi znikają przy wdrożeniu nowej wersji i przy zmianie ustawień, więc przy poważnym ataku zrób to przed punktem 2:

   ```bash
   (umask 077; stack/deploy/deploy.sh compose logs --no-color --timestamps > ~/incydent-logi.txt)
   (umask 077; stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c '\copy (SELECT * FROM "AuditLog" ORDER BY "createdAt") TO STDOUT CSV HEADER' </dev/null > ~/incydent-dziennik.csv)
   ```

   Pliki pobierz (`scp`) i skasuj z serwera. Dziennik ma adresy IP administratorów, więc traktuj go jak dane osobowe. Przejętego serwera nie kasuj: zrób u dostawcy migawkę dysku.
4. **Prowadź notatki:** godzina, co zrobiłeś, kto wie. Będą potrzebne w rejestrze naruszeń.

## 1. Wyciek danych klientów

Naruszenie to także utrata danych albo wysłanie ich do złej osoby, nie tylko włamanie.

1. Wykonaj „Pierwsze kroki” i usuń przyczynę (rozdziały 2 i 3).
2. **Ustal zakres:** jakie dane, ilu osób, od kiedy, czy ktoś je pobrał. Klient sklepu to często posiadacz broni i jego adres, więc ryzyko oceniaj ostrożnie. Ilu osób może dotyczyć cała baza:

   ```bash
   stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c 'SELECT count(DISTINCT "emailHmac") FROM "Order" WHERE "anonymizedAt" IS NULL' -c 'SELECT count(*) FROM "user"' </dev/null
   ```

3. **Zadzwoń do prawnika tego samego dnia.**
4. **Zgłoszenie do UODO w 72 godziny** od stwierdzenia naruszenia (art. 33 RODO), chyba że ryzyko dla ludzi jest mało prawdopodobne. Formularz jest na [uodo.gov.pl](https://uodo.gov.pl), w części o zgłaszaniu naruszeń. Nie czekaj na komplet informacji: brakujące dosyła się później. Zgłoszenie opisuje: co się stało, jakie dane i ilu osób, możliwe skutki, co już zrobiono i kto jest osobą do kontaktu.
5. **Zawiadom klientów** bez zbędnej zwłoki, gdy ryzyko jest wysokie (art. 34 RODO). Prostym językiem: co się stało, jakie dane, co może się zdarzyć, co zrobiłeś i co mają zrobić sami. Treść ustal z prawnikiem.
6. Jeśli wyciek był u dostawcy (hosting, poczta, operator), to on zawiadamia Ciebie, a zgłoszenie do UODO nadal jest Twoje.
7. **Wpisz zdarzenie do własnego rejestru naruszeń**, także wtedy, gdy nie zgłaszasz go do UODO.

Gdy atakujący mógł poznać hasła albo sesje, wyloguj wszystkich:

```bash
stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c 'DELETE FROM session' </dev/null
```

Hasła są w bazie tylko jako skrót argon2id, ale poproś klientów o ich zmianę.

## 2. Wyciekł klucz

Najpierw nowy klucz, potem unieważnienie starego. **Usunięcie wpisu z GitHuba nie pomaga**: klucz, który był publiczny choć przez chwilę, jest spalony.

1. Tabela „Sekrety” w `docs/DEPLOYMENT.md` mówi, co wymienić, jak i co się przy tym zepsuje.
2. Po wymianie: `stack/deploy/deploy.sh restart`, w panelu „Wysyłka i płatności” → „Testuj połączenie”.
3. Sprawdź, czy ktoś klucza użył:
   - **Przelewy24:** lista transakcji i zwrotów. Nieznany zwrot zgłoś od razu telefonicznie.
   - **Furgonetka:** zlecone przesyłki i saldo.
   - **Poczta:** wysłane wiadomości. Skrzynka ma dane klientów, więc idź też do rozdziału 1.
   - **Magazyn kopii:** kopie są zaszyfrowane, ale mogły zostać skasowane. Sprawdź `stack/deploy/restore.sh list`.
4. **Cały `app.env` albo `stack.env`:** wymień wszystko z tabeli oprócz `IDENTITY_HMAC_KEY`. Ten klucz pozwala sprawdzić, czy znany e-mail ma zamówienia, i wypisać kogoś z newslettera, ale niczego nie odszyfrowuje. Jego wymiana trwale zrywa powiązania zgód i zamówień, więc zdecyduj o niej z programistą i prawnikiem.
5. **Klucz prywatny kopii:** ma go ktoś obcy i miał dostęp do magazynu? To wyciek całej bazy, rozdział 1. W każdym razie: nowa para kluczy, nowa kopia, a stare kopie skasuj, gdy nowa przejdzie `restore.sh check`.

## 3. Przejęte konto administratora

Znaki: e-mail o logowaniu z nowego urządzenia albo o zmianie konta do przelewów, „Nieudane logowania do panelu”, obce wpisy w panelu.

1. **Wyloguj wszystkich adminów** (sesja przestaje działać od razu):

   ```bash
   stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c "DELETE FROM session WHERE \"userId\" IN (SELECT id FROM \"user\" WHERE role = 'ADMIN')" </dev/null
   ```

2. **Nowe hasło** przez „Nie pamiętam hasła” na `/logowanie`. Najpierw upewnij się, że nikt obcy nie ma dostępu do Twojej skrzynki, i zmień hasło także do niej.
3. **Nowe 2FA:** „Reset weryfikacji dwuetapowej” w `docs/DEPLOYMENT.md`, potem od razu zaloguj się i zeskanuj nowy kod. Kody zapasowe też są wtedy nowe.
4. **Kto jest adminem.** Obcych kont ma nie być:

   ```bash
   stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c "SELECT email, \"createdAt\" FROM \"user\" WHERE role = 'ADMIN'" </dev/null
   ```

5. **Co zrobił.** Ostatnie wpisy dziennika:

   ```bash
   stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c 'SELECT "createdAt", action, "entityType", "entityId", ip FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 100' </dev/null
   ```

   Sprawdź w panelu: **konto do przelewów**, adresy powiadomień, zwroty pieniędzy, ceny i promocje, regulamin. Konto do przelewów porównaj z umową z bankiem, a klientów, którzy dostali zły numer, zawiadom od razu.
6. Admin widzi dane klientów, a eksport zostawia wpis w dzienniku. Idź do rozdziału 1.

## 4. Nie działają płatności

1. „Wysyłka i płatności” → „Testuj połączenie” przy Przelewy24.
   - **„Złe klucze”:** ktoś zmienił klucz w panelu P24 albo zmienił się adres IP serwera (pole „Adres IP”, `docs/PRZELEWY24.md`).
   - **Brak odpowiedzi:** awaria po stronie P24. Zajrzyj do ich panelu i zadzwoń.
2. **Wyłącz płatność online** w „Wysyłka i płatności”, dopóki nie działa. Zostaje przelew tradycyjny.
3. **Klient zapłacił, a zamówienie jest nieopłacone:** sklep pyta P24 co 5 minut. Możesz to przyspieszyć:

   ```bash
   stack/deploy/deploy.sh compose exec -T cron node -e 'fetch(`${process.env.CRON_BASE_URL}/api/cron/reconcile-payments`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }).then((r) => r.text()).then(console.log)' </dev/null
   ```

   Pieniądze, które przyszły po anulowaniu, przywracają zamówienie. Nie oznaczaj płatności online ręcznie jako opłaconej, dopóki nie widzisz jej w panelu P24.
4. Po naprawie włącz płatność i zrób próbne zamówienie.

## 5. Sklep nie działa

1. Sprawdź z telefonu bez Wi-Fi. Potem na serwerze:

   ```bash
   stack/deploy/deploy.sh compose ps -a
   df -h / && free -m
   stack/deploy/deploy.sh compose logs --tail 50 app db caddy
   ```

| Co widać | Co zrobić |
|---|---|
| Serwer nie odpowiada na SSH | Panel dostawcy: stan, płatności, restart VPS-a. Kontenery wstają same |
| Dysk pełny (`100%`) | `docker image prune -f`, `sudo apt clean`, `sudo journalctl --vacuum-size=200M`. **Nigdy** `docker image prune -a` (kasuje poprzednią wersję, a serwer sam jej nie pobierze), `docker volume prune` ani `compose down -v` (kasują bazę i zdjęcia) |
| Kontener ma stan `exited` albo `restarting` | `stack/deploy/deploy.sh compose up -d`, a potem jego logi |
| `Refusing to start: …` w logach `app` | Popraw nazwaną zmienną w `app.env` i `restart` |
| Błąd certyfikatu, a w logach `caddy` jest `obtain` | Rekord A domeny nie prowadzi na ten serwer albo port 80 jest zamknięty |
| Wszystko `healthy`, a strona się nie otwiera | Domena wygasła albo DNS. `nslookup <domena>` |
| Bardzo wolno, tysiące żądań | Atak. Zamknij sklep („Pierwsze kroki”) i napisz do dostawcy serwera o ochronie przed DDoS |

2. Awaria potrwa? Napisz o tym tam, gdzie klienci Cię znajdą (np. na Allegro). Sklep, który stoi, nie traci zamówień ani płatności: P24 ponawia powiadomienia, a sklep po starcie sam dopytuje.

## 6. Złe wdrożenie

1. **Wróć do poprzedniej wersji.** Baza zostaje, zamówienia też:

   ```bash
   stack/deploy/deploy.sh rollback
   ```

   Wycofanie dotyczy jednej wersji wstecz. Starszą wdrożysz z GitHuba: Deploy → Run workflow, `production`, jej pełny SHA.
2. Nieudane wdrożenie samo zostawia starą wersję. Powód jest w `less deploy.log`.
3. **„the migration failed”:** stara wersja działa, ale następne wdrożenia są zablokowane. Opis naprawy: `docs/DEPLOYMENT.md`, „Gdy migracja się nie uda”. Nie odtwarzaj bazy z kopii tylko dlatego.

## 7. Utracona baza

1. **Nie kasuj niczego.** Zatrzymaj sklep, żeby nie powstawały nowe zamówienia: `stack/deploy/deploy.sh compose stop caddy cron app`.
2. Sprawdź, czy baza naprawdę zginęła: `stack/deploy/deploy.sh compose logs --tail 50 db` i `df -h /`. Pełny dysk wygląda jak awaria bazy, a po zwolnieniu miejsca baza wstaje sama.
3. Odtwórz: `docs/DEPLOYMENT.md`, „Odtworzenie z kopii” (`restore.sh data`) albo „Stracony cały serwer”. Potrzebny jest klucz prywatny kopii. Tracisz to, co było po ostatniej udanej kopii, zwykle do doby. Jej godzinę pokazuje `restore.sh list`.
4. Zrób punkty 1–5 z tamtego rozdziału, przede wszystkim powtórne usunięcia danych i porównanie zamówień z Przelewy24.
5. Skrypt wypisał „the shop stays off”? Przełączanie baz przerwało się w połowie. Lista baz:

   ```bash
   stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -Atc "SELECT datname FROM pg_database WHERE datname LIKE 'shop%'" </dev/null
   ```

   `shop` to baza, której sklep użyje, a `shop_before_restore` to ta sprzed odtworzenia. Niczego nie kasuj i zadzwoń do programisty.
6. Utrata danych klientów to też naruszenie: rozdział 1.

## Po wszystkim

W ciągu tygodnia zapisz: co się stało, dlaczego, co zadziałało i co zmienić. Jeśli brakowało polecenia albo kontaktu, dopisz polecenie tutaj, a kontakt do wydruku.
