#!/usr/bin/env bash
# Checks the images before anybody gets them: deploys them with deploy.sh to a throwaway staging
# on this machine, with generated secrets and without any operator, and looks at it from outside.
#   deploy/smoke-test.sh <image repository> <tag>
# Needs Docker, bash, curl and openssl. Leaves nothing behind.
set -Eeuo pipefail

repository=$1 tag=$2
domain=staging.localhost
port=18443
source=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
root=$(mktemp -d)
chmod 755 "$root"
export COMPOSE_PROJECT_NAME=3dp-shop-smoke
export ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=$(openssl rand -hex 16)
export ADMIN_PASSWORD

storage=3dp-shop-smoke-storage

deploy() { "$root/stack/deploy/deploy.sh" "$@"; }

cleanup() {
  local status=$?
  # After a failed first deployment no file names a version.
  export IMAGE_TAG=$tag
  if [[ $status != 0 ]]; then deploy compose logs --tail 40 || true; fi
  docker rm -f "$storage" >/dev/null 2>&1 || true
  deploy compose --profile "*" down --volumes --timeout 5 >/dev/null 2>&1 || true
  for name in next broken no-migration; do
    docker image rm "$repository:$name" "$repository-tools:$name" "$repository-backup:$name" >/dev/null 2>&1 || true
  done
  rm -rf "$root"
  exit "$status"
}
trap cleanup EXIT

mkdir "$root/stack"
cp -R "$source/docker-compose.prod.yml" "$source/deploy" "$root/stack/"
"$root/stack/deploy/setup.sh" staging "$domain" "$ADMIN_EMAIL" "$repository"
cat >>"$root/stack.env" <<SETTINGS
BIND_ADDRESS=127.0.0.1
HTTP_PORT=18080
HTTPS_PORT=$port
MAILPIT_PORT=18025
REDIRECT_DOMAIN=www.$domain
COMPOSE_PROFILES=mailpit,backup
SETTINGS
# As production starts: closed, and with an empty backup.env.
closed_key=$(openssl rand -hex 32)
sed -i "s/^SHOP_CLOSED_KEY=.*/SHOP_CLOSED_KEY=$closed_key/" "$root/app.env"
# Nothing here is a real key, so no operator is ever reached.
sed -i -E 's/^(P24_MERCHANT_ID|P24_POS_ID)=$/\1=100000/; s/^(P24_CRC|P24_API_KEY|FURGONETKA_CLIENT_ID|FURGONETKA_CLIENT_SECRET|NEXT_PUBLIC_FURGONETKA_MAP_KEY)=$/\1=smoke-test/' "$root/app.env"

deploy "$tag"
deploy compose run --rm -T seed </dev/null

ask() {
  local path=$1
  shift
  curl -sS -k --max-time 30 --connect-to "$domain:443:127.0.0.1:$port" "$@" "https://$domain$path"
}
status() { ask "$@" -o /dev/null -w '%{http_code}'; }
passed() { echo "ok: $*"; }
wrong() {
  echo "FAILED: $*" >&2
  exit 1
}
expect() { [[ $2 == "$3" ]] || wrong "$1: expected $2, got $3"; passed "$1"; }
contains() { [[ $3 == *"$2"* ]] || wrong "$1: no \"$2\""; passed "$1"; }
# Reads to the end, because pipefail counts a writer cut off by head as a failure.
first() { grep -o "$1" | sed -n 1p; }
sql() { deploy compose exec -T db psql -h 127.0.0.1 -U "$1" -d shop -Atc "$2" 2>&1 || true; }

expect "health" 200 "$(status /api/health)"

for path in / /sklep /kasa /robots.txt /sklep-zamkniety; do
  expect "a closed shop on $path" 503 "$(status "$path")"
done
contains "a closed shop says so" "Sklep jest teraz zamknięty" "$(ask /)"
expect "the way to the panel stays open" "200 307" "$(status /logowanie) $(status /admin)"
expect "webhooks stay open" 400 "$(status /api/webhooks/payments/p24 -X POST -d '{}')"
expect "a wrong key shows nothing" 503 "$(status "/?podglad=$(openssl rand -hex 32)")"
expect "the preview" 200 "$(status "/?podglad=$closed_key" -L -c "$root/cookies" -b "$root/cookies")"

backup_alert() { sql postgres "SELECT \"resolvedAt\" IS NULL FROM \"ShopAlert\" WHERE kind = 'backup'"; }
# The report is tried again after 30 seconds, when the app was not listening yet.
for _ in $(seq 60); do [[ $(backup_alert) != t ]] || break; sleep 1; done
expect "a backup without settings opens an alert" t "$(backup_alert)"

