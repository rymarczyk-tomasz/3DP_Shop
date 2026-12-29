#!/usr/bin/env bash
# Creates the admin account (docs/DEPLOYMENT.md). On staging also the fictional products. The
# password goes from the keyboard to a container that disappears; the database keeps its hash.
set -euo pipefail

read -r -p "E-mail of the admin: " ADMIN_EMAIL
read -r -s -p "Password (12 characters or more, from a password manager): " ADMIN_PASSWORD
echo
read -r -s -p "The same password again: " repeated
echo
if [[ $ADMIN_PASSWORD != "$repeated" ]]; then
  echo "The passwords differ." >&2
  exit 1
fi
export ADMIN_EMAIL ADMIN_PASSWORD
"$(dirname "${BASH_SOURCE[0]}")/deploy.sh" compose run --rm seed
