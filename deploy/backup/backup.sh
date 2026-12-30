#!/usr/bin/env bash
# Runs in the container "backup" (docs/DEPLOYMENT.md, "Kopie zapasowe"). Every night it sends one
# folder off the server, named by its time:
#   uploads.tar.age    photos, without share/, which the app makes again
#   secrets.tar.age    stack.env, app.env and backup.env, as deploy.sh left them
#   database.dump.age  pg_dump; sent last, so a folder with this file is a complete backup
# Files are encrypted with the owner's public key before they touch a disk, and the server does not
# have the private one, so whoever takes over the server cannot read older backups. The result goes
# to the shop, which opens an alert after a failure and after a silence (src/lib/alerts/backup.ts).
#
#   backup.sh            the service: every night, and again every hour after a failure
#   backup.sh now        one backup at once
#   backup.sh secrets    takes the settings from stdin and keeps them encrypted
#   backup.sh list       names of the complete backups
#   backup.sh check <name>, restore <name>   with the private key on stdin (deploy/restore.sh)
set -Eeuo pipefail
umask 077

work=/work
uploads=/data/uploads
stamp='[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z'
day=86400
# 1:15 UTC: a quiet hour in Poland, summer and winter, before the nightly jobs of the shop.
start_at=4500
# However old, so a new server after a long outage does not delete what it is about to restore.
keep_at_least=7

export RCLONE_CONFIG=/dev/null RCLONE_LOG_LEVEL=ERROR RCLONE_CONTIMEOUT=30s RCLONE_TIMEOUT=2m
# The key of the storage may be limited to one bucket, which it then cannot look up.
export RCLONE_S3_NO_CHECK_BUCKET=true

say() { echo "[backup] $*"; }
problem() {
  echo "[backup] ERROR: $*" >&2
  return 1
}

target() {
  [[ ${BACKUP_TARGET:-} == ?*:?* ]] || problem "BACKUP_TARGET is not set in backup.env" || return
  echo "${BACKUP_TARGET%/}"
}

