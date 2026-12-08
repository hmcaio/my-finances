#!/usr/bin/env bash
# Upgrade test between two published tags (docs/conventions/release.md). The prod smoke only
# installs fresh; this starts <from-tag>, loads sample data, upgrades in place to <to-tag> and checks
# what only an existing install shows: a forced pre-upgrade backup before the backend starts, no row
# lost, and a log file the new image can still write.
#
#   scripts/upgrade-test.sh <from-tag> <to-tag> [--keep]
#   scripts/upgrade-test.sh --down          remove a stack left by --keep
#
# Everything is under its own names (STACK_NAME and project my-finances-upgrade) and its own folder
# (UPGRADE_DIR, default ~/my-finances-upgrade-test; not /tmp, which may be a tmpfs the sidecar
# refuses), so it runs beside a real stack. --keep leaves the upgraded stack on 127.0.0.1:8181
# (UPGRADE_PORT) with a throwaway login, age key and restore helper for the manual checks.
# Needs git (both tags), docker with Compose v2. Exit 0 when every check passed, 1 otherwise.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

NAME=my-finances-upgrade
DIR=${UPGRADE_DIR:-$HOME/my-finances-upgrade-test}
PORT=${UPGRADE_PORT:-8181}
IMAGE_PREFIX=ghcr.io/hmcaio/my-finances
MARKER=.upgrade-test

usage() { echo "usage: $0 <from-tag> <to-tag> [--keep] | $0 --down" >&2; exit 2; }
die() { echo "upgrade-test: $*" >&2; exit 2; }
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
dc() { (cd "$DIR" && docker compose -p "$NAME" -f docker-compose.prod.yml "$@"); }

remove_stack() {
  [ -f "$DIR/$MARKER" ] || die "$DIR was not made by this script: nothing removed"
  # Without .env nothing was started, and Compose would refuse the file for its required keys.
  if [ -f "$DIR/.env" ]; then
    dc down -v --remove-orphans >/dev/null 2>&1 || die "'docker compose down' failed; $DIR kept"
  fi
  # The sidecar owns what is in the bind folder, so empty it from a container.
  MSYS_NO_PATHCONV=1 docker run --rm -v "$(native "$DIR")/backups:/b" --entrypoint sh \
    "$IMAGE_PREFIX-backup:$(cat "$DIR/$MARKER")" -c 'rm -rf /b/* /b/.[!.]*' >/dev/null 2>&1
  rm -rf "$DIR"
}

from=
to=
keep=0
for arg in "$@"; do
  case $arg in
    --keep) keep=1 ;;
    --down) [ $# -eq 1 ] || usage; remove_stack; echo "upgrade-test: removed"; exit 0 ;;
    -*) usage ;;
    *) if [ -z "$from" ]; then from=$arg; elif [ -z "$to" ]; then to=$arg; else usage; fi ;;
  esac
done
[ -n "$to" ] || usage
for tag in "$from" "$to"; do
  git rev-parse -q --verify "$tag^{commit}" >/dev/null || die "no tag '$tag' here (git fetch --tags)"
done
git cat-file -e "$from:scripts/seed/dev-seed.sql" 2>/dev/null || die "$from has no scripts/seed/dev-seed.sql"
[ ! -e "$DIR" ] || die "$DIR exists: run '$0 --down' first"
clash=$( {
  docker ps -a --format '{{.Names}}' | grep -E "^$NAME-"
  docker volume ls -q | grep -E "^$NAME[-_]"
} 2>/dev/null)
[ -z "$clash" ] || die "leftovers under $NAME, remove them first: $(echo "$clash" | tr '\n' ' ')"

passed=0
failed=0
check() { # check <name> <ok: 0|1> [detail]
  if [ "$2" -eq 0 ]; then passed=$((passed + 1)); printf 'PASS  %s%s\n' "$1" "${3:+  ($3)}"
  else failed=$((failed + 1)); printf 'FAIL  %s%s\n' "$1" "${3:+  ($3)}"; fi
}

mkdir -p "$DIR/backups" || die "cannot create $DIR"
chmod 700 "$DIR"
echo "$from" > "$DIR/$MARKER"
cleanup() {
  local rc=$?
  trap - EXIT
  if [ "$keep" = 1 ] && [ -f "$DIR/.env" ]; then
    echo "upgrade-test: stack kept in $DIR; remove it with: $0 --down"
  else
    remove_stack
  fi
  exit $rc
}
trap cleanup EXIT
trap 'exit 130' INT TERM

