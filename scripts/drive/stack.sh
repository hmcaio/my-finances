#!/usr/bin/env bash
# A throwaway dev stack (compose `full` profile) behind a throwaway login, for driving the app.
# The `run-app` skill is the walkthrough.
#
#   scripts/drive/stack.sh up [--seed] [--slot N] [--checkout DIR] STATE_DIR
#   scripts/drive/stack.sh down STATE_DIR
#
# STATE_DIR (scratch, outside the repo) gets stack.env and driver.env; `down` needs nothing else.
#   --seed          load scripts/seed/dev-seed.sql once the stack is up
#   --slot N        0 (default) to 3: name my-finances-drive[-N], ports 18080/15173/15432 + N*10000,
#                   so two stacks can run at once
#   --checkout DIR  run that checkout's code (default: the one holding this script)
#
# The repo .env is never read: --env-file replaces it and the variables below are set here.
set -euo pipefail

here=$(cd "$(dirname "$0")/../.." && pwd)
# The shell's environment beats --env-file, so nothing inherited may reach the compose files.
unset STACK_NAME BACKEND_PORT FRONTEND_DEV_PORT POSTGRES_PORT PGADMIN_PORT BIND_ADDR AUTH_USERNAME AUTH_PASSWORD_HASH

die() { echo "stack: $*" >&2; exit 1; }
usage() { sed -n '4,12p' "$0" >&2; exit 2; }

compose() {
  docker compose -p "$STACK_NAME" -f "$CHECKOUT/docker-compose.yml" --env-file "$state/stack.env" --profile full "$@"
}

containers() { docker ps -a --format '{{.Names}}' | grep -E "^$STACK_NAME-(postgres|pgadmin|backend|frontend)$" || true; }

port_free() {
  node -e 'require("net").createServer().once("error",()=>process.exit(1)).listen(+process.argv[1],"127.0.0.1",function(){this.close()})' "$1"
}

wait_healthy() {
  local container=$1 deadline=$((SECONDS + 900)) status
  while :; do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$container")
    [ "$status" = healthy ] && return
    if [ "$status" = unhealthy ] || [ $SECONDS -ge $deadline ]; then
      docker logs --tail 50 "$container" >&2
      die "$container is $status (log above); run 'down' when done looking"
    fi
    sleep 5
  done
}

