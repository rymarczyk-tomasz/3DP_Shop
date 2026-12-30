# Serwer – instrukcja dla właściciela i opis wdrożenia

Kroki 1–6 prowadzą przez uruchomienie **stagingu**, czyli testowej kopii sklepu pod prawdziwym adresem HTTPS: płatności i przesyłki idą do sandboxów, dane są fikcyjne, a wyszukiwarki dostają zakaz indeksowania. Prawdziwy sklep opisuje rozdział „Produkcja”: te same kroki z kilkoma różnicami. Kolejność wszystkich spraw przed startem, także kont i dokumentów, jest w `docs/LAUNCH.md`, a postępowanie w razie awarii i wycieku w `docs/INCIDENT.md`.

Wszystko w bloku kodu wpisujesz w terminalu. `staging.example.com`, `203.0.113.10` i `owner@example.com` zamień na swoje. **Nie wpisuj prawdziwych haseł, kluczy ani adresu serwera do repozytorium, issue ani komentarzy: repozytorium jest publiczne.**

## Czego potrzebujesz

- [ ] TODO(owner): VPS w OVH (VPS-1, 4 GB RAM) z systemem **Debian 13** albo **Ubuntu 24.04** i jego adres IPv4.
- [ ] TODO(owner): domena i subdomena stagingu, np. `staging.example.com`.
- [ ] Klucze sandbox: Przelewy24 (`docs/PRZELEWY24.md`) i Furgonetka (`docs/FURGONETKA.md`). Bez nich staging nie wystartuje, bo atrapy działają tylko na komputerze dewelopera.
- [ ] Menedżer haseł i aplikacja TOTP w telefonie.

**Jeden serwer to jedno środowisko.** Staging i produkcja zajmują te same porty 80 i 443, więc nie działają razem na jednym VPS-ie. TODO(owner): zdecyduj, czy produkcja dostanie drugi VPS (zalecane), czy zastąpi staging. Bez stagingu też się da, ale wtedy każda nowa wersja pierwszy raz działa od razu u klientów.

## Krok 1. Serwer

Zaloguj się danymi z e-maila od OVH, np. `ssh debian@203.0.113.10` (na Ubuntu użytkownik to `ubuntu`).

1. **Aktualizacje**, także automatyczne:

   ```bash
   sudo apt update && sudo apt full-upgrade -y
   sudo apt install -y unattended-upgrades ufw curl openssl
   sudo dpkg-reconfigure -plow unattended-upgrades   # wybierz „Tak”
   ```

2. **Logowanie tylko kluczem.** Na swoim komputerze utwórz klucz, jeśli go nie masz (`ssh-keygen -t ed25519`), i wgraj go: `ssh-copy-id debian@203.0.113.10` (Windows: dopisz zawartość `id_ed25519.pub` do `~/.ssh/authorized_keys` na serwerze). **W drugim oknie sprawdź, że logujesz się bez hasła**, i dopiero wtedy:

   ```bash
   printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' | sudo tee /etc/ssh/sshd_config.d/00-shop.conf
   sudo sshd -t && sudo systemctl reload ssh
   ```

3. **Firewall:**

   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
   sudo ufw enable
   ```

   Docker otwiera porty kontenerów z pominięciem `ufw`. Dlatego plik Compose wystawia na zewnątrz tylko 80 i 443, a baza i aplikacja nie mają żadnego portu.

4. **Docker** z oficjalnego repozytorium: wykonaj „Install using the apt repository” z [docs.docker.com/engine/install/debian](https://docs.docker.com/engine/install/debian/) (albo [ubuntu](https://docs.docker.com/engine/install/ubuntu/)). Potem sprawdź `docker compose version`: potrzebna jest wersja 2.30 lub nowsza.

5. **Pamięć wymiany**, zapas na chwilowe skoki:

   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

## Krok 2. DNS

U operatora domeny dodaj rekord **A**: `staging` → adres IPv4 serwera. **Nie dodawaj rekordu AAAA (IPv6).** Docker ukrywa adresy klientów IPv6 za swoim, więc wszyscy mieliby wspólny limit logowań i zamówień. Sprawdź: `nslookup staging.example.com` pokazuje adres serwera.

## Krok 3. Pliki i sekrety

Użytkownik `deploy` uruchamia sklep. Należy do grupy `docker`, więc w praktyce ma na serwerze pełne prawa: nie ma hasła, a jedyny klucz SSH, jaki dostanie w kroku 4, umie tylko wdrożyć wersję sklepu.

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy
sudo install -d -o deploy -g deploy -m 755 /opt/3dp-shop
sudo -iu deploy
```

Dalej już jako `deploy`:

