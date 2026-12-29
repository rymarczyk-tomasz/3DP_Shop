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

deploy() { "$root/stack/deploy/deploy.sh" "$@"; }

cleanup() {
  local status=$?
  if [[ $status != 0 ]]; then deploy compose logs --tail 40 || true; fi
  deploy compose --profile "*" down --volumes --timeout 5 >/dev/null 2>&1 || true
  for name in next broken no-migration; do
    docker image rm "$repository:$name" "$repository-tools:$name" >/dev/null 2>&1 || true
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
SETTINGS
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

# The same images under other tags stand for the next versions: a good one, and two broken ones.
release() { sed -n 's/^IMAGE_TAG=//p' "$root/release.env"; }
version() { docker inspect --format '{{.Config.Image}}' "$(deploy compose ps -q app)"; }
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
done < <(cat "$root/stack.env" "$root/app.env")
[[ $logs != *"$ADMIN_PASSWORD"* ]] || wrong "the password of the admin is in the logs"
passed "no secret in the logs"
for id in $(deploy compose ps -q); do
  expect "$(docker inspect --format '{{.Name}}' "$id") runs without a restart" 0 \
    "$(docker inspect --format '{{.RestartCount}}' "$id")"
done
echo "The images work."