up() {
  local seed= slot=0 checkout=$here dir= password offset port
  while [ $# -gt 0 ]; do
    case $1 in
      --seed) seed=1 ;;
      --slot) slot=${2:?}; shift ;;
      --checkout) checkout=${2:?}; shift ;;
      -*) usage ;;
      *) dir=$1 ;;
    esac
    shift
  done
  [ -n "$dir" ] || usage
  [[ $slot =~ ^[0-3]$ ]] || die "--slot takes 0 to 3"
  [ -f "$checkout/docker-compose.yml" ] || die "no docker-compose.yml in $checkout"

  CHECKOUT=$(cd "$checkout" && pwd)
  STACK_NAME=my-finances-drive
  [ "$slot" = 0 ] || STACK_NAME=$STACK_NAME-$slot
  offset=$((slot * 10000))
  export STACK_NAME BACKEND_PORT=$((18080 + offset)) FRONTEND_DEV_PORT=$((15173 + offset)) POSTGRES_PORT=$((15432 + offset))

  [ -z "$(containers)" ] || die "containers of $STACK_NAME exist: run 'down' with their state dir, or use another --slot"
  for port in $BACKEND_PORT $FRONTEND_DEV_PORT $POSTGRES_PORT; do
    port_free "$port" || die "port $port is taken: use another --slot"
  done

  mkdir -p "$dir"
  state=$(cd "$dir" && pwd)
  [ ! -e "$state/stack.env" ] || die "$state already holds a stack: run 'down' first"

  # What `down` may remove from the checkout: only what was not there before.
  {
    echo "CHECKOUT=$CHECKOUT"
    [ -e "$CHECKOUT/backend/logs" ] || echo REMOVE_LOGS=1
    [ -e "$CHECKOUT/frontend/node_modules" ] || echo REMOVE_NODE_MODULES=1
  } > "$state/checkout.txt"

  (umask 077; touch "$state/stack.env" "$state/driver.env")
  password=$(node -e "console.log(require('crypto').randomBytes(12).toString('hex'))")
  {
    printf 'STACK_NAME=%s\nBACKEND_PORT=%s\nFRONTEND_DEV_PORT=%s\nPOSTGRES_PORT=%s\nAUTH_USERNAME=drive\n' \
      "$STACK_NAME" "$BACKEND_PORT" "$FRONTEND_DEV_PORT" "$POSTGRES_PORT"
    (cd "$here/backend" && AUTH_PASSWORD=$password ./gradlew -q generateAuthHash)
  } > "$state/stack.env"
  [ "$(grep -cF "AUTH_PASSWORD_HASH='\$argon2id" "$state/stack.env")" = 1 ] || die "generateAuthHash printed no hash"
  printf '%s=%s\n' AUTH_USERNAME drive AUTH_PASSWORD "$password" \
    DRIVE_BASE_URL "http://localhost:$FRONTEND_DEV_PORT" > "$state/driver.env"

  # Created here so that Docker does not create the mount point as root (which blocks `npm ci`).
  mkdir -p "$CHECKOUT/frontend/node_modules"

  compose up -d postgres backend frontend
  wait_healthy "$STACK_NAME-backend"
  wait_healthy "$STACK_NAME-frontend"

  if [ -n "$seed" ]; then
    COMPOSE_ENV_FILES="$state/stack.env" bash "$CHECKOUT/scripts/seed-dev.sh"
  fi
  echo "stack: $STACK_NAME up at http://localhost:$FRONTEND_DEV_PORT, login in $state/driver.env"
}

down() {
  [ $# -eq 1 ] || usage
  state=$(cd "$1" 2>/dev/null && pwd) && [ -f "$state/stack.env" ] || die "no stack.env in $1"
  local REMOVE_LOGS= REMOVE_NODE_MODULES= key value mount
  while IFS='=' read -r key value; do
    case $key in
      CHECKOUT) CHECKOUT=$value ;;
      REMOVE_LOGS) REMOVE_LOGS=1 ;;
      REMOVE_NODE_MODULES) REMOVE_NODE_MODULES=1 ;;
    esac
  done < "$state/checkout.txt"
  STACK_NAME=$(sed -n 's/^STACK_NAME=//p' "$state/stack.env")
  [[ $STACK_NAME =~ ^my-finances-drive(-[1-3])?$ ]] || die "refusing to remove stack '$STACK_NAME'"
  export STACK_NAME

  compose down -v --rmi local

  # The backend container writes backend/logs as root, so a root container removes it.
  if [ -n "$REMOVE_LOGS" ] && [ -e "$CHECKOUT/backend/logs" ]; then
    mount=$CHECKOUT/backend
    if command -v cygpath >/dev/null 2>&1; then mount=$(cygpath -w "$mount"); fi
    MSYS_NO_PATHCONV=1 docker run --rm -v "$mount:/w" alpine rm -rf /w/logs
  fi
  # rmdir: an `npm ci` run since `up` is kept.
  if [ -n "$REMOVE_NODE_MODULES" ]; then rmdir "$CHECKOUT/frontend/node_modules" 2>/dev/null || true; fi

  [ -z "$(containers)" ] || die "containers left: $(containers)"
  [ -z "$(docker volume ls -q --filter "label=com.docker.compose.project=$STACK_NAME")" ] ||
    die "volumes of $STACK_NAME left"

  rm -f "$state/stack.env" "$state/driver.env" "$state/checkout.txt"
  rmdir "$state" 2>/dev/null || echo "stack: $state still holds other files (screenshots?)"
  echo "stack: $STACK_NAME removed"
}

command=${1:-}
[ $# -gt 0 ] && shift
case $command in
  up) up "$@" ;;
  down) down "$@" ;;
  *) usage ;;
esac