```bash
cd /opt/3dp-shop
curl -fsSL https://github.com/rymarczyk-tomasz/3DP_Shop/archive/refs/heads/main.tar.gz | tar xz
mkdir stack && cp -R 3DP_Shop-main/docker-compose.prod.yml 3DP_Shop-main/deploy stack/ && rm -rf 3DP_Shop-main
stack/deploy/setup.sh staging staging.example.com owner@example.com ghcr.io/rymarczyk-tomasz/3dp_shop
nano app.env
```

`setup.sh` losuje sekrety i zapisuje trzy pliki, których nie ma w repozytorium i które czyta tylko `deploy`:

- `stack.env` – środowisko, domena, hasła bazy,
- `app.env` – ustawienia sklepu. Uzupełnij klucze `P24_*` i `FURGONETKA_*` z sandboxów. Wartość to wszystko po znaku `=`: bez cudzysłowów i bez komentarza w tej samej linii,
- `backup.env` – kopie zapasowe. Na stagingu zostaje niewypełniony, bo kopii tam nie ma.

**Zapisz `stack.env` i `app.env` w menedżerze haseł.** `IDENTITY_HMAC_KEY` nigdy nie może się zmienić (`docs/ARCHITECTURE.md`, sekcja 6).

E-maile na stagingu zostają na serwerze, w skrzynce Mailpit, więc nic nie trafi do prawdziwych osób. Zobaczysz je przez tunel ze swojego komputera: `ssh -L 8025:127.0.0.1:8025 debian@203.0.113.10`, a potem `http://localhost:8025`.

## Krok 4. Klucz dla GitHub Actions

Na serwerze, jako `deploy`:

```bash
install -d -m 700 ~/.ssh
ssh-keygen -t ed25519 -N "" -C "github-actions" -f ~/gh-actions
echo "command=\"/opt/3dp-shop/stack/deploy/deploy.sh ssh\",restrict $(cat ~/gh-actions.pub)" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
cat ~/gh-actions          # sekret DEPLOY_SSH_KEY, całość z liniami BEGIN i END
sed "s/^/203.0.113.10 /" /etc/ssh/ssh_host_ed25519_key.pub   # sekret DEPLOY_KNOWN_HOSTS
```

W GitHubie: **Settings → Environments → New environment**, nazwa `staging`:

1. W „Deployment branches and tags” wybierz „Selected branches and tags” i dodaj `main`.
2. W „Environment secrets” dodaj cztery sekrety:

| Sekret | Wartość |
|---|---|
| `DEPLOY_HOST` | adres IPv4 serwera |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_SSH_KEY` | wynik `cat ~/gh-actions` |
| `DEPLOY_KNOWN_HOSTS` | wynik ostatniego polecenia: klucz serwera, dzięki któremu GitHub nie połączy się z kimś innym |

Potem skasuj klucz z serwera: `rm ~/gh-actions ~/gh-actions.pub`.

## Krok 5. Pierwsze wdrożenie

1. W GitHubie: **Actions → Deploy → Run workflow** (branch `main`, środowisko `staging`, pole „commit” puste). Obrazy buduje wcześniej CI po każdym merge'u do `main`, więc CI ostatniego commita musi być zielone.
2. Po ok. 3 minutach otwórz `https://staging.example.com`. Certyfikat HTTPS Caddy pobiera sam. Jeśli go nie ma, sprawdź DNS i `stack/deploy/deploy.sh compose logs caddy`.
3. Utwórz konto admina i dane przykładowe (na serwerze, jako `deploy`):

   ```bash
   cd /opt/3dp-shop && stack/deploy/seed.sh
   ```

   Skrypt pyta o e-mail i hasło (min. 12 znaków). Hasło nie trafia do pliku, historii poleceń ani logów, a w bazie zostaje tylko jego hash.
4. **Od razu** zaloguj się na `/logowanie` i włącz 2FA w `/admin/zabezpieczenia`. Kody zapasowe zapisz w menedżerze haseł.
5. **Połącz Furgonetkę:** w sandboxie dodaj adres powrotu `https://staging.example.com/api/integrations/furgonetka/callback`, a w panelu sklepu kliknij Wysyłka i płatności → „Połącz z Furgonetką”. **Do tego czasu `/kasa` pokazuje stronę błędu**, bo sklep pyta Furgonetkę o dostawy.
6. **Przelewy24:** w panelu sandbox wpisz IP serwera w polu „Adres IP” (`docs/PRZELEWY24.md`, krok 3), a w panelu sklepu kliknij „Testuj połączenie”.
7. **Webhook Furgonetki:** adres `https://staging.example.com/api/webhooks/shipping/furgonetka`, format JSON, token taki sam jak `FURGONETKA_WEBHOOK_TOKEN` w `app.env`.
8. **Mapa punktów:** na firmowym koncie Furgonetki załóż klucz mapy z domeną stagingu (`docs/FURGONETKA.md`, krok 2, punkt 6), wpisz go do `NEXT_PUBLIC_FURGONETKA_MAP_KEY` w `app.env` i uruchom `stack/deploy/deploy.sh restart`. W kasie ma się pojawić „Wybierz na mapie”.

