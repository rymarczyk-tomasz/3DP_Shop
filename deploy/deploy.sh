#!/usr/bin/env bash
# Runs on the server (docs/DEPLOYMENT.md). Layout: <root>/stack.env, <root>/app.env,
# <root>/release.env (what runs now) and <root>/stack/ (this folder and the compose file).
#
#   deploy.sh <tag>          deploys a version whose images are here or can be pulled
#   deploy.sh rollback       goes back to the version before the last deployment
#   deploy.sh restart        applies a change in stack.env, app.env or backup.env
#   deploy.sh compose ...    docker compose with the right files, for example "compose logs app"
#   deploy.sh ssh            for the key of GitHub Actions, which can do nothing else
#
# Order: images, migrations, a trial start of the new version, and only then the switch. Whatever
# fails before the switch leaves the old version running; a failed switch goes back to it.
set -Eeuo pipefail
umask 022

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
stack=$root/stack
work=""
trial=""

# Steps, for whoever started the deployment. With the key of GitHub Actions only these lines leave
# the server, because the logs of a public repository are public and an error of the database can
# quote a customer's data. The rest is in <root>/deploy.log.
only_steps=""
say() {
  echo "[deploy] $*"
  # A connection that broke off must not stop a deployment halfway.
  [[ -z $only_steps ]] || echo "[deploy] $*" >&3 || true
}
fail() {
  say "ERROR: $*"
  exit 1
}

cleanup() {
  [[ -z $trial ]] || docker rm -f "$trial" >/dev/null 2>&1 || true
  [[ -z $work ]] || rm -rf "$work"
}
trap cleanup EXIT

setting() { sed -n "s/^$2=//p" "$1" | tail -n 1; }

# compose_from <folder with the compose file> <arguments>. Mounted files always come from stack/,
# so their paths, and with them the containers, stay the same between versions.
compose_from() {
  local files=$1
  shift
  local env_files=(--env-file "$root/stack.env")
  [[ ! -f $root/release.env ]] || env_files+=(--env-file "$root/release.env")
  docker compose --progress quiet --project-directory "$stack" -f "$files/docker-compose.prod.yml" \
    "${env_files[@]}" "$@"
}

current_tag() { [[ ! -f $root/release.env ]] || setting "$root/release.env" IMAGE_TAG; }
previous_tag() { [[ ! -f $root/release.env ]] || setting "$root/release.env" PREVIOUS_TAG; }

write_release() {
  printf 'IMAGE_TAG=%s\nPREVIOUS_TAG=%s\n' "$1" "$2" >"$root/release.env.new"
  mv "$root/release.env.new" "$root/release.env"
}

# The nightly backup (profile "backup" in stack.env) has an image of its own.
has_backup() { [[ ,$(setting "$root/stack.env" COMPOSE_PROFILES), == *,backup,* ]]; }

pull_images() {
  local tag=$1 token=$2 image config=()
  if [[ -n $token ]]; then
    # The short-lived token of the workflow, forgotten with the temporary folder.
    config=(--config "$work/docker")
    docker "${config[@]}" login "${repository%%/*}" -u github-actions --password-stdin \
      <<<"$token" >/dev/null 2>&1 || fail "the registry refused the token"
  fi
  local images=("$repository:$tag" "$repository-tools:$tag")
  if has_backup; then images+=("$repository-backup:$tag"); fi
  for image in "${images[@]}"; do
    docker image inspect "$image" >/dev/null 2>&1 && continue
    say "pulling $image"
    docker "${config[@]}" pull --quiet "$image" >/dev/null || fail "cannot pull $image"
  done
}

# The files of the server travel in the tools image, so they match the version of the app.
extract_stack() {
  local container
  container=$(docker create "$repository-tools:$1")
  docker cp --quiet "$container:/app/stack/." "$work/stack"
  docker rm "$container" >/dev/null
  chmod -R u=rwX,go=rX "$work/stack"
}

# Copied over the old files, not instead of them: running containers have these folders mounted.
# Files that the version no longer has go away.
install_stack() {
  local file
  cp -R "$1/." "$stack/"
  (cd "$stack" && find . -type f) | while IFS= read -r file; do
    [[ -e $1/$file ]] || rm "$stack/$file"
  done
}

wait_healthy() {
  local container=$1 status
  for _ in $(seq 90); do
    status=$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$container")
    case $status in
      running/healthy) return 0 ;;
      running/starting) sleep 1 ;;
      *) return 1 ;;
    esac
  done
  return 1
}

# Starts the new version beside the old one, with the real settings and database. Caddy does not
# know about it.
try_version() {
  trial=$(compose_from "$work/stack" run -d --no-deps app)
  if ! wait_healthy "$trial"; then
    # The messages of the app name settings, never their values (src/lib/env-check.ts).
    docker logs --tail 30 "$trial" >&2 || true
    return 1
  fi
  docker rm -f "$trial" >/dev/null
  trial=""
}

switch_on() {
  compose_from "$stack" up -d --wait --wait-timeout 180 --remove-orphans &&
    compose_from "$stack" exec -T caddy caddy reload --config /etc/caddy/Caddyfile 2>/dev/null
}