encrypt() {
  local key recipients=()
  for key in ${BACKUP_PUBLIC_KEYS:-}; do recipients+=(-r "$key"); done
  [[ ${#recipients[@]} != 0 ]] || problem "BACKUP_PUBLIC_KEYS is not set in backup.env" || return
  age "${recipients[@]}" -o "$1"
}

# Folders that have the last file, oldest first.
complete_backups() {
  local files
  files=$(rclone lsf --recursive --files-only --include '/*/database.dump.age' "$1") || return
  sed -n -E "s|^($stamp)/.*|\\1|p" <<<"$files" | sort
}

all_folders() {
  local folders
  folders=$(rclone lsf --dirs-only "$1") || return
  sed -n -E "s|^($stamp)/\$|\\1|p" <<<"$folders"
}

make_backup() {
  local place name folder=$work/outgoing keep=${BACKUP_KEEP_DAYS:-30} oldest newest old
  place=$(target) || return
  [[ $keep =~ ^[1-9][0-9]{0,3}$ ]] || problem "BACKUP_KEEP_DAYS must be a number of days" || return
  name=$(date -u +%Y-%m-%dT%H%M%SZ)
  rm -rf "$folder"
  mkdir "$folder" || return

  # The database first: a photo is never changed, so those it names are still there a moment later.
  pg_dump --format=custom --no-password | encrypt "$folder/database.dump.age" ||
    problem "the dump of the database failed" || return
  tar -C "$uploads" --exclude ./share --exclude ./.restore -cf - . | encrypt "$folder/uploads.tar.age" ||
    problem "the photos could not be packed" || return
  [[ -s $work/secrets.tar.age ]] || problem "no settings to keep: run deploy.sh restart" || return
  cp "$work/secrets.tar.age" "$folder/" || return

  # rclone compares the size and the checksum of what arrived.
  rclone copy --exclude database.dump.age "$folder" "$place/$name" &&
    rclone copy "$folder/database.dump.age" "$place/$name" ||
    problem "the backup could not be sent" || return
  rm -rf "$folder"

  # Only after a success, so a backup that keeps failing never eats the last good one.
  oldest=$(date -u -d "@$(($(date +%s) - keep * day))" +%Y-%m-%dT%H%M%SZ)
  newest=$(complete_backups "$place") && old=$(all_folders "$place") ||
    problem "the old backups could not be listed" || return
  newest=$(tail -n "$keep_at_least" <<<"$newest")
  for name in $old; do
    [[ ! $name < $oldest || $newest == *"$name"* ]] || rclone purge "$place/$name" ||
      problem "an old backup could not be deleted" || return
  done
  say "done"
}

# The secret goes to curl on stdin, so it is on no command line.
report() {
  [[ -n ${CRON_SECRET:-} ]] || return 0
  printf 'header = "Authorization: Bearer %s"\n' "$CRON_SECRET" |
    curl --config - --silent --show-error --fail --output /dev/null --max-time 20 \
      --retry 10 --retry-delay 30 --retry-all-errors --header 'Content-Type: application/json' \
      --data "{\"ok\":$1}" "$BACKUP_REPORT_URL" || problem "the shop did not take the report"
}

# One at a time: the service and somebody's "now".
backup_once() {
  local lock ok=true
  { exec {lock}>"$work/.lock"; } && flock "$lock" || problem "no lock" || {
    report false || true
    return 1
  }
  # In a shell of its own: an error there must not end the service.
  (make_backup) || ok=false
  [[ $ok == false ]] || date +%s >"$work/last-success"
  rm -rf "$work/outgoing"
  report "$ok" || true
  exec {lock}>&-
  [[ $ok == true ]]
}

serve() {
  local now due last
  say "started"
  while true; do
    now=$(date +%s)
    due=$(((now - start_at) / day * day + start_at))
    last=$(cat "$work/last-success" 2>/dev/null || echo 0)
    if ((last >= due)); then
      sleep 300
    else
      backup_once || sleep 3600
    fi
  done
}

read_key() {
  IFS= read -r private_key || [[ -n $private_key ]]
  [[ $private_key == AGE-SECRET-KEY-* ]] || problem "this is not a private key of age"
}
decrypt() { age --decrypt -i <(printf '%s\n' "$private_key") "$1"; }

# Whether the archive on stdin has the files that nobody can write again.
has_settings() {
  local names
  names=$(tar -tf -) || return
  [[ $'\n'$names$'\n' == *$'\nstack.env\n'* && $'\n'$names$'\n' == *$'\napp.env\n'* ]] ||
    problem "stack.env or app.env is missing"
}

# Gets a backup and reads it to the end, before anything on the server changes.
fetch() {
  local place
  [[ ${1:-} =~ ^$stamp$ ]] || problem "no such backup" || return
  place=$(target)
  rm -rf "$work/incoming"
  mkdir "$work/incoming"
  rclone copy "$place/$1" "$work/incoming"
  [[ -s $work/incoming/database.dump.age ]] || problem "$1 is not complete" || return
  read_key
  # All rows of all tables, not only the list of them.
  decrypt "$work/incoming/database.dump.age" | pg_restore --file=/dev/null
  decrypt "$work/incoming/uploads.tar.age" | tar -tf - >/dev/null
  decrypt "$work/incoming/secrets.tar.age" | has_settings
  say "$1 opens and is complete"
}

case ${1:-serve} in
  serve) serve ;;
  now) backup_once ;;
  secrets)
    # A failure leaves none, so the next backup fails and says so, instead of keeping old settings.
    rm -f "$work/secrets.tar.age"
    # In memory until it is encrypted.
    cat >/tmp/settings.tar
    has_settings </tmp/settings.tar
    encrypt "$work/secrets.new" </tmp/settings.tar
    mv "$work/secrets.new" "$work/secrets.tar.age"
    ;;
  list) complete_backups "$(target)" ;;
  check)
    fetch "${2:-}"
    rm -rf "$work/incoming"
    ;;
  restore)
    # PGDATABASE is a new, empty database: deploy/restore.sh switches the shop to it afterwards.
    fetch "${2:-}"
    decrypt "$work/incoming/database.dump.age" |
      pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname "$PGDATABASE"
    # Only the photos that are missing: names are random and never used twice.
    (cd "$uploads" && find . -type f ! -path "./.restore/*") >"$work/incoming/present"
    # Whole files only: a disk that fills up on the way leaves no half of a photo behind.
    new=$uploads/.restore
    rm -rf "$new"
    mkdir "$new"
    trap 'rm -rf "$new"' EXIT
    decrypt "$work/incoming/uploads.tar.age" | tar -C "$new" -X "$work/incoming/present" -xf -
    (cd "$new" && find . -type f) >"$work/incoming/missing"
    while IFS= read -r file; do
      mkdir -p "$uploads/${file%/*}"
      mv "$new/$file" "$uploads/$file"
    done <"$work/incoming/missing"
    rm -rf "$work/incoming"
    say "restored"
    ;;
  *) problem "unknown command" ;;
esac
