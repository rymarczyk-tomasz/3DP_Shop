#!/usr/bin/env bash
# Brings the shop back from a backup (docs/DEPLOYMENT.md, "Odtworzenie z kopii"). Run on the server:
#   restore.sh list           names of the backups
#   restore.sh check <name>   downloads and opens one; changes nothing
#   restore.sh data <name>    puts back the database and the photos
#   restore.sh undo           goes back to the database from before the last "data"
#   restore.sh clean          deletes the database that "data" or "undo" has put aside
# Asks for the private key of the backups and gives it only to the container that decrypts.
set -Eeuo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
aside=shop_before_restore

compose() { "$here/deploy.sh" compose "$@"; }
# Takes its commands from stdin.
psql() { compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
# One command. Without stdin, which may be waiting for the private key.
query() { psql -d postgres -c "$1" </dev/null; }
say() { echo "[restore] $*"; }
fail() {
  say "ERROR: $*" >&2
  exit 1
}

with_key() {
  local key
  read -r -s -p "Private key of the backups (AGE-SECRET-KEY-...): " key
  echo >&2
  printf '%s\n' "$key" | compose run --rm --no-deps -T restore "$@"
}

exists() { [[ $(query "SELECT count(*) FROM pg_database WHERE datname = '$1'") == 1 ]]; }

# Row counts, to compare with what the owner remembers.
summary() {
  psql -d "$1" -F ' ' <<'SQL'
SELECT 'orders:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "Order"
UNION ALL SELECT 'products:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "Product"
UNION ALL SELECT 'accounts:', count(*), 'newest:', coalesce(max("createdAt")::text, '-') FROM "user";
SQL
}

# switch_to <new database> <name for the present one>
switch_to() {
  psql -d postgres <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('shop', '$1') \g /dev/null
BEGIN;
ALTER DATABASE shop RENAME TO $2;
ALTER DATABASE $1 RENAME TO shop;
COMMIT;
SQL
}

# From here on the shop is closed for a moment; whatever happens, it starts again.
swap() {
  compose stop cron app
  trap 'compose up -d --wait' EXIT
  switch_to "$1" "$2"
}

command=${1:-} name=${2:-}
exec {lock}>"$here/../../.deploy.lock"
flock -n "$lock" || fail "a deployment is running"

case $command in
  list) compose run --rm --no-deps -T restore list </dev/null ;;
  check) with_key check "$name" ;;
  data)
    exists "$aside" && fail "an older database is still aside: check the shop, then restore.sh clean"
    query 'DROP DATABASE IF EXISTS shop_restored'
    query 'CREATE DATABASE shop_restored'
    psql -d shop_restored <"$here/db/init/20-database.sql"
    if ! with_key restore "$name"; then
      query 'DROP DATABASE shop_restored'
      fail "nothing was changed: the shop still has its database"
    fi
    say "the shop now has:"
    summary shop
    say "the backup has:"
    summary shop_restored
    swap shop_restored "$aside"
    # The backup may come from an older version of the shop.
    if ! compose run --rm --no-deps -T migrate </dev/null; then
      switch_to "$aside" shop_restored
      fail "the migration failed: the shop has its old database again"
    fi
    say "done. Look at the shop; then restore.sh clean, or restore.sh undo to go back"
    ;;
  undo)
    exists "$aside" || fail "there is nothing to go back to"
    swap "$aside" shop_undone
    query "ALTER DATABASE shop_undone RENAME TO $aside"
    ;;
  clean)
    query "DROP DATABASE IF EXISTS $aside"
    query 'DROP DATABASE IF EXISTS shop_restored'
    ;;
  *) fail "usage: restore.sh list | check <name> | data <name> | undo | clean" ;;
esac
