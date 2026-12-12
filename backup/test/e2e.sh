#!/usr/bin/env bash
# e2e.sh — scripted Docker end-to-end test for the F018 backup sidecar (spec "Testing/End-to-end",
# plan.md Phase 2). Builds the real backup image, seeds a throwaway Postgres, takes a real
# encrypted backup, restores it into a second fresh Postgres, and compares row counts and
# flyway_schema_history. Also proves a wrong key fails cleanly (nothing touched), that the
# pre-restore safety dump is written, and that local retention actually prunes against the real
# image's tools (not just prune.sh's own logic in isolation - see that check's own comment for
# why this needed its own regression test). Last: the sidecar stops on SIGTERM, no plaintext dump
# ever sits in the backup folder, and how a failed upgrade backup is retried (#387). Run from the
# repo root:
#
#   bash backup/test/e2e.sh
#
# Needs Docker. Builds and removes its own network/containers/image; safe to re-run.

set -uo pipefail

# On Git Bash for Windows, the default path-conversion heuristic mangles the container-side half
# of a `-v host:container` bind mount (e.g. turning the literal in-container path "/backups" into
# a host path under the Git installation directory) - this disables that heuristic. It is unset/
# irrelevant on Linux (CI), where the Docker CLI needs no such translation to begin with.
export MSYS_NO_PATHCONV=1

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"
NETWORK="myfinances-backup-e2e-test"
SRC_PG="myfinances-backup-e2e-test-src"
DST_PG="myfinances-backup-e2e-test-dst"
LATE_PG="myfinances-backup-e2e-test-late-pg"
LATE_BACKUP="myfinances-backup-e2e-test-late-backup"
IMAGE="myfinances-backup-e2e-test:latest"
# The postgres image declares VOLUME for its data directory (/var/lib/postgresql since 18, not
# .../data), so a container started without an explicit data mount gets an anonymous volume that outlives `docker rm -f` (only `-v` removes it).
# The throwaway Postgres containers keep that directory on a tmpfs instead: no volume is ever
# created, even if this script is killed before its cleanup trap runs; cleanup also uses `rm -fv`.
PG_DATA=/var/lib/postgresql
# Deliberately not a bare `mktemp -d`: under some shells on Windows that resolves under the Git
# installation's own internal /tmp, which Docker Desktop's file sharing does not see - a bind
# mount against it silently mounts an empty directory instead of erroring. A path under the repo
# checkout is always on a real, shareable drive.
WORKDIR="$REPO_ROOT/backup/.e2e-tmp-$$"
rm -rf "$WORKDIR"
BACKUPS_DIR="$WORKDIR/backups"
mkdir -p "$BACKUPS_DIR"

FAILED=0
fail() {
  echo "E2E FAIL: $*" >&2
  FAILED=1
}
pass() {
  echo "E2E ok: $*"
}

cleanup() {
  docker rm -fv "$SRC_PG" "$DST_PG" "$LATE_PG" "$LATE_BACKUP" "$NETWORK-killed" "$NETWORK-sidecar" >/dev/null 2>&1
  docker network rm "$NETWORK" >/dev/null 2>&1
  [ -n "${E2E_KEEP_WORKDIR:-}" ] || rm -rf "$WORKDIR"
}
trap cleanup EXIT

