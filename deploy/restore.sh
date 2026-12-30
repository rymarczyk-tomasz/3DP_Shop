#!/usr/bin/env bash
# Brings the shop back from a backup (docs/DEPLOYMENT.md, "Odtworzenie z kopii"). Run on the server:
#   restore.sh list           names of the backups
#   restore.sh check <name>   downloads and opens one; changes nothing
#   restore.sh data <name>    puts back the database and the photos; the shop is off meanwhile and
#                             then runs without its background jobs
#   restore.sh deleted        whose data was deleted after the backup and has to go again
#   restore.sh undo           goes back to the database from before the last "data"
#   restore.sh clean          starts the jobs and deletes the database put aside
# Asks for the private key of the backups and gives it only to the container that decrypts.
set -Eeuo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
aside=shop_before_restore

compose() { "$here/deploy.sh" compose "$@"; }
# Takes its commands from stdin.
psql() { compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
# query <command> [database]. Without stdin, which may be waiting for the private key.
query() { psql -d "${2:-postgres}" -c "$1" </dev/null; }
say() { echo "[restore] $*"; }
fail() {
  say "ERROR: $*" >&2
  exit 1
}

ask_key() {
  read -r -s -p "Private key of the backups (AGE-SECRET-KEY-...): " key
  echo >&2
}
with_key() { printf '%s\n' "$key" | compose run --rm --no-deps -T restore "$@"; }

exists() { [[ $(query "SELECT count(*) FROM pg_database WHERE datname = '$1'") == 1 ]]; }

# Row counts, to compare with what the owner remembers.
summary() {
  psql -d "$1" -F ' ' <<'SQL'
SELECT 'orders:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "Order"
UNION ALL SELECT 'products:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "Product"
UNION ALL SELECT 'accounts:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "user";
SQL
}

# only_in <database> <the other one> <query>: rows that the other one does not have, told apart by
# the first column, which is shown only when there is no other.
only_in() {
  local rows others
  rows=$(psql -d "$1" <<<"$3" | LC_ALL=C sort -t '|' -k 1,1)
  others=$(psql -d "$2" <<<"$3" | LC_ALL=C sort -t '|' -k 1,1)
  LC_ALL=C join -t '|' -v 1 <(printf '%s\n' "$rows") <(printf '%s\n' "$others") |
    sed 's/^[^|]*|//' | LC_ALL=C sort -u
}
came_back() { only_in shop "$aside" "$1"; }

# switch_to <new database> <name for the present one>. Only the superuser may open one put aside.
switch_to() {
  psql -d postgres <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('shop', '$1') \g /dev/null
BEGIN;
REVOKE CONNECT ON DATABASE shop FROM shop_app, shop_migrator, shop_backup;
GRANT CONNECT ON DATABASE $1 TO shop_app, shop_migrator, shop_backup;
ALTER DATABASE shop RENAME TO $2;
ALTER DATABASE $1 RENAME TO shop;
COMMIT;
SQL
}

# From here on the shop is off, so it takes no order that the switch would lose. After a failure
# what was running starts again, unless nobody knows which database the shop has.
starting=() unsure=""
stop_shop() {
  local running service
  running=$(compose ps --services --status running)
  for service in app cron caddy; do
    [[ $'\n'$running$'\n' != *$'\n'$service$'\n'* ]] || starting+=("$service")
  done
  trap start_shop EXIT
  compose stop caddy cron app
}
start_shop() {
  if [[ -n $unsure ]]; then
    say "ERROR: the shop stays off, because the switch of the databases broke off (docs/INCIDENT.md)" >&2
  elif [[ ${#starting[@]} != 0 ]]; then
    compose up -d --wait "${starting[@]}"
  fi
}

command=${1:-} name=${2:-} key=""
exec {lock}>"$here/../../.deploy.lock"
flock -n "$lock" || fail "a deployment is running"

case $command in
  list) compose run --rm --no-deps -T restore list </dev/null ;;
  check)
    ask_key
    with_key check "$name"
    ;;
  data)
    exists "$aside" && fail "an older database is still aside: check the shop, then restore.sh clean"
    ask_key
    stop_shop
    query 'DROP DATABASE IF EXISTS shop_restored'
    query 'CREATE DATABASE shop_restored'
    psql -d shop_restored <"$here/db/init/20-database.sql"
    if ! with_key restore "$name"; then
      query 'DROP DATABASE shop_restored'
      fail "the shop keeps its present database"
    fi
    say "the shop had:"
    # The present database may be the reason for all this.
    summary shop || say "nobody can tell: its tables cannot be read"
    say "the backup has:"
    summary shop_restored
    # Whoever was signed out since the backup, a thief of a session included, stays signed out.
    query 'DELETE FROM session' shop_restored
    unsure=yes
    switch_to shop_restored "$aside"
    # The backup may come from an older version of the shop.
    if ! compose run --rm --no-deps -T migrate </dev/null; then
      switch_to "$aside" shop_restored
      unsure=""
      fail "the migration failed: the shop has its old database again"
    fi
    # Not the nightly and hourly jobs: they would write to people whose data has to go again.
    starting=(app caddy) unsure=""
    say "done, without the background jobs. Look at the shop and run restore.sh deleted; then"
    say "restore.sh clean starts the jobs, and undo goes back to the database from before"
    ;;
  deleted)
    exists "$aside" || fail "the database from before the restore is not here"
    # On a new server that database is an empty one, and everybody would look deleted.
    [[ $(query "SELECT (SELECT count(*) FROM \"Order\") + (SELECT count(*) FROM \"user\" WHERE role <> 'ADMIN')" "$aside") != 0 ]] ||
      fail "the database from before the restore was empty, so nobody knows (docs/DEPLOYMENT.md)"
    say "accounts deleted (docs/DEPLOYMENT.md):"
    came_back 'SELECT id, email FROM "user"'
    say "saved addresses, points or companies, of:"
    came_back 'SELECT s.id, u.email FROM (SELECT id, "userId" FROM "Address" UNION ALL SELECT id, "userId" FROM "SavedPickupPoint" UNION ALL SELECT id, "userId" FROM "CompanyProfile") s JOIN "user" u ON u.id = s."userId"'
    say "orders without personal data:"
    came_back 'SELECT number FROM "Order" WHERE "anonymizedAt" IS NULL'
    say "off the newsletter:"
    came_back 'SELECT email FROM "user" WHERE "marketingConsent" UNION SELECT email FROM "NewsletterSubscriber" WHERE "confirmedAt" IS NOT NULL'
    ;;
  undo)
    exists "$aside" || fail "there is nothing to go back to"
    stop_shop
    unsure=yes
    switch_to "$aside" shop_undone
    query "ALTER DATABASE shop_undone RENAME TO $aside"
    starting=(app caddy) unsure=""
    say "done, without the background jobs. Orders that only the database now aside has:"
    only_in "$aside" shop 'SELECT number FROM "Order"' || say "nobody can tell"
    say "write them down, then restore.sh clean starts the jobs and deletes that database"
    ;;
  clean)
    compose up -d --wait
    query "DROP DATABASE IF EXISTS $aside"
    query 'DROP DATABASE IF EXISTS shop_restored'
    ;;
  *) fail "usage: restore.sh list | check <name> | data <name> | deleted | undo | clean" ;;
esac
