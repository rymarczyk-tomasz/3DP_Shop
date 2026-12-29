# Serwer – instrukcja dla właściciela i opis wdrożenia

Ten plik prowadzi krok po kroku przez uruchomienie **stagingu**, czyli testowej kopii sklepu pod prawdziwym adresem HTTPS: płatności i przesyłki idą do sandboxów, dane są fikcyjne, a wyszukiwarki dostają zakaz indeksowania. Produkcję opisze Etap 15b na tych samych plikach.

Wszystko w bloku kodu wpisujesz w terminalu. `staging.example.com`, `203.0.113.10` i `owner@example.com` zamień na swoje. **Nie wpisuj prawdziwych haseł, kluczy ani adresu serwera do repozytorium, issue ani komentarzy: repozytorium jest publiczne.**

## Czego potrzebujesz

- [ ] TODO(owner): VPS w OVH (VPS-1, 4 GB RAM) z systemem **Debian 13** albo **Ubuntu 24.04** i jego adres IPv4.
- [ ] TODO(owner): domena i subdomena stagingu, np. `staging.example.com`.
- [ ] Klucze sandbox: Przelewy24 (`docs/PRZELEWY24.md`) i Furgonetka (`docs/FURGONETKA.md`). Bez nich staging nie wystartuje, bo atrapy działają tylko na komputerze dewelopera.
- [ ] Menedżer haseł i aplikacja TOTP w telefonie.

**Jeden serwer to jedno środowisko.** Staging i produkcja zajmują te same porty 80 i 443, więc nie działają razem na jednym VPS-ie. TODO(owner): przed Etapem 15b zdecyduj, czy produkcja dostanie drugi VPS (zalecane), czy zastąpi staging.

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

`setup.sh` losuje sekrety i zapisuje dwa pliki, których nie ma w repozytorium i które czyta tylko `deploy`:

- `stack.env` – środowisko, domena, hasła bazy,
- `app.env` – ustawienia sklepu. Uzupełnij klucze `P24_*` i `FURGONETKA_*` z sandboxów. Wartość to wszystko po znaku `=`: bez cudzysłowów i bez komentarza w tej samej linii.

**Zapisz oba pliki w menedżerze haseł.** `IDENTITY_HMAC_KEY` nigdy nie może się zmienić (`docs/ARCHITECTURE.md`, sekcja 6).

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

W **GitHub → Packages** sprawdź, że oba obrazy (`3dp_shop` i `3dp_shop-tools`) są **prywatne**, i tak je zostaw. Nie ma w nich haseł, ale każdy build ma własne wewnętrzne klucze Next.js. Serwer pobiera obrazy jednorazowym tokenem z GitHub Actions, więc nie potrzebuje żadnego klucza na stałe.

## Krok 6. Co sprawdzić na stagingu