# A storage outside the server, and the key pair the owner makes at home.
docker run -d --name "$storage" --network "${COMPOSE_PROJECT_NAME}_edge" --entrypoint sh \
  "$repository-backup:$tag" -c 'for day in 1 2 3 4 5 6 7; do
      mkdir -p /work/copies/shop/2020-01-0${day}T011500Z &&
        echo old >/work/copies/shop/2020-01-0${day}T011500Z/database.dump.age || exit 1
    done
    exec rclone serve s3 --addr :9000 --auth-key smoke,smoke-test-secret /work' >/dev/null
key_pair=$(docker run --rm --entrypoint age-keygen "$repository-backup:$tag" 2>/dev/null)
private_key=$(first 'AGE-SECRET-KEY-.*' <<<"$key_pair")
sed -i -e "s|^BACKUP_PUBLIC_KEYS=.*|BACKUP_PUBLIC_KEYS=$(first 'age1.*' <<<"$key_pair")|" \
  -e 's|^BACKUP_TARGET=.*|BACKUP_TARGET=offsite:copies/shop|' \
  -e "s|^RCLONE_CONFIG_OFFSITE_ENDPOINT=.*|RCLONE_CONFIG_OFFSITE_ENDPOINT=http://$storage:9000|" \
  -e 's|^RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=.*|RCLONE_CONFIG_OFFSITE_ACCESS_KEY_ID=smoke|' \
  -e 's|^RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=.*|RCLONE_CONFIG_OFFSITE_SECRET_ACCESS_KEY=smoke-test-secret|' \
  "$root/backup.env"
