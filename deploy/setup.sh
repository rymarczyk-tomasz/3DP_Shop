#!/usr/bin/env bash
# Writes stack.env and app.env next to the folder stack/, with fresh secrets, and backup.env with
# empty settings. Run once per server:
#   stack/deploy/setup.sh staging staging.example.com owner@example.com ghcr.io/owner/repository
set -euo pipefail
umask 077

app_env=${1:-} domain=${2:-} email=${3:-} repository=${4:-}
if [[ ! $app_env =~ ^(staging|production)$ || ! $domain =~ ^[a-z0-9.-]+\.[a-z]+$ ||
  ! $email =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ || ! $repository =~ ^[a-z0-9._:/-]+$ ]]; then
  echo "Usage: setup.sh <staging|production> <domain> <e-mail> <image repository>" >&2
  exit 2
fi

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)

for name in stack.env app.env backup.env; do
  if [[ -e $root/$name ]]; then
    echo "$root/$name exists already. Nothing was changed." >&2
    exit 1
  fi
done

# Each GENERATED becomes another secret of 64 hexadecimal characters.
fill() {
  local line
  while IFS= read -r line; do
    if [[ $line == *=GENERATED ]]; then
      line="${line%GENERATED}$(openssl rand -hex 32)"
    fi
    printf '%s\n' "$line"
  done <"$1"
}

# Production starts closed, without the test mailbox and the sandboxes; the owner fills in the rest.
profile=mailpit app_changes=()
if [[ $app_env == production ]]; then
  profile=backup
  app_changes=(-e 's|^SMTP_HOST=.*|SMTP_HOST=|' -e 's|^SMTP_PORT=.*|SMTP_PORT=587|'
    -e 's|_SANDBOX=.*|_SANDBOX=false|' -e 's|^SHOP_CLOSED_KEY=.*|SHOP_CLOSED_KEY=GENERATED|')
fi

fill "$here/stack.env.example" | sed \
  -e "s|^APP_ENV=.*|APP_ENV=$app_env|" \
  -e "s|^SITE_DOMAIN=.*|SITE_DOMAIN=$domain|" \
  -e "s|^ACME_EMAIL=.*|ACME_EMAIL=$email|" \
  -e "s|^IMAGE_REPOSITORY=.*|IMAGE_REPOSITORY=$repository|" \
  -e "s|^COMPOSE_PROFILES=.*|COMPOSE_PROFILES=$profile|" >"$root/stack.env"
sed -e "s|^ADMIN_NOTIFY_EMAIL=.*|ADMIN_NOTIFY_EMAIL=$email|" "${app_changes[@]}" \
  "$here/app.env.example" | fill /dev/stdin >"$root/app.env"

cp "$here/backup.env.example" "$root/backup.env"

echo "Written to $root: stack.env, app.env and backup.env. Now fill in app.env and backup.env."
