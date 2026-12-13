# Operations

Running the published images, the shared login, reaching the app from other devices, backups and restore, and troubleshooting. This is the operator's manual; the project overview and the dev quick start are in the [root README](../README.md).

- [Running the published images (production)](#running-the-published-images-production), including [Upgrading](#upgrading) and [Rolling back](#rolling-back)
- [Login](#login), and [Reaching the app from other devices](#reaching-the-app-from-other-devices)
- [Backups](#backups): setup, taking one now, restoring (also onto a new machine)
- [Troubleshooting](#troubleshooting): health, logs, disk, the login pause, turning `rclone` on later

## Running the published images (production)

To run a release rather than develop on it you need only Docker with Compose and a POSIX shell (Linux, macOS, WSL, Git Bash): no checkout, no JDK. The stack is `docker-compose.prod.yml` (Postgres, backend, frontend, backup sidecar) pulling `ghcr.io/hmcaio/my-finances-{backend,frontend,backup}:<IMAGE_TAG>` from GHCR. Images exist only for release tags: `vX.Y.Z` (stable), `vX.Y.Z-rc.N` (release candidates) and a `sha-<short>` tag naming the tagged commit; `latest` is the newest stable release and is never an unreleased commit. Pin `IMAGE_TAG` to a stable release (`vX.Y.Z`), not `latest`, so the deploy is reproducible.

```bash
TAG=vX.Y.Z   # placeholder, not a real tag (the downloads fail until you replace it): use the newest release, see https://github.com/hmcaio/my-finances/releases/latest
mkdir my-finances && cd my-finances
curl -fsSLO https://raw.githubusercontent.com/hmcaio/my-finances/$TAG/docker-compose.prod.yml
curl -fsSL  https://raw.githubusercontent.com/hmcaio/my-finances/$TAG/.env.example -o .env
chmod 600 .env   # database password and login hash: owner only
```

1. Edit `.env`: `IMAGE_TAG` (to the same stable `$TAG`; `latest` always means the newest stable release, fine for a throwaway try-out but not for a reproducible deploy), `TZ` (your own IANA zone), `POSTGRES_PASSWORD`, `AUTH_USERNAME` and `AUTH_PASSWORD_HASH` (generate the hash from the backend image: [Login](#login); keep the single quotes). Leave `BACKUP_AGE_RECIPIENT` empty for now.
2. Choose where backups go (create the backups volume, or set `BACKUP_DIR` in `.env` and skip the volume), then generate the age keypair, in that order, and put the printed recipient in `.env` as `BACKUP_AGE_RECIPIENT`: [Backups, Setup](#backups). Store the private key off this machine before going on.
3. `docker compose -f docker-compose.prod.yml up -d`. The first start pulls the images and waits for the backup sidecar's first check; once the stack is healthy, open `http://localhost:8081` (`FRONTEND_PORT`, bound to `BIND_ADDR`; see [Reaching the app from other devices](#reaching-the-app-from-other-devices)) and sign in with the username and password you chose.

### Upgrading

1. Read the new release's `CHANGELOG.md` entry for `Upgrade:` notes first.
2. Before changing anything, take a backup on the release you are running, `docker compose -f docker-compose.prod.yml exec -u 1000:1000 backup backup.sh` ([Take a backup now](#backups)), and go on only if it ends in `backup finished ok`. The automatic backup below can fail, and the new release migrates the database anyway.
3. A release can change `docker-compose.prod.yml` and add keys to `.env.example`, so fetch both from the new release's tag. With `TAG` set to the new release (`TAG=vX.Y.Z`), download its compose file again with the same `curl -fsSLO https://raw.githubusercontent.com/hmcaio/my-finances/$TAG/docker-compose.prod.yml` as in the quickstart (it overwrites yours), and compare that tag's `.env.example` with your `.env` for new keys (the `Upgrade:` notes list them).
4. Set `IMAGE_TAG` in `.env` to the new release and run `docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d`.

**When the `Upgrade:` note asks for a backup and restore** (a Postgres major-version bump, for example), the automatic `pre-upgrade` backup below cannot do the job, because the database must be backed up on the old stack and restored on the new one. Stop the app first, `docker compose -f docker-compose.prod.yml stop frontend backend`, and only then take the on-demand backup ([Backups](#backups)): anything written after that backup is not in the file you restore from, so nothing may write between the two. The postgres and backup containers stay up for it.

The new backup sidecar notices its build changed and takes a `pre-upgrade` backup before the backend, and with it any new database migration, starts. That backup is recognizable by its file name, `myfinances-<timestamp>.pre-upgrade.dump.age`, and by the sidecar's log (`docker compose -f docker-compose.prod.yml logs backup` shows `decision: forced`); `status.json` has no field for it. If it fails, the app still starts and migrates, and the sidecar retries every hour. Until a backup succeeds its files are named `.post-upgrade.dump.age`: they hold the migrated database, so they are no rollback copy, and retention never lets one replace an older file.

### Rolling back

Setting the old tag back is not enough, since it does not undo the new release's database migrations: restore the database from before the upgrade, then start the old release. That is the upgrade's `pre-upgrade` file or, if that backup wrote none, the newest file from before the upgrade (go by the timestamp in the name), never a `.post-upgrade` one. What you entered since is not in it. Stop the sidecar too: left running, it can back up the restored database and prune the file you need.

```bash
docker compose -f docker-compose.prod.yml stop frontend backend backup
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -v /path/to/age-key.txt:/run/secrets/age-key.txt:ro \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt \
  backup restore.sh myfinances-<timestamp>.pre-upgrade.dump.age --yes
```

Only when that ends in `restore.sh: done`, switch to the old release's compose file and tag. Do not `start` the stopped containers: they are still the new release and would migrate the restored database again.

```bash
TAG=vX.Y.Z   # the release you are going back to
curl -fsSLO https://raw.githubusercontent.com/hmcaio/my-finances/$TAG/docker-compose.prod.yml
# now set IMAGE_TAG in .env to that same tag
docker compose -f docker-compose.prod.yml up -d
```

That start changes the sidecar's build once more, so it takes a new forced `pre-upgrade` backup, of the restored database this time.

## Login

Every page and API call sits behind a single shared login (F036, [ADR 0029](adr/0029-session-auth-and-generic-network-binding.md)): one username and one password, in dev and in prod, no bypass. Set the credential once in `.env` (gitignored; see `.env.example`) before starting any stack, dev or prod. The password itself is never stored, only its Argon2 hash:

From a checkout (contributors; needs a JDK 25):

```bash
cd backend
read -rs AUTH_PASSWORD && export AUTH_PASSWORD   # type it silently; keeps it out of shell history
./gradlew -q generateAuthHash                     # prints the AUTH_PASSWORD_HASH='...' line for .env
unset AUTH_PASSWORD
```

Running the published images, with no checkout or JDK, the same generator ships inside the backend image (`:latest` is the newest stable release, and any release tag works too since only the generator is run; `docker run` pulls the image if needed):

```bash
read -rs AUTH_PASSWORD && export AUTH_PASSWORD   # type it silently; keeps it out of shell history
docker run --rm -e AUTH_PASSWORD --entrypoint java ghcr.io/hmcaio/my-finances-backend:latest \
  -Dloader.main=com.chm.myfinances.infrastructure.auth.AuthHashGenerator \
  -cp app.jar org.springframework.boot.loader.launch.PropertiesLauncher   # prints the AUTH_PASSWORD_HASH='...' line for .env
unset AUTH_PASSWORD
```

`-e AUTH_PASSWORD` with no value forwards the variable from your shell, so the plaintext never appears in the command line or shell history. The generator writes the finished line (quotes included) to stdout and its notes to stderr. These commands are for a POSIX shell (Linux, macOS, WSL, Git Bash).

Without `AUTH_PASSWORD` set, `./gradlew -q generateAuthHash` prompts for the password on stdin instead (the typed text echoes there). Put the printed line in `.env` next to `AUTH_USERNAME=<your username>`, **keeping the single quotes**: the hash contains `$` characters that Docker Compose would otherwise try to expand. The backend refuses to start with a missing or malformed credential, and says which. To change the password, regenerate the hash, put it in `.env` and run `docker compose -f docker-compose.prod.yml up -d` (dev: `docker compose --profile full up -d`), which recreates the backend with it; `restart` keeps the old password. A login session lasts 30 days idle and survives closing the browser; sessions live in backend memory, so a backend restart signs you out. Five wrong passwords in a row from one client pause login attempts for 15 minutes.

### Reaching the app from other devices

By default every published port is bound to `127.0.0.1`, so only this machine can reach the app. To reach it from a phone or laptop, set `BIND_ADDR` in `.env` to the IP of the network interface you want it on: a LAN address, or the address your private-network tool (Tailscale, WireGuard, ZeroTier, ...) gives this machine; the app doesn't care which. It applies to the dev `full` profile's backend (`:8080`) and frontend (`:5173`) and to the prod stack's nginx port (`FRONTEND_PORT`, default `8081`). Open the app at that IP (not a hostname Vite's dev server doesn't know); the login gates every request there too. Postgres and pgAdmin in `docker-compose.yml` are always published on `127.0.0.1` only, whatever `BIND_ADDR` says. TLS is not part of this: on a network you don't fully trust, terminate it in front of nginx yourself (a reverse proxy such as Caddy), and set `SERVER_SERVLET_SESSION_COOKIE_SECURE=true` in `.env` (prod stack; it marks the session and CSRF cookies `Secure`) once the app is only reachable over HTTPS. Over plain HTTP, including a Tailscale IP, the browser drops a `Secure` cookie (localhost excepted) and login stops working, so leave it `false` there.

## Backups

The production stack (`docker-compose.prod.yml`) runs a `backup` sidecar that takes encrypted `pg_dump` backups on a catch-up schedule (on start if the last success is older than `BACKUP_MAX_AGE_HOURS` or the last attempt failed, then hourly while the stack is up) with GFS retention (7 daily / 5 weekly / 12 monthly). See [ADR 0015](adr/0015-automated-encrypted-backups-sidecar.md) for the full design. The dev stack is never backed up — it's not in scope.

**Setup**, once, before the first `up -d`. The order matters: Compose resolves the whole stack, backend included, even for a one-off `run --no-deps`, so `.env` must already hold `IMAGE_TAG`, `AUTH_USERNAME` and `AUTH_PASSWORD_HASH` (see [Login](#login)) and the backups location must already be settled (the volume created, or `BACKUP_DIR` set in `.env`), or the keygen command below fails (`external volume "my-finances-backups-prod" not found`).

1. Choose where backups go, now: either create the backups volume once, `docker volume create my-finances-backups-prod`, or set `BACKUP_DIR` in `.env` to a host folder (see `.env.example`) and skip the volume. A folder already synced by Dropbox/OneDrive/Syncthing/etc. gives an off-machine copy with no cloud credentials in this repo; for such a folder also set `BACKUP_DIR_IS_OFFSITE=1`, because the app cannot detect syncing and otherwise warns that backups exist only on this machine. Set later, it takes effect at the next backup ("Take a backup now" below).
2. Generate an age keypair: `docker compose -f docker-compose.prod.yml run --rm --no-deps backup backup-keygen`. Put the printed recipient in `.env` as `BACKUP_AGE_RECIPIENT`. **Store the printed private key somewhere off this machine right now** — a password manager, or printed and locked away. It is never written to disk by this command and must never go in `.env` or anywhere on this host. Losing it makes every existing backup permanently unrecoverable; there is no recovery path.
3. Optional: create an `rclone.conf` (gitignored, next to `.env`), run `chmod 600 rclone.conf` (it holds the remote's token; the sidecar reads it as `BACKUP_UID`, so that user must own the file or the push fails) and set `BACKUP_RCLONE_REMOTE` to push the encrypted file to a remote — useful on a VPS with no synced folder of its own. A push failure counts as a backup failure in the status below. To add it after the stack has already run, see [Turning rclone on later](#turning-rclone-on-later).
4. `docker compose -f docker-compose.prod.yml up -d` as usual. A `myfinances-<timestamp>.dump.age` file and a `status.json` appear in the backups folder/volume after the first catch-up check. The backend reads that file read-only (`GET /api/backup-status`) and the frontend shows a banner only when something needs attention — stale, failing, no `status.json` to read, or backups existing on only this one machine; nothing when everything is fine.

**Take a backup now** (for example before a risky change): the sidecar backs up only when the last success is older than `BACKUP_MAX_AGE_HOURS` (20 by default) or the last attempt failed, checked at container start and then hourly, so restarting it after a success does not force one (a new image does: the `pre-upgrade` backup above). To take one on demand:

```bash
docker compose -f docker-compose.prod.yml exec -u 1000:1000 backup backup.sh
```

Pass `-u`, with the same `BACKUP_UID:BACKUP_GID` as `.env` if you changed them from the 1000:1000 default. `exec` otherwise runs as root (the service sets no `user:`), while the sidecar's own backups run as `BACKUP_UID:BACKUP_GID` after `entrypoint.sh` drops privileges. As root, the run can fail writing its scratch file `/tmp/pg_dump.err`, left behind by those unprivileged runs, on hosts whose kernel sets `fs.protected_regular` (Docker Desktop's does); the run then fails and the status banner shows FAILING until the next good backup. A successful run writes the new `.dump.age` file and refreshes `status.json` exactly like a scheduled one.

Retention keeps only the newest backup of each UTC day, so an on-demand backup replaces an earlier one from the same UTC day instead of sitting beside it. That includes an upgrade's `pre-upgrade` file (it loses its retention exemption once a later ordinary backup exists) or, if that backup failed, the last one before the upgrade, so if you might still roll back after an upgrade, copy it somewhere safe before taking another backup the same day. A `.post-upgrade` file is the exception: it never replaces an older one.

**If the sidecar's log says `storage is volatile`** (`failed: storage_not_persistent`): after a Docker Desktop or WSL restart, `BACKUP_DIR` can come up as an in-memory directory because its drive is not mounted yet, and anything backed up into it is lost when the container is recreated. The sidecar checks what is mounted at `/backups` and, on a `tmpfs`, `ramfs` or the container's own layer, takes no backup and exits so Docker restarts it, for `BACKUP_STORAGE_GRACE_SECONDS` (300 by default); past that it starts anyway, logs an error every hour and still takes no backup. To check a running stack, `for c in backup backend; do printf '%-8s /backups is: ' $c; docker exec my-finances-$c-prod sh -c "awk '\$2==\"/backups\"{print \$3}' /proc/mounts"; done`: `9p`, `ext4` or `virtiofs` is fine, `tmpfs`, `ramfs` or nothing is the problem. Make sure the drive is available, then restart both, because the backend can have started on the same in-memory folder and a restart of the sidecar alone does not remount it: `docker restart my-finances-backup-prod my-finances-backend-prod`. The sidecar takes a fresh backup on start. It does not apply when `BACKUP_RCLONE_REMOTE` is set, since the remote then holds the copy.

**Restoring** is destructive, so it always takes a safety dump of the current database first and requires an explicit `--yes`:

```bash
docker compose -f docker-compose.prod.yml stop backend frontend
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -v /path/to/age-key.txt:/run/secrets/age-key.txt:ro \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt \
  backup restore.sh myfinances-20260310T080000Z.dump.age --yes
docker compose -f docker-compose.prod.yml start backend frontend
```

The private key is supplied at run time — mounted for this one-off container only — never stored in `.env`. If the `-v` mount hits path-conversion errors in Git Bash on Windows, prefix the `docker compose run` command with `MSYS_NO_PATHCONV=1` and write the host path in `C:/...` form (a `BACKUP_DIR` in that form worked too). The same prefix is needed for any `docker compose exec` (or `docker run`) command that takes an absolute container path, such as `exec backup cat /etc/backup-build-id`, which Git Bash would otherwise rewrite to `C:/Program Files/Git/etc/...`. A wrong key or a corrupt file fails before anything in the database is touched. This keeps the release you are on, whose backend migrates an older backup forward; to go back a release, follow [Rolling back](#rolling-back) instead.

**Restoring onto a new machine**: restore before the stack first starts. A sidecar that runs earlier backs up the empty database, and retention then deletes the good backup of the same UTC day, also on the `rclone` remote. Copy `docker-compose.prod.yml`, `.env` (and `rclone.conf` if you use one) into a folder there, `chmod 600` the copies (a copy can drop the mode), then create the backups volume with `docker volume create my-finances-backups-prod`, or point `BACKUP_DIR` at wherever the synced folder landed. From that folder:

```bash
docker compose -f docker-compose.prod.yml up -d --wait postgres   # postgres only
# Named volume only: copy the backup file into it (a BACKUP_DIR folder already holds it)
docker compose -f docker-compose.prod.yml run --rm --no-deps -v /path/to/folder-with-the-file:/in:ro \
  backup cp /in/myfinances-<timestamp>.dump.age /backups/
docker compose -f docker-compose.prod.yml run --rm --no-deps \
  -v /path/to/age-key.txt:/run/secrets/age-key.txt:ro \
  -e AGE_KEY_FILE=/run/secrets/age-key.txt \
  backup restore.sh myfinances-<timestamp>.dump.age --yes
```

Only when that ends in `restore.sh: done`, start the rest: `docker compose -f docker-compose.prod.yml up -d`.

Backups don't change who can reach the app: that is the login above plus the network it is published on ([Reaching the app from other devices](#reaching-the-app-from-other-devices)). Running the stack on a VPS instead of your own computer means making that machine private on its own — a VPN or overlay network, an SSH tunnel — and putting TLS in front of it if the network isn't already encrypted, before putting any real data on it; the login alone is a lock on the door, not a reason to publish the port to the internet.

## Troubleshooting

Run these from the folder holding `docker-compose.prod.yml`. For a bug report, include the version (Settings > Preferences) and, for a "status 5xx" error, the request ID the message ends with.

**Health.** `docker compose -f docker-compose.prod.yml ps` shows all four services `healthy`. Docker restarts a container that exits (the backend exits on running out of memory, which also signs you out), not one that is only `unhealthy`: read its logs, then `docker compose -f docker-compose.prod.yml restart <service>`.

**Logs.** `docker compose -f docker-compose.prod.yml logs --tail=200 <service>` (`postgres`, `backup`, `backend` or `frontend`). The backend also keeps a log file that survives upgrades: [Reading prod logs](conventions/logging.md#backend). To follow one request ID:

```bash
docker compose -f docker-compose.prod.yml logs frontend | grep <request-id>   # nginx: did it reach the backend, with what status
docker compose -f docker-compose.prod.yml exec backend grep <request-id> /var/log/my-finances/backend.log
docker compose -f docker-compose.prod.yml exec backend sh -c 'zcat /var/log/my-finances/*.gz | grep <request-id>'   # earlier days
```

A 502 or 504 means nginx got no answer from the backend, so the ID is only in the `frontend` log. A backend stack trace no longer quotes the row a constraint violation rejected, but a value in an error's first line (invalid input) can still appear, and log files from before that change (kept up to 90 days) can hold whole rows: redact a trace before posting it anywhere.

**"No backup status found".** The backend cannot read `status.json` in the backups folder. Check that the `backup` service is up and read its log: `Permission denied` means `BACKUP_UID:BACKUP_GID` cannot write the folder. Fix that, then `docker compose -f docker-compose.prod.yml restart backup`, which checks again at once. For a folder that comes up in memory, see `storage is volatile` under [Backups](#backups).

**Disk.** `docker system df` shows what Docker holds. The logs are capped (the backend's log files at about 300 MB, each container's output at 30 MB) and retention bounds the scheduled backups, but `pre-restore-*.dump.age` files are never deleted, and the images of earlier releases stay until you `docker image rm` them (they can be pulled again). Do not reclaim space with `docker volume prune` or `down -v`: the database is a volume.

**Login pause.** After five wrong passwords, even the right one is refused for 15 minutes. Wait, or `docker compose -f docker-compose.prod.yml restart backend`, which clears the count and signs every session out. A forgotten password is replaced as in [Login](#login).

### Turning rclone on later

If the stack has run without an `rclone.conf`, Docker made an empty **directory** of that name next to `.env`. Remove it before creating the file:

```bash
docker compose -f docker-compose.prod.yml stop backup
rmdir rclone.conf
# now create the rclone.conf file, `chmod 600 rclone.conf`, and set BACKUP_RCLONE_REMOTE in .env
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec -u 1000:1000 backup backup.sh   # ends in "backup finished ok" and pushes the file
```