fail_with_logs() {
  echo "upgrade-test: $1" >&2
  for s in backend backup; do echo "--- last log lines: $s" >&2; dc logs --no-color --no-log-prefix --tail 20 "$s" >&2; done
  exit 1
}
up() { dc up -d --wait --wait-timeout 300 >"$DIR/up.log" 2>&1; }
rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
psql_value() { docker exec "$NAME-postgres-prod" psql -U myfinances -d myfinances -Atc "$1"; }
rows() { # one sorted INSERT per row, Flyway's own table left out
  docker exec "$NAME-postgres-prod" pg_dump -U myfinances -d myfinances --data-only --inserts \
    --exclude-table=flyway_schema_history | grep '^INSERT' | LC_ALL=C sort
}
per_table() { awk '{print $3}' "$1" | sort | uniq -c; }
log_starts() { docker exec "$NAME-backend-prod" grep -c 'Started MyFinancesApplication' /var/log/my-finances/backend.log 2>/dev/null; }

# --- Install <from-tag> -----------------------------------------------------------------------------
echo "upgrade-test: installing $from"
git show "$from:docker-compose.prod.yml" > "$DIR/docker-compose.prod.yml"
git show "$from:.env.example" > "$DIR/env.example.from"
: > "$DIR/rclone.conf" # otherwise Docker makes a root-owned directory for the mount
password=$(rand 8)
hash_line=$(AUTH_PASSWORD=$password MSYS_NO_PATHCONV=1 docker run --rm -e AUTH_PASSWORD --entrypoint java "$IMAGE_PREFIX-backend:$from" \
  -Dloader.main=com.chm.myfinances.infrastructure.auth.AuthHashGenerator \
  -cp app.jar org.springframework.boot.loader.launch.PropertiesLauncher 2>"$DIR/hash.err")
case $hash_line in
  "AUTH_PASSWORD_HASH='\$argon2id\$"*) ;;
  *) cat "$DIR/hash.err" >&2; die "no password hash from the $from backend image" ;;
esac
overrides='STACK_NAME|IMAGE_TAG|AUTH_USERNAME|AUTH_PASSWORD_HASH|POSTGRES_PASSWORD|FRONTEND_PORT|BIND_ADDR|BACKUP_DIR|BACKUP_AGE_RECIPIENT'
{
  grep -vE "^($overrides)=" "$DIR/env.example.from"
  echo "STACK_NAME=$NAME"
  echo "IMAGE_TAG=$from"
  echo "AUTH_USERNAME=check"
  echo "$hash_line"
  echo "POSTGRES_PASSWORD=$(rand 24)"
  echo "FRONTEND_PORT=$PORT"
  echo "BIND_ADDR=127.0.0.1"
  echo "BACKUP_DIR=$(native "$DIR")/backups"
  echo "BACKUP_AGE_RECIPIENT="
} > "$DIR/.env"
unset hash_line
printf 'url: http://localhost:%s\nusername: check\npassword: %s\n' "$PORT" "$password" > "$DIR/login.txt"

keygen() { dc run --rm --no-deps -T backup backup-keygen 2>/dev/null; }
key=$(keygen) || die "backup-keygen failed"
grep -o 'AGE-SECRET-KEY-1[0-9A-Z]*' <<< "$key" | head -n1 > "$DIR/age-key.txt"
recipient=$(grep -o 'age1[0-9a-z]*' <<< "$key" | head -n1)
unset key
[ -n "$recipient" ] || die "backup-keygen printed no age recipient"
chmod 644 "$DIR/age-key.txt" # the restore container reads it as another user
sed "s/^BACKUP_AGE_RECIPIENT=.*/BACKUP_AGE_RECIPIENT=$recipient/" "$DIR/.env" > "$DIR/.env.new" && mv "$DIR/.env.new" "$DIR/.env"

up || fail_with_logs "$from did not become healthy"
git show "$from:scripts/seed/dev-seed.sql" \
  | docker exec -i "$NAME-postgres-prod" psql -U myfinances -d myfinances -v ON_ERROR_STOP=1 -q >/dev/null \
  || die "loading the sample data failed"
# Restart so the old release does its start-up catch-up now, not mixed into the upgrade's changes.
dc restart backend >/dev/null 2>&1
up || fail_with_logs "$from did not come back after the restart"

rows > "$DIR/rows.from"
[ -s "$DIR/rows.from" ] || die "no data to compare"
schema_from=$(psql_value 'select max(installed_rank) from flyway_schema_history')
starts_from=$(log_starts)
[ "${starts_from:-0}" -gt 0 ] || die "$from wrote no log file, so the log check would prove nothing"