wait_ready() {
  local container=$1
  # pg_isready alone can report ready during the brief window of the official image's own
  # internal restart (init scripts run, then Postgres restarts once) - wait for an actual query
  # to succeed, which can't happen during that restart.
  for _ in $(seq 1 60); do
    docker exec "$container" psql -U myfinances -d myfinances -tAc "select 1" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

echo "== building backup image =="
docker build --build-arg BUILD_ID=e2e-test -t "$IMAGE" -f backup/Dockerfile backup || {
  fail "image build"
  exit 1
}

echo "== generating a throwaway age keypair =="
KEYGEN_OUT=$(docker run --rm "$IMAGE" backup-keygen)
RECIPIENT=$(printf '%s\n' "$KEYGEN_OUT" | grep -o 'age1[0-9a-z]*' | head -n1)
PRIVATE_KEY=$(printf '%s\n' "$KEYGEN_OUT" | grep -o 'AGE-SECRET-KEY-[0-9A-Z]*' | head -n1)
[ -n "$RECIPIENT" ] && [ -n "$PRIVATE_KEY" ] || {
  fail "could not parse a keypair out of backup-keygen's output"
  exit 1
}
printf '%s' "$PRIVATE_KEY" >"$WORKDIR/age-key.txt"

echo "== generating a second, unrelated keypair (for the wrong-key case) =="
WRONG_KEYGEN_OUT=$(docker run --rm "$IMAGE" backup-keygen)
WRONG_PRIVATE_KEY=$(printf '%s\n' "$WRONG_KEYGEN_OUT" | grep -o 'AGE-SECRET-KEY-[0-9A-Z]*' | head -n1)
printf '%s' "$WRONG_PRIVATE_KEY" >"$WORKDIR/wrong-age-key.txt"

docker network create "$NETWORK" >/dev/null

echo "== starting + seeding the source Postgres =="
docker rm -fv "$SRC_PG" >/dev/null 2>&1
docker run -d --name "$SRC_PG" --network "$NETWORK" --tmpfs "$PG_DATA" \
  -e POSTGRES_DB=myfinances -e POSTGRES_USER=myfinances -e POSTGRES_PASSWORD=myfinances \
  postgres:18.6-alpine >/dev/null
wait_ready "$SRC_PG" || {
  fail "source Postgres never became ready"
  exit 1
}
docker exec "$SRC_PG" psql -U myfinances -d myfinances -v ON_ERROR_STOP=1 -c "
  CREATE TABLE flyway_schema_history (installed_rank int, version text, installed_on timestamp default now());
  INSERT INTO flyway_schema_history (installed_rank, version) VALUES (1,'1'), (2,'2'), (3,'3');
  CREATE TABLE widgets (id serial primary key, name text);
  INSERT INTO widgets (name) SELECT 'widget-' || g FROM generate_series(1,37) g;
" >/dev/null

SRC_WIDGETS=$(docker exec "$SRC_PG" psql -U myfinances -d myfinances -tAc "select count(*) from widgets;")
SRC_FLYWAY=$(docker exec "$SRC_PG" psql -U myfinances -d myfinances -tAc "select count(*) from flyway_schema_history;")

echo "== running backup.sh against the source Postgres =="
docker run --rm \
  --network "$NETWORK" \
  -e PGHOST="$SRC_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
  -e BACKUP_AGE_RECIPIENT="$RECIPIENT" -e IMAGE_TAG=e2e-test \
  -v "$BACKUPS_DIR:/backups" \
  "$IMAGE" backup.sh || fail "backup.sh exited non-zero"

BACKUP_FILE=$(find "$BACKUPS_DIR" -maxdepth 1 -name 'myfinances-*.dump.age' ! -name '*.pre-upgrade.*' | head -n1)
[ -n "$BACKUP_FILE" ] && pass "backup file written ($BACKUP_FILE)" || fail "no backup file was written"

if [ -f "$BACKUPS_DIR/status.json" ]; then
  LAST_ERROR=$(docker run --rm -v "$BACKUPS_DIR:/backups" "$IMAGE" jq -r '.lastError' /backups/status.json 2>/dev/null)
  if [ "$LAST_ERROR" = "null" ]; then
    pass "status.json reports no error"
  else
    fail "status.json reports lastError=$LAST_ERROR"
  fi
else
  fail "status.json was not written"
fi

echo "== starting the destination (fresh) Postgres =="
docker rm -fv "$DST_PG" >/dev/null 2>&1
docker run -d --name "$DST_PG" --network "$NETWORK" --tmpfs "$PG_DATA" \
  -e POSTGRES_DB=myfinances -e POSTGRES_USER=myfinances -e POSTGRES_PASSWORD=myfinances \
  postgres:18.6-alpine >/dev/null
wait_ready "$DST_PG" || {
  fail "destination Postgres never became ready"
  exit 1
}

echo "== wrong-key restore must fail cleanly, nothing touched =="
BACKUP_NAME=$(basename "$BACKUP_FILE")
WRONG_KEY_OUTPUT=$(docker run --rm \
  --network "$NETWORK" \
  -e PGHOST="$DST_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt \
  -v "$BACKUPS_DIR:/backups" \
  -v "$WORKDIR/wrong-age-key.txt:/run/secrets/age-key.txt:ro" \
  "$IMAGE" restore.sh "$BACKUP_NAME" --yes 2>&1)
WRONG_KEY_STATUS=$?
if [ "$WRONG_KEY_STATUS" -ne 0 ] && printf '%s' "$WRONG_KEY_OUTPUT" | grep -q "Nothing was touched"; then
  pass "wrong key fails cleanly before touching the database"
else
  fail "wrong key did not fail the way it should have: $WRONG_KEY_OUTPUT"
fi
DST_TABLE_COUNT_AFTER_WRONG_KEY=$(docker exec "$DST_PG" psql -U myfinances -d myfinances -tAc \
  "select count(*) from information_schema.tables where table_schema='public';")
[ "$DST_TABLE_COUNT_AFTER_WRONG_KEY" -eq 0 ] && pass "destination still has no tables after the wrong-key attempt" ||
  fail "destination unexpectedly has tables after a failed wrong-key restore"

echo "== restoring with the correct key =="
docker run --rm \
  --network "$NETWORK" \
  -e PGHOST="$DST_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt -e BACKUP_AGE_RECIPIENT="$RECIPIENT" \
  -v "$BACKUPS_DIR:/backups" \
  -v "$WORKDIR/age-key.txt:/run/secrets/age-key.txt:ro" \
  "$IMAGE" restore.sh "$BACKUP_NAME" --yes || fail "restore.sh (correct key) exited non-zero"

DST_WIDGETS=$(docker exec "$DST_PG" psql -U myfinances -d myfinances -tAc "select count(*) from widgets;")
DST_FLYWAY=$(docker exec "$DST_PG" psql -U myfinances -d myfinances -tAc "select count(*) from flyway_schema_history;")

[ "$SRC_WIDGETS" = "$DST_WIDGETS" ] && pass "widgets row count matches ($DST_WIDGETS)" ||
  fail "widgets row count mismatch: source=$SRC_WIDGETS destination=$DST_WIDGETS"
[ "$SRC_FLYWAY" = "$DST_FLYWAY" ] && pass "flyway_schema_history row count matches ($DST_FLYWAY)" ||
  fail "flyway_schema_history row count mismatch: source=$SRC_FLYWAY destination=$DST_FLYWAY"

SAFETY_DUMP=$(find "$BACKUPS_DIR" -maxdepth 1 -name 'pre-restore-*' | head -n1)
[ -n "$SAFETY_DUMP" ] && pass "pre-restore safety dump exists ($(basename "$SAFETY_DUMP"))" ||
  fail "no pre-restore safety dump was written"

# Regression test for a real bug this feature shipped with: Alpine's default `find` applet
# (busybox) has no -printf option at all, so backup.sh's local-prune listing (find ... -printf
# '%f\n' | prune.sh) silently returned zero lines on every run - local backups piled up unbounded
# while the rclone remote (listed via `rclone lsf`, which doesn't go through this `find` call)
# pruned correctly, exposing the mismatch in production before it was caught here. prune.sh's own
# bats suite already proves the GFS/pre-upgrade/foreign-file *logic* exhaustively in isolation
# (a pure function over a given file list) - what that suite structurally cannot catch is the
# real image's `find` failing to produce that file list in the first place. This runs backup.sh
# for real, against the actual built image, with a same-day decoy that MUST be pruned and a
# foreign file that must not be touched - the minimal case that would have caught the regression.
echo "== local retention prunes correctly against the real image's find (not just prune.sh in isolation) =="
RETENTION_DIR="$WORKDIR/retention-backups"
mkdir -p "$RETENTION_DIR"
SAME_DAY_DECOY="myfinances-$(date -u +%Y%m%d)T000001Z.dump.age"
FOREIGN_FILE="notes.txt"
touch "$RETENTION_DIR/$SAME_DAY_DECOY" "$RETENTION_DIR/$FOREIGN_FILE"

docker run --rm \
  --network "$NETWORK" \
  -e PGHOST="$SRC_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
  -e BACKUP_AGE_RECIPIENT="$RECIPIENT" -e IMAGE_TAG=e2e-test \
  -v "$RETENTION_DIR:/backups" \
  "$IMAGE" backup.sh || fail "retention test: backup.sh exited non-zero"

[ -f "$RETENTION_DIR/$SAME_DAY_DECOY" ] &&
  fail "retention: same-day decoy was not pruned (local find/prune.sh plumbing is broken again)" ||
  pass "retention: older same-day decoy correctly pruned, newest kept"
[ -f "$RETENTION_DIR/$FOREIGN_FILE" ] && pass "retention: foreign file left untouched" ||
  fail "retention: foreign file was wrongly deleted"

# A mount type cannot show whether a folder is synced, so off-site is the operator's declaration
# (issue #314), recorded only for a bind target. BACKUP_DIR is just the value backup.sh labels from.
echo "== status.json records the off-site declaration for a bind target only =="
OFFSITE_DIR="$WORKDIR/offsite-backups"
mkdir -p "$OFFSITE_DIR"
# check_offsite <BACKUP_DIR> <BACKUP_DIR_IS_OFFSITE> <expected "targetType offsiteDeclared">
check_offsite() {
  local got
  got=$(docker run --rm \
    --network "$NETWORK" \
    -e PGHOST="$SRC_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
    -e BACKUP_AGE_RECIPIENT="$RECIPIENT" -e IMAGE_TAG=e2e-test \
    -e BACKUP_DIR="$1" -e BACKUP_DIR_IS_OFFSITE="$2" \
    -v "$OFFSITE_DIR:/backups" --entrypoint bash "$IMAGE" -c \
    'backup.sh >/dev/null; jq -r "\"\(.targetType) \(.offsiteDeclared)\"" /backups/status.json')
  [ "$got" = "$3" ] && pass "off-site: BACKUP_DIR='$1' IS_OFFSITE='$2' gives '$3'" ||
    fail "off-site: BACKUP_DIR='$1' IS_OFFSITE='$2' gave '$got', expected '$3'"
}
check_offsite /srv/backups 1 "bind true"
check_offsite /srv/backups "" "bind false"
check_offsite "" 1 "volume false"

# Volatile storage (issue #239): after a Docker Desktop restart a bind mount can come up as an
# in-memory directory, and the sidecar used to back up into it and report success. A `--tmpfs`
# /backups is the same thing in a container of its own. These runs need no Postgres data of their
# own: backup.sh refuses before pg_dump, and the entrypoint checks before anything else.
echo "== backup.sh refuses a tmpfs /backups =="
PG_ENV=(--network "$NETWORK" -e PGHOST="$SRC_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances
  -e PGPASSWORD=myfinances -e BACKUP_AGE_RECIPIENT="$RECIPIENT" -e IMAGE_TAG=e2e-test)
VOLATILE_OUT=$(docker run --rm "${PG_ENV[@]}" --tmpfs /backups --entrypoint bash "$IMAGE" -c \
  'backup.sh; echo "rc=$?"; echo "dumps=$(find /backups -name "myfinances-*.dump.age" | wc -l)"; echo "lastError=$(jq -r .lastError /backups/status.json)"' 2>&1)
grep -q '^rc=1$' <<<"$VOLATILE_OUT" && pass "volatile: backup.sh exits non-zero on a tmpfs /backups" ||
  fail "volatile: backup.sh did not refuse a tmpfs /backups: $VOLATILE_OUT"
grep -q '^dumps=0$' <<<"$VOLATILE_OUT" && pass "volatile: no dump was written into the tmpfs" ||
  fail "volatile: a dump was written into the tmpfs"
grep -q '^lastError=storage_not_persistent$' <<<"$VOLATILE_OUT" && pass "volatile: status.json says storage_not_persistent" ||
  fail "volatile: status.json lacks lastError storage_not_persistent: $VOLATILE_OUT"

# Both runs below start the entrypoint detached and wait on it with bounded calls: a plain
# `timeout docker run` cannot stop it (the client forwards SIGTERM to a PID 1 that ignores it), so an
# entrypoint that never exits would hang the whole test instead of failing a check.
echo "== the entrypoint exits inside the grace window so the restart policy can retry =="
GRACE_NAME="$NETWORK-grace"
docker rm -fv "$GRACE_NAME" >/dev/null 2>&1
docker run -d --name "$GRACE_NAME" "${PG_ENV[@]}" -e BACKUP_STORAGE_GRACE_SECONDS=300 --tmpfs /backups \
  "$IMAGE" entrypoint.sh >/dev/null
GRACE_RC=$(timeout -k 5 60 docker wait "$GRACE_NAME" 2>/dev/null || echo "never exited")
GRACE_OUT=$(docker logs "$GRACE_NAME" 2>&1)
docker rm -fv "$GRACE_NAME" >/dev/null 2>&1
[ "$GRACE_RC" = "1" ] && pass "volatile: entrypoint.sh exits 1 inside the grace window" ||
  fail "volatile: entrypoint.sh exit status inside the grace window: $GRACE_RC: $GRACE_OUT"
grep -q 'restart policy' <<<"$GRACE_OUT" && pass "volatile: the exit says why" ||
  fail "volatile: the grace-window exit does not explain itself: $GRACE_OUT"

echo "== past the grace window the sidecar starts anyway but takes no backup =="
DEGRADED_NAME="$NETWORK-degraded"
docker rm -fv "$DEGRADED_NAME" >/dev/null 2>&1
docker run -d --name "$DEGRADED_NAME" "${PG_ENV[@]}" -e BACKUP_STORAGE_GRACE_SECONDS=0 --tmpfs /backups \
  "$IMAGE" entrypoint.sh >/dev/null
for _ in $(seq 1 40); do
  docker logs "$DEGRADED_NAME" 2>&1 | grep -q '\[entrypoint.sh\] ready' && break
  [ "$(docker inspect -f '{{.State.Running}}' "$DEGRADED_NAME" 2>/dev/null)" = "true" ] || break
  sleep 1
done
DEGRADED_OUT=$(docker logs "$DEGRADED_NAME" 2>&1)
docker rm -fv "$DEGRADED_NAME" >/dev/null 2>&1
grep -q '\[entrypoint.sh\] ready' <<<"$DEGRADED_OUT" && pass "volatile: the sidecar still becomes ready, so the app is never kept down" ||
  fail "volatile: the sidecar did not become ready past the grace window: $DEGRADED_OUT"
grep -q 'failed: storage_not_persistent' <<<"$DEGRADED_OUT" && pass "volatile: it refuses to back up" ||
  fail "volatile: no refusal was logged past the grace window: $DEGRADED_OUT"
grep -q 'wrote myfinances-' <<<"$DEGRADED_OUT" &&
  fail "volatile: it wrote a backup into the tmpfs" || pass "volatile: it wrote no backup"

# Issue #313: a restart-policy restart ignores depends_on, so the sidecar can start first.
echo "== the start-time backup waits for a Postgres that starts after the sidecar =="
LATE_DIR="$WORKDIR/late-backups"
mkdir -p "$LATE_DIR"
# The entrypoint chowns /backups to BACKUP_UID: use ours so cleanup can still delete it.
docker run -d --name "$LATE_BACKUP" --network "$NETWORK" \
  -e PGHOST="$LATE_PG" -e PGPORT=5432 -e PGDATABASE=myfinances -e PGUSER=myfinances -e PGPASSWORD=myfinances \
  -e BACKUP_AGE_RECIPIENT="$RECIPIENT" -e IMAGE_TAG=e2e-test \
  -e BACKUP_UID="$(id -u)" -e BACKUP_GID="$(id -g)" \
  -v "$LATE_DIR:/backups" \
  "$IMAGE" entrypoint.sh >/dev/null
sleep 5
docker run -d --name "$LATE_PG" --network "$NETWORK" --tmpfs "$PG_DATA" \
  -e POSTGRES_DB=myfinances -e POSTGRES_USER=myfinances -e POSTGRES_PASSWORD=myfinances \
  postgres:18.6-alpine >/dev/null
for _ in $(seq 1 90); do
  docker logs "$LATE_BACKUP" 2>&1 | grep -q '\[entrypoint.sh\] ready' && break
  sleep 1
done
LATE_OUT=$(docker logs "$LATE_BACKUP" 2>&1)
LATE_ERROR=$(docker exec "$LATE_BACKUP" jq -r .lastError /backups/status.json 2>/dev/null)
[ -n "$(find "$LATE_DIR" -maxdepth 1 -name 'myfinances-*.dump.age')" ] &&
  pass "late postgres: the start-time check wrote a backup" ||
  fail "late postgres: no backup was written: $LATE_OUT"
[ "$LATE_ERROR" = "null" ] && pass "late postgres: status.json reports no error" ||
  fail "late postgres: status.json lastError=$LATE_ERROR: $LATE_OUT"

# Issue #387: the sidecar is PID 1, which ignores a SIGTERM it does not trap.
echo "== an idle sidecar stops on SIGTERM, well inside the grace period =="
STOP_FROM=$SECONDS
docker stop -t 30 "$LATE_BACKUP" >/dev/null
STOP_TOOK=$((SECONDS - STOP_FROM))
STOP_RC=$(docker inspect -f '{{.State.ExitCode}}' "$LATE_BACKUP")
{ [ "$STOP_TOOK" -lt 10 ] && [ "$STOP_RC" = "0" ]; } && pass "stop: exit 0 after ${STOP_TOOK}s" ||
  fail "stop: exit $STOP_RC after ${STOP_TOOK}s"

# Issue #387: the backup folder may be synced off the machine, so no plaintext dump may exist in it,
# not even for the moment a SIGKILL or power loss would freeze. An `age` that hangs while encrypting
# freezes that moment.
echo "== no unencrypted dump in the backup folder, even when killed mid-run =="
SLOW_AGE="$WORKDIR/slow-age"
printf '%s\n' '#!/bin/sh' \
  'for arg in "$@"; do [ "$arg" = "-d" ] && exec /usr/bin/age "$@"; done' \
  'touch /tmp/encrypting' \
  'exec sleep 300' >"$SLOW_AGE"
chmod 755 "$SLOW_AGE"
# Files in a folder that start like a pg_dump custom-format archive.
plaintext_dumps() {
  find "$1" -type f -exec sh -c '[ "$(head -c 5 "$1")" = PGDMP ]' _ {} \; -print
}
KILL_NAME="$NETWORK-killed"
# kill_while_encrypting <label> <backups dir> <command...>
kill_while_encrypting() {
  local label=$1 dir=$2 reached=0 found
  shift 2
  docker rm -fv "$KILL_NAME" >/dev/null 2>&1
  docker run -d --name "$KILL_NAME" "${PG_ENV[@]}" -e AGE_KEY_FILE=/run/secrets/age-key.txt \
    -v "$WORKDIR/age-key.txt:/run/secrets/age-key.txt:ro" -v "$SLOW_AGE:/usr/local/bin/age:ro" \
    -v "$dir:/backups" "$IMAGE" "$@" >/dev/null
  for _ in $(seq 1 60); do
    docker exec "$KILL_NAME" test -f /tmp/encrypting 2>/dev/null && reached=1 && break
    sleep 1
  done
  sleep 3
  [ "$reached" = 1 ] || fail "$label: never reached encryption: $(docker logs "$KILL_NAME" 2>&1)"
  found=$(plaintext_dumps "$dir")
  [ -z "$found" ] && pass "$label: no plaintext dump while running" || fail "$label: plaintext while running: $found"
  docker kill "$KILL_NAME" >/dev/null
  docker rm -fv "$KILL_NAME" >/dev/null 2>&1
  found=$(plaintext_dumps "$dir")
  [ -z "$found" ] && pass "$label: no plaintext dump left after SIGKILL" || fail "$label: plaintext left: $found"
}
KILL_DIR="$WORKDIR/killed-backups"
mkdir -p "$KILL_DIR"
kill_while_encrypting "backup.sh" "$KILL_DIR" backup.sh
cp "$BACKUP_FILE" "$KILL_DIR/$BACKUP_NAME"
kill_while_encrypting "restore.sh" "$KILL_DIR" restore.sh "$BACKUP_NAME" --yes

echo "== restore.sh without a recipient still encrypts its safety dump, to the key it was given =="
NORCPT_DIR="$WORKDIR/no-recipient-backups"
mkdir -p "$NORCPT_DIR"
cp "$BACKUP_FILE" "$NORCPT_DIR/$BACKUP_NAME"
docker run --rm "${PG_ENV[@]}" -e PGHOST="$DST_PG" -e BACKUP_AGE_RECIPIENT= \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt -v "$WORKDIR/age-key.txt:/run/secrets/age-key.txt:ro" \
  -v "$NORCPT_DIR:/backups" "$IMAGE" restore.sh "$BACKUP_NAME" --yes >/dev/null 2>&1 ||
  fail "no recipient: restore.sh exited non-zero"
[ -z "$(plaintext_dumps "$NORCPT_DIR")" ] && pass "no recipient: no plaintext safety dump" ||
  fail "no recipient: plaintext safety dump: $(plaintext_dumps "$NORCPT_DIR")"
docker run --rm -v "$NORCPT_DIR:/backups" -v "$WORKDIR/age-key.txt:/run/secrets/age-key.txt:ro" "$IMAGE" \
  bash -c 'set -o pipefail; age -d -i /run/secrets/age-key.txt /backups/pre-restore-*.dump.age | pg_restore --list >/dev/null' &&
  pass "no recipient: the safety dump decrypts with the restore key" ||
  fail "no recipient: the safety dump cannot be decrypted and listed"

echo "== a failed dump or encryption leaves no file behind and says which step failed =="
# check_failure <expected lastError> <env assignment that breaks the step>
check_failure() {
  local dir="$WORKDIR/failure-$1" got
  mkdir -p "$dir"
  got=$(docker run --rm "${PG_ENV[@]}" -e "$2" -v "$dir:/backups" "$IMAGE" bash -c \
    'backup.sh >/dev/null; echo "rc=$? $(jq -r .lastError /backups/status.json) $(find /backups -name "*.dump*" | wc -l)"')
  [ "$got" = "rc=1 $1 0" ] && pass "failure: $1, no file left" || fail "failure: expected 'rc=1 $1 0', got '$got'"
}
check_failure dump_failed PGDATABASE=no_such_database
check_failure encrypt_failed BACKUP_AGE_RECIPIENT=not-a-recipient
# Without a recipient the marker keeps the build id, so the retry is not "forced" and pre-upgrade.
NO_RECIPIENT_DECISION=$(docker run --rm "${PG_ENV[@]}" -e BACKUP_AGE_RECIPIENT= -v "$WORKDIR/failure-dump_failed:/backups" \
  "$IMAGE" bash -c 'backup.sh --pre-upgrade >/dev/null; decide.sh e2e-test 20 "$(date -u +%FT%TZ)" </backups/status.json')
[ "$NO_RECIPIENT_DECISION" = stale ] && pass "failure: missing recipient is retried as stale" ||
  fail "failure: missing recipient gives '$NO_RECIPIENT_DECISION', expected stale"

# Issue #387: a failed pre-upgrade backup is retried, but by then the migration has run. The retry
# is named post-upgrade and must not cost the copy taken before it.
echo "== a failed upgrade backup is retried without removing the pre-migration copy =="
SIDE_NAME="$NETWORK-sidecar"
# start_sidecar <backups dir> <extra docker run args...>: one container start, up to "ready".
start_sidecar() {
  local dir=$1
  shift
  docker rm -fv "$SIDE_NAME" >/dev/null 2>&1
  docker run -d --name "$SIDE_NAME" "${PG_ENV[@]}" -e BACKUP_UID="$(id -u)" -e BACKUP_GID="$(id -g)" \
    -v "$dir:/backups" "$@" >/dev/null
  for _ in $(seq 1 60); do
    docker logs "$SIDE_NAME" 2>&1 | grep -q '\[entrypoint.sh\] ready' && break
    sleep 1
  done
  SIDE_OUT=$(docker logs "$SIDE_NAME" 2>&1)
  docker rm -fv "$SIDE_NAME" >/dev/null 2>&1
}
# A folder as the previous release leaves it: a fresh success of another build.
previous_release_folder() {
  mkdir -p "$1"
  printf '{"buildId":"previous-build","lastSuccessAt":"%s","lastError":null}' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    >"$1/status.json"
}
count_matching() { find "$1" -maxdepth 1 -name "$2" | wc -l | tr -d '[:space:]'; }
SAME_DAY_COPY="myfinances-$(date -u +%Y%m%d)T000001Z.dump.age"

FAILED_DIR="$WORKDIR/upgrade-dump-failed"
previous_release_folder "$FAILED_DIR"
touch "$FAILED_DIR/$SAME_DAY_COPY"
start_sidecar "$FAILED_DIR" -e PGDATABASE=no_such_database "$IMAGE" entrypoint.sh
grep -q 'failed: dump_failed' <<<"$SIDE_OUT" || fail "upgrade retry: the first attempt was meant to fail: $SIDE_OUT"
start_sidecar "$FAILED_DIR" "$IMAGE" entrypoint.sh
[ "$(count_matching "$FAILED_DIR" '*.post-upgrade.dump.age')" = 1 ] && pass "upgrade retry: retried, named post-upgrade" ||
  fail "upgrade retry: no post-upgrade backup: $SIDE_OUT"
[ "$(count_matching "$FAILED_DIR" '*.pre-upgrade.dump.age')" = 0 ] && pass "upgrade retry: not named pre-upgrade" ||
  fail "upgrade retry: a retry was named pre-upgrade"
[ -f "$FAILED_DIR/$SAME_DAY_COPY" ] && pass "upgrade retry: the same-day pre-migration copy is kept" ||
  fail "upgrade retry: the pre-migration copy was removed: $SIDE_OUT"
sleep 1 # a second backup within the same second would reuse the name's timestamp
docker run --rm "${PG_ENV[@]}" -v "$FAILED_DIR:/backups" "$IMAGE" backup.sh >/dev/null ||
  fail "upgrade retry: the backup after the retry failed"
[ "$(count_matching "$FAILED_DIR" 'myfinances-????????T??????Z.dump.age')" = 1 ] &&
  [ "$(count_matching "$FAILED_DIR" '*.post-upgrade.dump.age')" = 0 ] &&
  pass "upgrade retry: the next backup is an ordinary one again" ||
  fail "upgrade retry: expected one ordinary file: $(ls "$FAILED_DIR")"

PUSH_DIR="$WORKDIR/upgrade-push-failed"
previous_release_folder "$PUSH_DIR"
start_sidecar "$PUSH_DIR" -e BACKUP_RCLONE_REMOTE=no-such-remote:e2e "$IMAGE" entrypoint.sh
PRE_FILE=$(find "$PUSH_DIR" -maxdepth 1 -name '*.pre-upgrade.dump.age' | head -n1)
{ grep -q 'remote_push_failed' <<<"$SIDE_OUT" && [ -n "$PRE_FILE" ]; } ||
  fail "push failed: expected a local pre-upgrade file and a failed push: $SIDE_OUT"
sleep 1
start_sidecar "$PUSH_DIR" "$IMAGE" entrypoint.sh
{ [ -f "$PRE_FILE" ] && [ "$(count_matching "$PUSH_DIR" '*.post-upgrade.dump.age')" = 1 ]; } &&
  pass "push failed: retried as post-upgrade, the pre-upgrade file is kept" ||
  fail "push failed: $(ls "$PUSH_DIR"): $SIDE_OUT"

# Issue #406: operations.md tells the operator to chmod 600 rclone.conf. The sidecar reads it as
# BACKUP_UID through a read-only bind mount, so 600 works only when that uid owns the file. A
# `local` remote exercises the real rclone push without credentials.
echo "== rclone.conf at mode 600: readable by BACKUP_UID, not by another owner =="
# rclone_conf_run <owner uid>: one sidecar start with a 600 rclone.conf owned by that uid. Sets
# RCLONE_SEEN (mode and owner as the container sees the file) and RCLONE_PUSHED (files on the remote).
rclone_conf_run() {
  local dir="$WORKDIR/rclone-600-$1"
  mkdir -p "$dir/remote" "$dir/backups"
  printf '[loc]\ntype = local\n' >"$dir/rclone.conf"
  chmod 600 "$dir/rclone.conf"
  [ "$1" = "$(id -u)" ] || docker run --rm -v "$dir:/d" "$IMAGE" chown "$1" /d/rclone.conf
  previous_release_folder "$dir/backups"
  RCLONE_SEEN=$(docker run --rm -v "$dir/rclone.conf:/c:ro" "$IMAGE" stat -c '%a %u' /c)
  start_sidecar "$dir/backups" -v "$dir/rclone.conf:/etc/rclone/rclone.conf:ro" -v "$dir/remote:/remote" \
    -e RCLONE_CONFIG=/etc/rclone/rclone.conf -e BACKUP_RCLONE_REMOTE=loc:/remote "$IMAGE" entrypoint.sh
  RCLONE_PUSHED=$(find "$dir/remote" -maxdepth 1 -name 'myfinances-*.dump.age' | wc -l | tr -d '[:space:]')
}
rclone_conf_run "$(id -u)"
if [ "$RCLONE_SEEN" = "600 $(id -u)" ]; then
  { [ "$RCLONE_PUSHED" = 1 ] && ! grep -q 'remote_push_failed' <<<"$SIDE_OUT"; } &&
    pass "rclone.conf 600, owned by BACKUP_UID: the push to the remote succeeds" ||
    fail "rclone.conf 600, owned by BACKUP_UID: push failed ($RCLONE_PUSHED on the remote): $SIDE_OUT"
  rclone_conf_run 4242
  if [ "$RCLONE_SEEN" = "600 4242" ]; then
    { [ "$RCLONE_PUSHED" = 0 ] && grep -q 'remote_push_failed' <<<"$SIDE_OUT"; } &&
      pass "rclone.conf 600, owned by another uid: the push fails (the owner must be BACKUP_UID)" ||
      fail "rclone.conf 600, other owner: expected a failed push ($RCLONE_PUSHED on the remote): $SIDE_OUT"
  else
    echo "E2E skip: this Docker host does not keep a file's owner through a bind mount ($RCLONE_SEEN)"
  fi
else
  echo "E2E skip: this Docker host does not keep mode 600 through a bind mount ($RCLONE_SEEN)"
fi

# Once the container has been healthy the backend has been let through, so an upgrade backup that
# status.json never recorded (a full disk) can no longer be retried as pre-upgrade.
echo "== a still-forced backup after the container was ready is not pre-upgrade =="
READY_DIR="$WORKDIR/upgrade-already-ready"
previous_release_folder "$READY_DIR"
start_sidecar "$READY_DIR" --entrypoint bash "$IMAGE" -c \
  "gosu $(id -u):$(id -g) touch /tmp/backup-healthcheck-ready; exec entrypoint.sh"
{ [ "$(count_matching "$READY_DIR" '*.post-upgrade.dump.age')" = 1 ] &&
  [ "$(count_matching "$READY_DIR" '*.pre-upgrade.dump.age')" = 0 ]; } &&
  pass "ready once: named post-upgrade" || fail "ready once: $(ls "$READY_DIR"): $SIDE_OUT"

if [ "$FAILED" -eq 0 ]; then
  echo "E2E: all checks passed"
  exit 0
else
  echo "E2E: one or more checks failed" >&2
  exit 1
fi