sed -i "s/^SHOP_CLOSED_KEY=.*/SHOP_CLOSED_KEY=/" "$root/app.env"
deploy restart
home=$(ask /)
contains "canonical has the address of this server" "<link rel=\"canonical\" href=\"https://$domain" "$home"
contains "robots.txt has the address of this server" "https://$domain/sitemap.xml" "$(ask /robots.txt)"
sitemap=$(ask /sitemap.xml)
contains "sitemap has the address of this server" "<loc>https://$domain/" "$sitemap"
product=$(first "https://$domain/produkt/[^<]*" <<<"$sitemap")
product=${product#"https://$domain"}
contains "JSON-LD has the address of this server" "\"url\":\"https://$domain$product\"" "$(ask "$product")"
for page in / /robots.txt /sitemap.xml "$product"; do
  [[ $(ask "$page") != *localhost:3000* ]] || wrong "$page has the address of the build"
done
expect "a product page comes from the cache" "HIT" \
  "$(ask "$product" -o /dev/null -w '%header{x-nextjs-cache}')"

expect "the other name leads to the shop" "https://$domain/sklep?x=1" "$(curl -sS -k -o /dev/null \
  --connect-to "www.$domain:443:127.0.0.1:$port" -w '%header{location}' "https://www.$domain/sklep?x=1")"
head -c 3000000 /dev/zero >"$root/large"
expect "a large body goes only where files do" "413 413" \
  "$(status /api/webhooks/payments/p24 --data-binary "@$root/large") $(status /koszyk --data-binary "@$root/large")"
expect "an inquiry may be larger" no \
  "$([[ $(status /api/inquiries --data-binary "@$root/large") == 413 ]] && echo yes || echo no)"

style=$(first '/_next/static/[^"]*\.css' <<<"$home")
for path in / "$style" /robots.txt /brand/none.svg /media/none /no-such-page /konto /api/health /dev/ui; do
  expect "noindex on $path" "noindex, nofollow" "$(ask "$path" -o /dev/null -w '%header{x-robots-tag}')"
done
contains "the map of points is in the policy of the checkout" "https://furgonetka.pl" \
  "$(ask /koszyk -o /dev/null -w '%header{content-security-policy}')"
for path in /dev/ui /dev/platnosc/x /api/cron/retention; do
  expect "no $path from outside" 404 "$(status "$path" -X POST)"
done
expect "redirects stay on the address of the shop" "/logowanie" \
  "$(ask /konto -o /dev/null -w '%header{location}' | sed -E "s|^https://$domain||; s|\?.*||")"

sign_in() {
  status /api/auth/sign-in/email -H "Origin: https://$domain" -H 'Content-Type: application/json' \
    -H "X-Forwarded-For: $2" -H "X-Real-IP: $2" -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$1\"}"
}
expect "sign-in with argon2 in the image" 200 "$(sign_in "$ADMIN_PASSWORD" 203.0.113.1)"
for attempt in $(seq 2 8); do answer=$(sign_in wrong-password "203.0.113.$attempt"); done
expect "a made-up client address does not get around the limit" 429 "$answer"

expect "the app cannot change the structure of the database" "ERROR:  permission denied for schema public" \
  "$(sql shop_app 'CREATE TABLE intruder (id int)' | sed -n 1p)"
expect "the app is no superuser" "f" "$(sql shop_app 'SELECT rolsuper FROM pg_roles WHERE rolname = current_user')"

# shellcheck disable=SC2016 # Expanded by Node in the container.
deploy compose exec -T cron node -e '
  const { schedule } = await import("/app/scripts/cron-scheduler.mts");
  for (const job of Object.keys(schedule)) {
    const { status } = await fetch(`${process.env.CRON_BASE_URL}/api/cron/${job}`, {
      method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    console.log(`ok: cron ${job}`, status);
    if (status !== 200) process.exit(1);
  }' --input-type=module

deploy compose exec -T app sh -c 'mkdir -p /data/uploads/products && echo photo > /data/uploads/products/smoke'
deploy restart
deploy compose up -d --wait --force-recreate app
expect "uploads outlive the container" "photo" \
  "$(deploy compose exec -T app cat /data/uploads/products/smoke)"

# A whole circle of a backup: made, everything lost, put back.
restore() { "$root/stack/deploy/restore.sh" "$@"; }
email_hmac() {
  docker run --rm --env-file "$1" "$repository-tools:$tag" node_modules/.bin/tsx -e \
    'import { emailHmac } from "./src/lib/crypto"; console.log(emailHmac("Jan.Test@example.com "))'
}
counts() {
  sql postgres 'SELECT (SELECT count(*) FROM "Product"), (SELECT count(*) FROM "user"), (SELECT count(*) FROM "Consent")'
}
for _ in $(seq 60); do [[ $(backup_alert) != f ]] || break; sleep 1; done
expect "the first backup closes the alert" f "$(backup_alert)"
expect "the outside monitor is content" 200 "$(status /api/health/background)"
hmac=$(email_hmac "$root/app.env")
# Settings without app.env are no settings, and leave none: the next backup must say so.
tar -C "$root" -cf - stack.env | deploy compose run --rm --no-deps -T backup secrets 2>/dev/null &&
  wrong "half of the settings were taken"
if deploy compose exec -T backup backup.sh now </dev/null; then wrong "a backup without settings succeeded"; fi
passed "a backup without all settings fails"
deploy restart
for name in gone stays; do
  sql postgres "INSERT INTO \"user\" (id, name, email, \"updatedAt\") VALUES ('$name', 'x', '$name@example.com', now())" >/dev/null
done
sql postgres "INSERT INTO \"Consent\" (id, type, granted, \"documentVersion\", source, \"emailHmac\")
  VALUES ('smoke', 'TERMS', true, 'smoke', 'smoke', '$hmac')" >/dev/null
before=$(counts)
deploy compose exec -T backup backup.sh now </dev/null
backup=$(restore list | tail -n 1)
expect "old backups go away, but the newest seven stay" "2020-01-03T011500Z 7" \
  "$(restore list | sed -n 1p) $(restore list | wc -l)"

if deploy compose exec -T -e BACKUP_TARGET=offsite:nowhere/shop backup backup.sh now </dev/null; then
  wrong "a backup without a storage succeeded"
fi
expect "a failed backup opens the alert, also for the outside monitor" "t 503" \
  "$(backup_alert) $(status /api/health/background)"

sql postgres 'TRUNCATE "Consent", "Product" CASCADE' >/dev/null
sql postgres "DELETE FROM \"user\" WHERE id = 'gone'" >/dev/null
lost=$(counts)
deploy compose exec -T app rm /data/uploads/products/smoke
if printf 'AGE-SECRET-KEY-WRONG\n' | restore data "$backup" 2>/dev/null; then wrong "a wrong key opened a backup"; fi
passed "a wrong key opens nothing"
expect "and the shop runs again as before" "$lost 200 running" \
  "$(counts) $(status /api/health) $(deploy compose ps -a --format '{{.State}}' cron)"
[[ $(sql postgres "SELECT count(*) FROM pg_database WHERE datname LIKE 'shop_%'") == 0 ]] || wrong "a database was left behind"
# The database that has to be replaced may be broken.
sql postgres 'ALTER TABLE "Product" RENAME TO "Lost"' >/dev/null
printf '%s\n' "$private_key" | restore data "$backup"
expect "the restored shop" "$before 200" "$(counts) $(status /api/health)"
deleted=$(restore deleted)
contains "whoever was deleted since is named" gone@example.com "$deleted"
[[ $deleted != *stays@* && $deleted != *"$ADMIN_EMAIL"* ]] || wrong "somebody else is named too"
expect "everybody has to sign in again" 0 "$(sql postgres 'SELECT count(*) FROM session')"
contains "the background jobs wait" exited "$(deploy compose ps -a --format '{{.State}}' cron)"
contains "the database put aside is closed" "permission denied" "$(deploy compose exec -T db \
  psql -h 127.0.0.1 -U shop_app -d shop_before_restore -c 'SELECT 1' 2>&1 || true)"
expect "the restored photo" photo "$(deploy compose exec -T app cat /data/uploads/products/smoke)"
docker exec -i "$storage" age --decrypt -i - "/work/copies/shop/$backup/secrets.tar.age" \
  <<<"$private_key" | tar -xO app.env >"$root/restored.env"
expect "the key from the backup still knows an e-mail" "$hmac" \
  "$(sql postgres "SELECT \"emailHmac\" FROM \"Consent\" WHERE id = 'smoke'")"
expect "and gives the same pseudonym" "$hmac" "$(email_hmac "$root/restored.env")"
restore undo
sql postgres 'ALTER TABLE "Lost" RENAME TO "Product"' >/dev/null
expect "undo goes back to the shop from before" "$lost" "$(counts)"
restore undo
expect "and forward again" "$before" "$(counts)"
restore clean
contains "the background jobs run again" running "$(deploy compose ps -a --format '{{.State}}' cron)"
deploy compose exec -T backup backup.sh now </dev/null
expect "a restored database can be backed up" "f 200" "$(backup_alert) $(status /api/health/background)"

# The same images under other tags stand for the next versions: a good one, and two broken ones.
release() { sed -n 's/^IMAGE_TAG=//p' "$root/release.env"; }
version() { docker inspect --format '{{.Config.Image}}' "$(deploy compose ps -q app)"; }
for name in next broken no-migration; do docker tag "$repository-backup:$tag" "$repository-backup:$name"; done
docker tag "$repository:$tag" "$repository:next"
docker tag "$repository-tools:$tag" "$repository-tools:next"
printf 'FROM %s\nCMD ["node", "-e", "process.exit(1)"]\n' "$repository:$tag" |
  docker build -q -t "$repository:broken" - >/dev/null
docker tag "$repository-tools:$tag" "$repository-tools:broken"
docker tag "$repository:$tag" "$repository:no-migration"
printf 'FROM %s\nRUN mkdir prisma/migrations/29990101000000_broken && echo "ALTER TABLE \\"None\\" ADD x int" > prisma/migrations/29990101000000_broken/migration.sql\n' \
  "$repository-tools:$tag" | sed 's/^RUN/USER root\nRUN/' |
  docker build -q -t "$repository-tools:no-migration" - >/dev/null
deploy next
expect "the next version runs" "$repository:next next" "$(version) $(release)"
# In this order: after a failed migration every deployment stops there.
for bad in broken no-migration; do
  if output=$(deploy "$bad" 2>&1); then wrong "$bad was deployed"; fi
  contains "$bad is refused" "$([[ $bad == broken ]] && echo "broken does not start" || echo "the migration failed")" "$output"
  expect "$bad leaves the old version running" "$repository:next next 200" \
    "$(version) $(release) $(status /api/health)"
done
deploy rollback
expect "rollback, also after a failed migration" "$repository:$tag $tag 200" \
  "$(version) $(release) $(status /api/health)"

logs=$(deploy compose --profile "*" logs --no-color 2>&1)
while IFS='=' read -r name value; do
  [[ ${#value} -lt 32 || $logs != *"$value"* ]] || wrong "$name is in the logs"
done < <(cat "$root/stack.env" "$root/app.env" "$root/backup.env"; echo "closed_key=$closed_key"; echo "private_key=$private_key")
[[ $logs != *"$ADMIN_PASSWORD"* ]] || wrong "the password of the admin is in the logs"
passed "no secret in the logs"
for id in $(deploy compose ps -q); do
  expect "$(docker inspect --format '{{.Name}}' "$id") runs without a restart" 0 \
    "$(docker inspect --format '{{.RestartCount}}' "$id")"
done
echo "The images work."
