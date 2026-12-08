---
name: run-app
description: Launch my-finances in Docker (dev `full` profile, or the prod compose stack) behind a throwaway login and drive it headless with Playwright, to confirm a change works in the real app. Use to run, start or screenshot the app, or to check off a plan.md Verification item a human would click through; ends with the stack down and the scratch credential deleted.
---

# Run the app

Starts a disposable copy of the stack with `scripts/drive/stack.sh`, drives it with `scripts/drive/driveApp.mjs`, and tears it down. The stack runs the checkout holding the script (the dev compose file bind-mounts `./backend` and `./frontend`), so call the script of the branch under test. Every controller sits behind the login (F036, ADR 0029): there is no bypass, so the script makes a throwaway one. The repo `.env` is the user's and stays unread and unwritten; the developer's containers (`my-finances-*` without `-drive`) are never touched.

Shell state does not persist between Bash calls: write the scratch directory path down once and spell it out in each later command. Use the session scratchpad directory when the harness names one, otherwise `mktemp -d`; write it with forward slashes in Git Bash.

## 1. Up

```
scripts/drive/stack.sh up --seed <scratch>/stack
```

Drop `--seed` for an empty database. The script's header lists the other options. Needs Docker, a local JDK 25 and Node. The first start is slow (Gradle and `npm ci` run inside the containers), so give the command a long timeout or run it in the background.

Done when it prints `stack: ... up at <url>`. On a taken name or port it stops before creating anything: use `--slot 1`. On an unhealthy container it prints the log; fix, `down`, `up` again.

## 2. Drive

One-time setup: `cd frontend && npm ci && npx playwright install chromium`.

```
set -a; . <scratch>/stack/driver.env; set +a
DRIVE_SHOTS_DIR=<scratch>/shots node scripts/drive/driveApp.mjs login
```

`login` is the smoke flow: signed-out redirect to `/login`, a wrong password, sign-in, logout. For the flow your change touches, write a script in `scripts/drive/` that imports the helpers from `driveApp.mjs` (`launch`, `signIn`, `expectPath`, `screenshot`, `watchPage`), or add an entry to its `flows`. The header comment lists the environment variables.

Done when the flow exits 0 and you have opened the screenshots with Read and seen the page you expected (a blank frame is a failed launch). Report what you saw per `plan.md` Verification item.

Facts about this app that save time:

- A fresh database shows the onboarding screen on first load. It sits outside the app shell, so it has no Log out button: the `login` flow detects it and skips its return-to-path and logout checks (it prints that it did), so create an account first when those checks matter.
- Dev serves the SPA on `localhost:<FRONTEND_DEV_PORT>` and calls the API on `localhost:<BACKEND_PORT>` cross-origin (5173 and 8080 by default; 15173 and 18080 here). A direct `fetch` from the page needs `credentials: 'include'` plus an `X-XSRF-TOKEN` header copied from the `XSRF-TOKEN` cookie (clicking through the UI sends both itself); a mutation without the header gets 403.
- Every wrong password counts toward the five-attempt lockout (429); `docker restart my-finances-drive-backend` clears it.
- Logs hold ids and counts only (ADR 0011); follow one request by its `X-Request-Id`.

## 3. Compare with `main`

To see how a page behaved before the change, run a second stack on a detached worktree of `main` (`<root>` as in `tooling.md`, "Worktrees"):

```
git worktree add --detach <root>/.claude/worktrees/compare-main main
scripts/drive/stack.sh up --seed --slot 1 --checkout <root>/.claude/worktrees/compare-main <scratch>/main
```

Drive it with `<scratch>/main/driver.env`. When done: `down <scratch>/main`, then `git worktree remove <root>/.claude/worktrees/compare-main`.

## 4. Prod-stack variant

For checks that need the nginx, same-origin setup or the backup sidecar; `stack.sh` covers the dev stack only. First `docker ps -a --filter name=my-finances-drive` (no rows) and `docker volume ls -q | sort > <scratch>/volumes.before`. Build the three `:local` images, create the keygen recipient and write the env file as `docs/conventions/tooling.md` (Production packaging) describes, with these differences so the run stays disposable:

- Env file in `<scratch>`, copied from `.env.example` (shape only), with a throwaway `AUTH_USERNAME` and `AUTH_PASSWORD_HASH` (`AUTH_PASSWORD=<random> ./gradlew -q generateAuthHash` in `backend/` prints the line), `STACK_NAME=my-finances-drive` (never the default `my-finances`), `IMAGE_TAG=local`, a free `FRONTEND_PORT` (for example 18081), and `BACKUP_DIR` set to an absolute path under `<scratch>` (the backups volume is external, and `BACKUP_DIR` keeps it unmounted).
- `STACK_NAME` also moves the logs volume (`my-finances-drive-logs-prod`), so the run never writes into the developer's real logs.
- `docker compose -f docker-compose.prod.yml -p my-finances-drive-prod --env-file <scratch>/prod.env up -d`, then drive with `DRIVE_BASE_URL=http://localhost:<FRONTEND_PORT>`.
- Tear down with the same command ending in `down` (no `-v`), remove the `my-finances-drive-logs-prod` volume and the `my-finances-drive-prod_` data volume, then `docker rmi` the three `ghcr.io/hmcaio/my-finances-*:local` images this run built. Done when `docker ps -a --filter name=my-finances-drive` prints no rows and `docker volume ls -q | sort | comm -13 <scratch>/volumes.before -` prints nothing.

## 5. Teardown (the completion criterion for the whole skill)

```
scripts/drive/stack.sh down <scratch>/stack
```

Done when it prints `stack: ... removed`: it has checked that no container or volume is left, deleted the credential and cleared what the containers wrote into the checkout. View any screenshots you still need, then delete them. Run teardown on failure paths too: a stack left up holds ports and names for the next run.