Jeśli chcesz, żeby każdy merge do `main` sam trafiał na staging: **Settings → Secrets and variables → Actions → Variables → New repository variable**, nazwa `STAGING_AUTO_DEPLOY`, wartość `true`. Bez niej wdrażasz tylko ręcznie.

W **GitHub → Packages** sprawdź, że wszystkie obrazy (`3dp_shop`, `3dp_shop-tools` i `3dp_shop-backup`) są **prywatne**, i tak je zostaw. Nie ma w nich haseł, ale każdy build ma własne wewnętrzne klucze Next.js. Serwer pobiera obrazy jednorazowym tokenem z GitHub Actions, więc nie potrzebuje żadnego klucza na stałe.

## Krok 6. Co sprawdzić na stagingu

- [ ] **iPhone, [issue #5](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5):** w Safari w ciemnym motywie otwórz `/koszyk`, `/kasa` i `/logowanie`. Etykiety pól („Kod rabatowy”, „E-mail”, „Zapamiętaj mnie”) mają być jasne i czytelne. Wynik wpisz w issue. TODO(owner): osoba z iPhone'em.
- [ ] Zamówienie z przelewem, z płatnością w sandboxie P24 (karta albo BLIK) i zwrot z panelu.
- [ ] Paczkomat wybrany z listy i z mapy, przesyłka i etykieta w sandboxie.
- [ ] Zdjęcie dodane w panelu jest na karcie produktu, także po `deploy.sh restart`.
- [ ] Limity: 6 błędnych logowań z telefonu przez sieć komórkową blokuje telefon na 15 minut, a komputer na domowym łączu dalej się loguje (na inne konto).
- [ ] `docker stats --no-stream` pokazuje mniej niż 1 GB dla `app`.
- [ ] `curl -sI https://staging.example.com | grep -i robots` pokazuje `noindex, nofollow`.

## Produkcja

Kroki 1–5 powtórz na serwerze produkcyjnym, z tymi różnicami:

| Krok | Na produkcji |
|---|---|
| 2. DNS | Rekord A domeny głównej (`example.com`, nazwa `@`) i drugi rekord A dla `www`. Nadal bez AAAA |
| 3. Pliki | `stack/deploy/setup.sh production example.com owner@example.com ghcr.io/rymarczyk-tomasz/3dp_shop`, a w `stack.env` wpisz `REDIRECT_DOMAIN=www.example.com`: ten adres przekieruje na główny. **Nie kopiuj `stack.env` ani `app.env` ze stagingu**, produkcja ma własne sekrety |
| 3. `app.env` | Klucze **produkcyjne** P24, Furgonetki i Fakturowni oraz SMTP (host, użytkownik, hasło, `MAIL_FROM` z domeną sklepu). `*_SANDBOX=false` jest już wpisane. Sklep nie wystartuje, dopóki czegoś brakuje, i powie czego |
| 3. `backup.env` | Rozdział „Kopie zapasowe”, przed pierwszym wdrożeniem |
| 4. GitHub | Środowisko o nazwie **`production`** (niżej), z kluczem SSH utworzonym na tym serwerze |
| 5. Wdrożenie | „Run workflow”, środowisko `production`, w polu „commit” **pełny SHA** wersji. Dane przykładowe: `seed.sh` tworzy tylko konto admina i szkice poradnika |

**Środowisko `production` w GitHubie.** Settings → Environments → New environment, nazwa `production`:

1. „Required reviewers”: dodaj siebie. Każde wdrożenie czeka wtedy na Twoje „Approve and deploy”.
2. „Deployment branches and tags”: tylko `main`.
3. Cztery sekrety `DEPLOY_*` z kroku 4, z wartościami serwera produkcyjnego.

Bez tych sekretów workflow kończy się błędem i nic nie wdraża (na stagingu kończy się na zielono). Produkcja nigdy nie wdraża się sama: `STAGING_AUTO_DEPLOY` dotyczy tylko stagingu.

**Która wersja.** Pełny SHA skopiujesz z listy commitów na GitHubie (ikona przy commicie). Weź tę, która działa na stagingu. Przy takim commicie jest zielony status `staging`, a workflow ostrzega, gdy go nie ma. To tylko ostrzeżenie, bo sklep może nie mieć stagingu.

### Zamknięty sklep

Produkcja startuje **zamknięta**: `setup.sh` losuje `SHOP_CLOSED_KEY` w `app.env`. Klienci i Google widzą wtedy pod każdym adresem stronę „Sklep jest teraz zamknięty” (kod 503 i `noindex`). Działają za to panel z logowaniem, linki do zamówień z e-maili, webhooki, zadania w tle i adresy monitora.

- **Podgląd** całego sklepu daje link `https://example.com/?podglad=<wartość SHOP_CLOSED_KEY>`, ważny 30 dni w tej przeglądarce. Dasz go Przelewy24 do weryfikacji i osobie z iPhone'em. Można w nim normalnie kupować. Kto zaloguje się do panelu, widzi sklep bez linku.
- **Tryb serwisowy w panelu** („Ustawienia sklepu”) robi to samo bez serwera, np. na czas prac po starcie. Nie otworzy sklepu zamkniętego przez `SHOP_CLOSED_KEY`. W incydencie użyj `SHOP_CLOSED_KEY`, bo działa też bez panelu.
- **Otwarcie:** wyczyść wartość (`SHOP_CLOSED_KEY=`) i uruchom `stack/deploy/deploy.sh restart`.
- **Zamknięcie** (np. w czasie incydentu):

  ```bash
  sed -i '/^SHOP_CLOSED_KEY=/d' app.env && printf '\nSHOP_CLOSED_KEY=%s\n' "$(openssl rand -hex 32)" >> app.env && stack/deploy/deploy.sh restart
  curl -s -o /dev/null -w '%{http_code}\n' https://example.com      # adres sklepu; ma być 503
  ```

  Nowa wartość unieważnia też stare linki podglądu.

To zasłona przed klientami, a nie zabezpieczenie: publiczne trasy API odpowiadają dalej.

## Kopie zapasowe

Kontener `backup` działa na produkcji (`COMPOSE_PROFILES=backup` w `stack.env`). Codziennie o 1:15 UTC wysyła poza serwer folder z datą w nazwie, a w nim trzy zaszyfrowane pliki: bazę, zdjęcia oraz `stack.env`, `app.env` i `backup.env`. Po nieudanej próbie ponawia co godzinę. Kopie starsze niż 30 dni kasuje, ale dopiero po udanej nowej i nigdy siedmiu najnowszych. Zdjęcia są w kopii tylko przy `STORAGE_DRIVER=local`, czyli domyślnie. Jeśli przeniesiesz je do S3, włącz wersjonowanie w tamtym buckecie.

**Szyfrowanie** robi [age](https://age-encryption.org) kluczem publicznym. Klucza prywatnego nie ma na serwerze, więc włamywacz nie przeczyta starszych kopii. **Bez klucza prywatnego nikt ich nie otworzy, także Ty.**

### Włączenie

1. **Klucz, na swoim komputerze** (nie na serwerze). Windows: `winget install FiloSottile.age`, macOS: `brew install age`. Potem `age-keygen` wypisze dwie linie. `AGE-SECRET-KEY-…` zapisz w menedżerze haseł **i wydrukuj**, a wydruk schowaj poza domem lub biurem. `age1…` to klucz publiczny, nie jest tajny.
2. **Magazyn.** TODO(owner): załóż bucket S3 **u innej firmy niż serwer** albo przynajmniej w innym regionie i na innym koncie (np. Cloudflare R2, Backblaze B2, OVH Object Storage), w Unii Europejskiej. Bucket prywatny, klucz API ograniczony do tego jednego bucketu. Podpisz umowę powierzenia danych.
3. **Ochrona przed skasowaniem.** Serwer musi umieć kasować stare kopie, więc umie to też włamywacz. Włącz w buckecie wersjonowanie albo „object lock” na 30 dni i regułę, która usuwa stare wersje po kolejnych 7 dniach.
4. **`backup.env` na serwerze:**

   ```bash
   BACKUP_PUBLIC_KEYS=age1...
   BACKUP_TARGET=offsite:nazwa-bucketu/sklep
   RCLONE_CONFIG_OFFSITE_ENDPOINT=https://...
   RCLONE_CONFIG_OFFSITE_REGION=...
   RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=...
   RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=...
   ```

   Kopie wysyła [rclone](https://rclone.org), więc zamiast S3 może to być inny magazyn, np. SFTP (`RCLONE_CONFIG_OFFSITE_TYPE=sftp` i ustawienia `HOST`, `USER`, `KEY_PEM`).
5. `stack/deploy/deploy.sh restart`, a potem pierwsza kopia od razu:

   ```bash
   stack/deploy/deploy.sh compose exec backup backup.sh now   # ma się skończyć napisem „done”
   stack/deploy/restore.sh list                               # nazwa nowej kopii
   ```

**Gdy kopia się nie uda** albo przez 30 godzin żadna nie dotrze, na pulpicie i w e-mailu pojawia się „Kopia zapasowa się nie udała”, a `/api/health/background` odpowiada 503, więc zauważy to też zewnętrzny monitor. Przyczynę pokazuje `stack/deploy/deploy.sh compose logs --tail 50 backup`.

### Próba, raz w miesiącu

```bash
stack/deploy/restore.sh list
stack/deploy/restore.sh check 2026-12-30T011500Z   # nazwa z listy
```

Skrypt prosi o klucz prywatny (wpisany nie pokazuje się na ekranie i nie zostaje na serwerze), pobiera kopię, odszyfrowuje ją i czyta do końca. Niczego nie zmienia. Ma się skończyć napisem „opens and is complete”.

### Odtworzenie z kopii

Baza jest uszkodzona albo skasowana, ale serwer działa:

```bash
stack/deploy/restore.sh list
stack/deploy/restore.sh data 2026-12-30T011500Z
```

Skrypt pyta o klucz, wyłącza sklep (żeby nie przyjął zamówienia, które by zginęło), sprawdza całą kopię, wczytuje ją do nowej bazy i przełącza. Trwa to kilka minut, a gdy coś się nie uda, sklep wraca do stanu sprzed odtworzenia. Po udanym odtworzeniu stara baza jest odłożona, brakujące zdjęcia są z powrotem, wszyscy są wylogowani, a **zadania w tle stoją**, żeby sklep nie pisał do osób, które usunęły dane. Zrób więc od razu:

1. Porównaj liczby zamówień, produktów i kont, które skrypt wypisał, i obejrzyj sklep.
2. **Powtórz usunięcia danych.** `stack/deploy/restore.sh deleted` wypisuje konta, zamówienia i zapisy na newsletter, które wróciły z kopii, choć klient zdążył je usunąć. Usuń je jeszcze raz w panelu („Klienci”), a z newslettera ich linkiem wypisania z eksportu. Lista ma też klientów, którym wrócił usunięty adres, paczkomat albo firma w koncie: napisz do nich, żeby usunęli je ponownie.
3. **Uzupełnij lukę** od chwili kopii do awarii (zwykle do doby; godzinę kopii masz w jej nazwie): porównaj zamówienia z panelami Przelewy24, Furgonetki i Fakturowni oraz ze skrzynką powiadomień.
4. Zrób nową kopię (`backup.sh now`, wyżej).
5. Gdy wszystko się zgadza, `stack/deploy/restore.sh clean` włącza zadania w tle i kasuje odłożoną bazę. Nie odkładaj tego: bez zadań sklep nie śledzi paczek ani nie ponawia e-maili, a w odłożonej bazie są dane klientów. Jeśli wybrałeś złą kopię, `stack/deploy/restore.sh undo` wraca do odłożonej i wypisuje zamówienia, które przyszły w międzyczasie: zapisz je, zanim użyjesz `clean`.

**Stracony cały serwer.** Na nowym serwerze wykonaj kroki 1–3, ale zamiast `setup.sh` użyj plików z kopii. Na swoim komputerze pobierz z bucketu `secrets.tar.age` najnowszej kopii i otwórz go (`klucz.txt` ma jedną linię, `AGE-SECRET-KEY-…`):

```bash
age --decrypt -i klucz.txt secrets.tar.age | tar -x     # stack.env, app.env, backup.env
```

Przenieś pliki na serwer do `/opt/3dp-shop` (`scp`, właściciel `deploy`, prawa 600), skasuj je i `klucz.txt` ze swojego komputera, zrób krok 4, wdróż tę samą wersję (`IMAGE_TAG` nie ma w kopii; weź ostatni commit z historii wdrożeń w GitHubie) i od razu wykonaj `restore.sh data`. Listy usunięć (`restore.sh deleted`) wtedy nie ma, bo zginęła ze starą bazą: przejrzyj w skrzynce prośby o usunięcie danych od godziny kopii. Na końcu przestaw rekord A domeny i pole „Adres IP” w Przelewy24.

**Dane osobowe w kopiach.** Klient, który usunął konto, jest jeszcze w starszych kopiach, zwykle najdłużej 30 dni (plus czas wersji w buckecie). Siedem najnowszych kopii zostaje zawsze, więc gdy nowe się nie udają, stare leżą dłużej. To dopuszczalne, jeśli polityka prywatności o tym mówi, a po odtworzeniu usunięcia są powtarzane. TODO(owner): prawnik potwierdza ten okres.

## Sekrety

Każdy sekret jest w trzech miejscach: na serwerze, w nocnej kopii i w Twoim menedżerze haseł. Klucz prywatny kopii tylko w menedżerze i na wydruku.

| Sekret | Gdy go stracisz | Wymiana |
|---|---|---|
| `IDENTITY_HMAC_KEY` | Przepada powiązanie zamówień, zgód i kodów z usuniętymi klientami i działanie linków wypisania z newslettera | **Nigdy.** Musi być inny niż `ENCRYPTION_KEY`; sklep tego pilnuje przy starcie |
| `ENCRYPTION_KEY` | Skutki jak przy wymianie | Nowa wartość i `restart`. Potem: „Połącz ponownie” Furgonetkę, wygeneruj nowe kody zapasowe 2FA i wykonaj polecenie „Nowe linki do zamówień” niżej. Każde urządzenie liczy się jako nowe, a liczniki limitów startują od zera |
| `BETTER_AUTH_SECRET` | Jak przy wymianie | Wszyscy są wylogowani, a 2FA admina trzeba włączyć od nowa („Reset weryfikacji dwuetapowej”) |
| `CRON_SECRET` | Nic trwałego | Nowa wartość w `stack.env` i `restart` |
| `DB_APP_PASSWORD`, `DB_MIGRATOR_PASSWORD`, `DB_BACKUP_PASSWORD`, `DB_SUPERUSER_PASSWORD` | Nowe hasło ustawisz w bazie | Polecenia niżej |
| Klucze P24, Furgonetki, Fakturowni, SMTP, Google | Wygenerujesz nowe | Nowy klucz w panelu operatora, wpis w `app.env`, `restart`, „Testuj połączenie”, na końcu unieważnij stary |
| `SHOP_CLOSED_KEY` | Nic | Dowolna nowa wartość |
| Klucz magazynu kopii | Wygenerujesz nowy | Nowy w panelu magazynu, wpis w `backup.env`, `restart`, `backup.sh now` |
| Klucz prywatny kopii | **Nie otworzysz żadnej dotychczasowej kopii** | Nowa para kluczy, publiczny do `backup.env`, `restart`, `backup.sh now`. Stary klucz trzymaj, dopóki są kopie zrobione dla niego |
| `DEPLOY_SSH_KEY` | Nic trwałego | Krok 4 od nowa; starą linię skasuj z `~/.ssh/authorized_keys` |

**Nowe linki do zamówień** po wymianie `ENCRYPTION_KEY`. Stare linki przestają działać, a klient dostaje nowy na stronie `/znajdz-zamowienie`:

```bash
stack/deploy/deploy.sh compose exec -T db psql -h 127.0.0.1 -U postgres -d shop -c 'UPDATE "Order" SET "accessTokenExpiresAt" = now() WHERE "accessTokenEncrypted" IS NOT NULL' </dev/null
```

**Hasło bazy**, np. `shop_app` (nazwa zmiennej i użytkownika do pary: `DB_MIGRATOR_PASSWORD` i `shop_migrator`, `DB_BACKUP_PASSWORD` i `shop_backup`, `DB_SUPERUSER_PASSWORD` i `postgres`). Sklep nie działa przez kilkadziesiąt sekund między drugim a trzecim poleceniem:

```bash
sed -i "s/^DB_APP_PASSWORD=.*/DB_APP_PASSWORD=$(openssl rand -hex 32)/" stack.env
printf "ALTER ROLE shop_app PASSWORD '%s';\n" "$(sed -n 's/^DB_APP_PASSWORD=//p' stack.env)" | stack/deploy/deploy.sh compose exec -T db psql -q -h 127.0.0.1 -U postgres -d shop
stack/deploy/deploy.sh restart
```

## Codzienna obsługa

Na serwerze, jako `deploy`, w `/opt/3dp-shop`:

| Co | Polecenie |
|---|---|
| Stan i zużycie pamięci | `stack/deploy/deploy.sh compose ps`, `docker stats --no-stream` |
| Logi | `stack/deploy/deploy.sh compose logs --tail 100 app` (także `cron`, `caddy`, `db`, `backup`) |
| Zmiana w `app.env`, `stack.env` lub `backup.env` | `stack/deploy/deploy.sh restart` |
| Powrót do poprzedniej wersji | `stack/deploy/deploy.sh rollback` |
| Przebieg ostatniego wdrożenia z GitHuba | `less deploy.log` |

### Monitoring

Sklep sam pisze do właściciela o awariach, ale nie wtedy, gdy stoi cały serwer, zadania w tle albo poczta. Dlatego w zewnętrznym monitorze, który sprawdza sklep spoza serwera (np. UptimeRobot albo Better Stack; TODO(owner): konto), ustaw dwa adresy, metoda GET, co 5 minut, z alarmem przy odpowiedzi innej niż 200 po dwóch próbach z rzędu, e-mailem **i** na telefon:

| Adres | Co oznacza alarm |
|---|---|
| `/api/health` | sklep albo baza nie działa |
| `/api/health/background` | stoi kontener `cron`, sklep nie może wysyłać e-maili albo brakuje kopii zapasowej; co z tego, mówi pulpit panelu |

Alarm ustaw na inny adres niż poczta sklepu, bo może dotyczyć właśnie jej. Próba: `stack/deploy/deploy.sh compose stop cron`, po ok. 2 godzinach alarm, potem `compose start cron`. Szybciej: podaj monitorowi na chwilę nieistniejący adres sklepu. Oba adresy działają także w zamkniętym sklepie. W monitorze włącz też ostrzeżenie o wygasającym certyfikacie.

Po pierwszym wdrożeniu drugi adres odpowiada 503, dopóki kontener `cron` nie wykona pierwszego zadania (do 5 minut).

`deploy.sh` najpierw próbnie uruchamia nową wersję albo nowe ustawienia obok działającego sklepu. Jeśli czegoś brakuje, stara wersja działa dalej, a komunikat `Refusing to start: …` mówi, co poprawić.

**Nie zmieniaj haseł bazy tylko w `stack.env`.** Baza zna te, z którymi powstała; zmiana wymaga też `ALTER ROLE` (rozdział „Sekrety”). Nie używaj `docker compose down -v` ani `docker volume prune`: kasują bazę i zdjęcia.

### Reset weryfikacji dwuetapowej

Gdy administrator zgubi telefon (`docs/INSTRUKCJA.md`, rozdział 1). Najpierw potwierdź przez telefon albo osobiście, że prosi o to naprawdę on. W `psql` bazy sklepu (`stack/deploy/deploy.sh compose exec db psql -h 127.0.0.1 -U postgres -d shop`), z jego adresem w miejscu `<e-mail>`:

```sql
BEGIN;
DELETE FROM "twoFactor" WHERE "userId" = (SELECT "id" FROM "user" WHERE "email" = '<e-mail>' AND "role" = 'ADMIN');
DELETE FROM "session" WHERE "userId" = (SELECT "id" FROM "user" WHERE "email" = '<e-mail>' AND "role" = 'ADMIN');
UPDATE "user" SET "twoFactorEnabled" = false WHERE "email" = '<e-mail>' AND "role" = 'ADMIN';
COMMIT;
```

Ostatnie polecenie ma zmienić jeden wiersz. Do czasu ponownego włączenia konto chroni tylko hasło, więc administrator loguje się od razu i skanuje nowy kod QR. Panel otworzy się dopiero wtedy.

**Gdy migracja się nie uda**, stara wersja działa dalej, ale kolejne wdrożenia są zablokowane, dopóki ktoś nie sprawdzi bazy. Programista czyta `deploy.log`, cofa ręcznie to, co migracja zdążyła zrobić, i odblokowuje wdrożenia (`<commit>` to wersja, której migracja zawiodła):

```bash
IMAGE_TAG=sha-<commit> stack/deploy/deploy.sh compose run --rm migrate node_modules/.bin/prisma migrate resolve --rolled-back <nazwa migracji>
```

Staging nie ma kopii zapasowych, więc nie wpisuj tam prawdziwych danych klientów.

## Jak to działa (dla programisty)

**Obrazy.** Jeden `Dockerfile` daje trzy obrazy z tagiem `sha-<commit>`: `app` (Next.js standalone, także kontener `cron`), `app-tools` (Prisma CLI, migracje, seed i pliki serwera) i `app-backup` (`pg_dump` z obrazu bazy, rclone, age). Trzeci pobiera tylko serwer z profilem `backup`. Nie mają sekretów ani adresu sklepu, więc staging i produkcja używają tych samych. `NEXT_PUBLIC_*` celowo nie jest ustawione przy buildzie: Next.js wpisałby wartość w kod. Serwer czyta je przy starcie, a build kończy się błędem, jeśli prerenderowany plik ma domyślny adres. Nowa strona z adresem sklepu musi być dynamiczna albo ISR.

**CI.** Po merge'u do `main` i zielonych testach job `image` buduje obrazy, uruchamia `deploy/smoke-test.sh` (cały staging na maszynie GitHuba, z wylosowanymi sekretami) i wypycha je do GHCR. Na PR-ze robi to `docker-check.yml`, ale tylko gdy zmieniło się coś, z czego obrazy powstają. `deploy.yml` bez sekretów środowiska kończy się na zielono i nic nie robi. Po udanym wdrożeniu na staging osobny job zapisuje przy commicie status `staging`; tylko on ma prawo zapisu do repozytorium, a job z kluczem serwera go nie ma.

**Kolejność w `deploy.sh`:** obrazy → migracja (użytkownik `shop_migrator`) → próbny start nowej wersji → przełączenie. Błąd na którymkolwiek kroku zostawia starą wersję albo do niej wraca. Migracje muszą więc działać także z poprzednią wersją aplikacji (najpierw dodaj, usuń dopiero w następnym wydaniu). Pliki Compose i Caddy przychodzą w obrazie `app-tools`, więc zawsze pasują do wersji. Przy przełączeniu Caddy trzyma żądania do 20 s, zamiast zwracać błąd.

**Kopie.** `deploy/backup/backup.sh` szyfruje strumień `pg_dump` i `tar`, zanim cokolwiek trafi na dysk, a plik bazy wysyła jako ostatni, więc folder z tym plikiem jest kompletny. `deploy.sh` przy każdym wdrożeniu i `restart` szyfruje pliki ustawień i zostawia je kontenerowi. Baza ma użytkownika `shop_backup`, który tylko czyta. Wynik idzie na `POST /api/cron/backup`, a ciszę dłuższą niż 30 godzin wykrywa zadanie `send-alerts` (`src/lib/alerts/backup.ts`). `deploy/smoke-test.sh` przechodzi całą drogę: kopia, skasowanie danych, odtworzenie, te same liczby wierszy, zdjęcie i ten sam HMAC e-maila z klucza wyjętego z kopii. Baza założona przed Etapem 15b nie ma `shop_backup`: tworzy go `CREATE ROLE` z `deploy/db/init/10-roles.sql` i `GRANT CONNECT` z `20-database.sql`.

**Limit treści żądania.** Caddy przepuszcza 30 MB tylko do `/api/inquiries` i `/api/admin/media`, a wszędzie indziej 2 MB. Nowa trasa z plikami wymaga wpisu w `Caddyfile`.

**Ustawienia.** `APP_ENV` jest wymagane na serwerze (`src/lib/deployment-check.ts`): produkcja nie wystartuje z sandboxem, atrapą, KSeF DEMO ani skrzynką Mailpit, a staging z prawdziwymi płatnościami, przesyłkami ani KSeF. Oba odrzucają przełączniki testów `E2E_*`, więc `/dev` nie istnieje. Adres sklepu jest tylko w `SITE_DOMAIN`.

**Adres IP klienta.** Caddy zastępuje `X-Forwarded-For` adresem połączenia, a `clientIpFrom()` czyta wyłącznie ten nagłówek. Porty są tylko na IPv4. Jeśli przed Caddy stanie CDN albo drugie proxy, trzeba zmienić `trusted_proxies` w `Caddyfile`, `src/lib/request-ip.ts` i testy; inaczej wszyscy klienci będą mieli jeden limit.

**Cache.** Strony ISR i dane są w `tmpfs`, więc nowa wersja zaczyna z pustym cache. Zmniejszone zdjęcia są na wolumenie `image-cache` (do 512 MB).

**Pamięć** (pomiar 29.12.2026 na obrazach stagingu, 2000 stron i 120 niezapisanych w cache wariantów AVIF ze zdjęć 2400 px, 20 żądań naraz):

| Usługa | W spoczynku | Szczyt | Limit |
|---|---|---|---|
| `app` | 200 MB | 1,1 GB (sama generacja zdjęć; po niej wraca do ok. 300–700 MB) | 1,5 GB |
| `db` | 50 MB | 80 MB | 768 MB |
| `caddy` | 15 MB | 36 MB | 256 MB |
| `cron`, `mailpit` | 25 MB, 8 MB | – | po 128 MB |
| `backup` (tylko produkcja) | kilka MB | nie mierzony | 384 MB |

Suma limitów to ok. 3 GB. Warianty 2048 i 3840 px są wyłączone, bo z nimi szczyt dochodził do 1,5 GB. Pomiar był na innym procesorze, więc na VPS-ie powtórz go z kroku 6.

**`crypto.argon2` zamiast `@node-rs/argon2`: zostaje biblioteka** (decyzja z 29.12.2026). Wbudowana funkcja jest w Node od 24.7 i nie ma już oznaczenia eksperymentalnej, ale zwraca sam skrót, więc format PHC, sól i porównanie trzeba by napisać samemu, a na Node 22, na którym jeszcze działa komputer dewelopera, jej nie ma. Zysk to jedna zależność mniej. Wróć do tego, gdy Node 22 zniknie z `engines`.

**Node 24.** CI i obrazy używają wersji z `.nvmrc` i `Dockerfile` (24). `engines` dopuszcza jeszcze 22.16+, żeby lokalna praca się nie zatrzymała. TODO(owner): zainstaluj na swoim komputerze Node 24 LTS przed kwietniem 2027 (koniec wsparcia Node 22), a potem usuń `node_modules` i uruchom `npm ci`.