# --- Upgrade to <to-tag> ----------------------------------------------------------------------------
echo "upgrade-test: upgrading to $to"
git show "$to:docker-compose.prod.yml" > "$DIR/docker-compose.prod.yml"
git show "$to:.env.example" > "$DIR/env.example.to"
new_keys=$(comm -13 <(grep -o '^[A-Z_]*=' "$DIR/env.example.from" | sort -u) <(grep -o '^[A-Z_]*=' "$DIR/env.example.to" | sort -u) | tr -d '=' | tr '\n' ' ')
[ -z "$new_keys" ] || echo "note  new keys in .env.example, left unset (each needs its Upgrade: note): $new_keys"
sed "s/^IMAGE_TAG=.*/IMAGE_TAG=$to/" "$DIR/.env" > "$DIR/.env.new" && mv "$DIR/.env.new" "$DIR/.env"
dc pull -q >/dev/null 2>&1 || die "cannot pull the $to images"
up || fail_with_logs "$to did not become healthy on the $from data"
check "all services healthy on $to" 0

backup_file=$(find "$DIR/backups" -name '*.pre-upgrade.dump.age' | sort | tail -n 1)
dc logs --no-color --no-log-prefix backup > "$DIR/backup.log" 2>&1
grep -q 'decision: forced' "$DIR/backup.log" && [ -n "$backup_file" ]
check "forced pre-upgrade backup" $? "${backup_file##*/}"
taken=$(sed -n 's/.*myfinances-\([0-9]\{8\}T[0-9]\{6\}\)Z.*/\1/p' <<< "$backup_file")
started=$(docker inspect -f '{{.State.StartedAt}}' "$NAME-backend-prod" | tr -d ':-' | cut -c1-15)
[ -n "$taken" ] && [[ ! $taken > $started ]]
check "backup taken before the backend started" $? "backup $taken, backend $started"

schema_to=$(psql_value 'select max(installed_rank) from flyway_schema_history')
rows > "$DIR/rows.to"
lost=$(join -1 2 -2 2 <(per_table "$DIR/rows.from" | sort -k2) <(per_table "$DIR/rows.to" | sort -k2) -a 1 -e 0 -o 0,1.1,2.1 \
  | awk '$3 < $2 {printf "%s %d->%d ", $1, $2, $3}')
[ -z "$lost" ]
check "no table lost rows" $? "${lost:-schema $schema_from -> $schema_to}"
if [ "$schema_from" = "$schema_to" ]; then
  changed=$(comm -23 "$DIR/rows.from" "$DIR/rows.to" | awk '{print $3}' | sort | uniq -c | tr -s ' \n' ' ')
  [ -z "$changed" ]
  check "no row changed (no new migration)" $? "$changed"
else
  echo "note  new migrations: rows are only counted, check migrated values by hand"
fi

starts_to=$(log_starts)
[ "${starts_to:-0}" -gt "$starts_from" ]
check "$to writes the existing log file" $? "start lines $starts_from -> ${starts_to:-unreadable}"
dc logs --no-color --no-log-prefix backend > "$DIR/backend.log" 2>&1
errors=$(grep -cE ' ERROR |\|-ERROR|Permission denied' "$DIR/backend.log"; true)
[ "$errors" = 0 ]
check "backend console has no error or 'Permission denied'" $? "$errors lines"

if [ "$keep" = 1 ]; then
  [ -z "$backup_file" ] || cp "$backup_file" "$DIR/spare-pre-upgrade.dump.age"
  keygen | grep -o 'AGE-SECRET-KEY-1[0-9A-Z]*' | head -n1 > "$DIR/wrong-key.txt"
  chmod 644 "$DIR/wrong-key.txt"
  dc exec -T backup sh -c 'printf "not a backup" > /backups/corrupt.dump.age'
  cat > "$DIR/restore.sh" <<EOF
#!/usr/bin/env bash
# bash restore.sh <file in backups/> [age-key.txt | wrong-key.txt]
cd "\$(dirname "\$0")" || exit 1
file=\${1:?backup file name}
dc() { docker compose -p $NAME -f docker-compose.prod.yml "\$@"; }
dc stop backend frontend
MSYS_NO_PATHCONV=1 dc run --rm --no-deps -v "$(native "$DIR")/\${2:-age-key.txt}:/run/secrets/age-key.txt:ro" \\
  -e AGE_KEY_FILE=/run/secrets/age-key.txt backup restore.sh "\$file" --yes
echo "restore exit=\$?"
dc start backend frontend
EOF
  echo
  echo "Manual checks, from $DIR (login in login.txt; a 'backups only on this machine' banner is expected):"
  echo "  bash restore.sh ${backup_file##*/} wrong-key.txt   # must fail"
  echo "  bash restore.sh corrupt.dump.age                   # must fail"
  echo "  bash restore.sh ${backup_file##*/}                 # must bring back what you deleted"
  echo "  (spare copy if retention prunes it: spare-pre-upgrade.dump.age)"
fi

echo
echo "upgrade-test: $from -> $to: $passed passed, $failed failed"
[ "$failed" -eq 0 ]