# The settings of the server go into the nightly backup, encrypted at once with the public key.
keep_settings() {
  local files=(stack.env app.env)
  [[ ! -f $root/backup.env ]] || files+=(backup.env)
  tar -C "$root" -cf - "${files[@]}" |
    compose_from "$work/stack" run --rm --no-deps -T backup secrets
}

# Keeps the images of the two versions named, and those somebody tagged by hand.
remove_old_images() {
  local image name
  docker image ls --format '{{.Repository}}:{{.Tag}}' | while IFS= read -r image; do
    name=${image%:*}
    case $name in
      "$repository" | "$repository-tools" | "$repository-backup") ;;
      *) continue ;;
    esac
    case ${image##*:} in
      "$1" | "$2") ;;
      sha-*) docker image rm "$image" >/dev/null 2>&1 || true ;;
    esac
  done
}

# deploy <tag> [token of the registry] [migrate]
deploy() {
  local tag=$1 token=${2:-} migrate=${3:-} old running
  [[ $tag =~ ^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,127}$ ]] || fail "wrong tag"
  old=$(current_tag)
  running="${old:-no version} is still running"
  export IMAGE_TAG=$tag

  pull_images "$tag" "$token"
  extract_stack "$tag"
  compose_from "$work/stack" config --quiet || fail "the settings of the server are incomplete"
  # The first deployment has nothing running that these files could disturb.
  [[ -n $old ]] || install_stack "$work/stack"

  compose_from "$work/stack" up -d --no-recreate --wait db || fail "the database does not start"
  if [[ -n $migrate ]]; then
    say "migrating the database"
    compose_from "$work/stack" run --rm --no-deps -T migrate </dev/null ||
      fail "the migration failed; $running (docs/DEPLOYMENT.md)"
  fi
  say "trying $tag"
  try_version || fail "$tag does not start; $running"

  # Before the switch, because the container of the backup starts with it. Only a warning: without
  # these settings the backup fails and alerts, and the shop runs.
  if has_backup && ! keep_settings; then
    say "WARNING: the settings are not in the backup; check backup.env (docs/DEPLOYMENT.md)"
  fi

  cp -R "$stack" "$work/old-stack"
  [[ ! -f $root/release.env ]] || cp "$root/release.env" "$work/old-release.env"
  install_stack "$work/stack"
  write_release "$tag" "$([[ $old == "$tag" ]] && previous_tag || echo "$old")"
  say "switching to $tag"
  if ! switch_on; then
    if [[ -z $old ]]; then
      rm "$root/release.env"
      fail "$tag did not start"
    fi
    say "the switch failed, going back to $old"
    install_stack "$work/old-stack"
    mv "$work/old-release.env" "$root/release.env"
    IMAGE_TAG=$old switch_on || fail "$old did not start either"
    fail "$tag did not start; $old is running again"
  fi
  remove_old_images "$tag" "$(previous_tag)"
  say "done: $tag is running"
}

# Everything is read before anything runs, because a deployment replaces this very file.
main() {
  local command=${1:-} token="" lock
  [[ -f $root/stack.env && -f $root/app.env ]] || fail "run setup.sh first"
  repository=$(setting "$root/stack.env" IMAGE_REPOSITORY)
  [[ -n $repository ]] || fail "IMAGE_REPOSITORY is empty in stack.env"

  if [[ $command == compose ]]; then
    shift
    compose_from "$stack" "$@"
    exit
  fi

  exec {lock}>"$root/.deploy.lock"
  flock -n "$lock" || fail "another deployment is running"
  work=$(mktemp -d)

  case $command in
    ssh)
      # The key in authorized_keys is tied to this command, so whoever holds it can only choose a
      # version of our own images.
      [[ ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ (staging|production)\ (sha-[0-9a-f]{40})$ ]] ||
        fail "only: deploy <environment> sha-<commit>"
      [[ ${BASH_REMATCH[1]} == "$(setting "$root/stack.env" APP_ENV)" ]] ||
        fail "this server is not ${BASH_REMATCH[1]}"
      local tag=${BASH_REMATCH[2]}
      IFS= read -r token || true
      rm -f "$root/deploy.log"
      (umask 077 && : >"$root/deploy.log")
      exec 3>&1 >"$root/deploy.log" 2>&1
      trap '' HUP PIPE
      only_steps=yes
      deploy "$tag" "$token" migrate
      ;;
    # Neither needs a migration: the database is already at this version or a later one, and
    # every migration keeps the version before it working.
    rollback)
      [[ -n $(previous_tag) ]] || fail "there is no previous version"
      deploy "$(previous_tag)"
      ;;
    restart)
      [[ -n $(current_tag) ]] || fail "nothing is deployed yet"
      deploy "$(current_tag)"
      ;;
    "" | -*) fail "usage: deploy.sh <tag> | rollback | restart | compose <arguments>" ;;
    *) deploy "$command" "" migrate ;;
  esac
  exit
}

main "$@"