- [ ] **iPhone, [issue #5](https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5):** w Safari w ciemnym motywie otwórz `/koszyk`, `/kasa` i `/logowanie`. Etykiety pól („Kod rabatowy”, „E-mail”, „Zapamiętaj mnie”) mają być jasne i czytelne. Wynik wpisz w issue. TODO(owner): osoba z iPhone'em.
- [ ] Zamówienie z przelewem, z płatnością w sandboxie P24 (karta albo BLIK) i zwrot z panelu.
- [ ] Paczkomat wybrany z listy i z mapy, przesyłka i etykieta w sandboxie.
- [ ] Zdjęcie dodane w panelu jest na karcie produktu, także po `deploy.sh restart`.
- [ ] Limity: 6 błędnych logowań z telefonu przez sieć komórkową blokuje telefon na 15 minut, a komputer na domowym łączu dalej się loguje (na inne konto).
- [ ] `docker stats --no-stream` pokazuje mniej niż 1 GB dla `app`.
- [ ] `curl -sI https://staging.example.com | grep -i robots` pokazuje `noindex, nofollow`.

## Codzienna obsługa

Na serwerze, jako `deploy`, w `/opt/3dp-shop`:

| Co | Polecenie |
|---|---|
| Stan i zużycie pamięci | `stack/deploy/deploy.sh compose ps`, `docker stats --no-stream` |
| Logi | `stack/deploy/deploy.sh compose logs --tail 100 app` (także `cron`, `caddy`, `db`) |
| Zmiana w `app.env` lub `stack.env` | `stack/deploy/deploy.sh restart` |
| Powrót do poprzedniej wersji | `stack/deploy/deploy.sh rollback` |
| Przebieg ostatniego wdrożenia z GitHuba | `less deploy.log` |

### Monitoring

Sklep sam pisze do właściciela o awariach, ale nie wtedy, gdy stoi cały serwer, zadania w tle albo poczta. Dlatego w zewnętrznym monitorze (np. UptimeRobot; konto zakłada właściciel, Etap 15b) ustaw dwa adresy, co 5 minut, z alarmem przy odpowiedzi innej niż 200:

| Adres | Co oznacza alarm |
|---|---|
| `/api/health` | sklep albo baza nie działa |
| `/api/health/background` | stoi kontener `cron` albo sklep nie może wysyłać e-maili; który z nich, mówi pulpit panelu |

Po pierwszym wdrożeniu drugi adres odpowiada 503, dopóki kontener `cron` nie wykona pierwszego zadania (do 5 minut).

`deploy.sh` najpierw próbnie uruchamia nową wersję albo nowe ustawienia obok działającego sklepu. Jeśli czegoś brakuje, stara wersja działa dalej, a komunikat `Refusing to start: …` mówi, co poprawić.

**Nie zmieniaj haseł bazy w `stack.env` po pierwszym starcie.** Baza zna te, z którymi powstała; zmiana wymaga też `ALTER ROLE`. Nie używaj `docker compose down -v` ani `docker volume prune`: kasują bazę i zdjęcia.

### Reset weryfikacji dwuetapowej

Gdy administrator zgubi telefon (`docs/INSTRUKCJA.md`, rozdział 1). Najpierw potwierdź przez telefon albo osobiście, że prosi o to naprawdę on. W `psql` bazy sklepu (`stack/deploy/deploy.sh compose exec db psql`, baza `shop`), z jego adresem w miejscu `<e-mail>`:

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

Kopii zapasowych jeszcze nie ma: to Etap 15b. Staging ma tylko dane fikcyjne, więc do tego czasu nie wpisuj tam prawdziwych klientów.

## Jak to działa (dla programisty)

**Obrazy.** Jeden `Dockerfile` daje dwa obrazy z tagiem `sha-<commit>`: `app` (Next.js standalone, także kontener `cron`) i `app-tools` (Prisma CLI, migracje, seed i pliki serwera). Nie mają sekretów ani adresu sklepu, więc staging i produkcja używają tych samych. `NEXT_PUBLIC_*` celowo nie jest ustawione przy buildzie: Next.js wpisałby wartość w kod. Serwer czyta je przy starcie, a build kończy się błędem, jeśli prerenderowany plik ma domyślny adres. Nowa strona z adresem sklepu musi być dynamiczna albo ISR.

**CI.** Po merge'u do `main` i zielonych testach job `image` buduje obrazy, uruchamia `deploy/smoke-test.sh` (cały staging na maszynie GitHuba, z wylosowanymi sekretami) i wypycha je do GHCR. Na PR-ze robi to `docker-check.yml`, ale tylko gdy zmieniło się coś, z czego obrazy powstają. `deploy.yml` bez sekretów środowiska kończy się na zielono i nic nie robi.

**Kolejność w `deploy.sh`:** obrazy → migracja (użytkownik `shop_migrator`) → próbny start nowej wersji → przełączenie. Błąd na którymkolwiek kroku zostawia starą wersję albo do niej wraca. Migracje muszą więc działać także z poprzednią wersją aplikacji (najpierw dodaj, usuń dopiero w następnym wydaniu). Pliki Compose i Caddy przychodzą w obrazie `app-tools`, więc zawsze pasują do wersji. Przy przełączeniu Caddy trzyma żądania do 20 s, zamiast zwracać błąd.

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

Suma limitów to ok. 2,8 GB. Warianty 2048 i 3840 px są wyłączone, bo z nimi szczyt dochodził do 1,5 GB. Pomiar był na innym procesorze, więc na VPS-ie powtórz go z kroku 6.

**`crypto.argon2` zamiast `@node-rs/argon2`: zostaje biblioteka** (decyzja z 29.12.2026). Wbudowana funkcja jest w Node od 24.7 i nie ma już oznaczenia eksperymentalnej, ale zwraca sam skrót, więc format PHC, sól i porównanie trzeba by napisać samemu, a na Node 22, na którym jeszcze działa komputer dewelopera, jej nie ma. Zysk to jedna zależność mniej. Wróć do tego, gdy Node 22 zniknie z `engines`.

**Node 24.** CI i obrazy używają wersji z `.nvmrc` i `Dockerfile` (24). `engines` dopuszcza jeszcze 22.16+, żeby lokalna praca się nie zatrzymała. TODO(owner): zainstaluj na swoim komputerze Node 24 LTS przed kwietniem 2027 (koniec wsparcia Node 22), a potem usuń `node_modules` i uruchom `npm ci`.
