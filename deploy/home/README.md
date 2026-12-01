# Home backend (Docker Compose)

The Cloudflare Worker serves the site. Its data lives here: two SQLite files
behind a small authenticated **SQL gateway**, reached through the host's
`cloudflared` tunnel + Cloudflare Access. A `cron` container runs the daily
Banner refresh, the daytime term capture and nightly backups against the same
files.

```
Worker ──(Access service token + bearer)──▶ <gateway-host> ──▶ host cloudflared
       ──▶ 127.0.0.1:8787 ──▶ gateway container ──▶ ./data/db/{search,analytics}.sqlite
cron container (22:00 HST: yarn ingest daily · 09/13/17:00 HST: yarn ingest backfill
                · 04:00 HST: yarn db:backup) ──▶ same files
```

The Worker has no database of its own: every read goes through the gateway, so
the site is down whenever the gateway is. Design + rationale:
`docs/superpowers/specs/2026-11-24-home-backend-design.md`.

## Files

| File | Purpose |
|---|---|
| `Dockerfile` | One image (Node 24 + sqlite3 + supercronic), build context = repo root |
| `compose.yaml` | `gateway` (loopback `127.0.0.1:8787`, mounts only `./data/db`) and `cron` (mounts all of `./data`, incl. backups) |
| `crontab` | supercronic schedule (TZ=Pacific/Honolulu) |
| `run-daily.sh` | Locked wrapper for `yarn ingest daily` (the 22:00 refresh) |
| `run-capture.sh` | Locked wrapper for `yarn ingest backfill` (the daytime capture); same lock as `run-daily.sh` |
| `env.example` | Template for `deploy/home/.env` (git-ignored) |
| `cloudflared-ingress.example.yml` | Rule to add to the host's cloudflared config |

### Merging into an existing compose project

If the server already runs its services from a single compose file, copy the
`gateway` and `cron` service blocks into it instead of running this project. Then:

- Keep `build.context` pointing at the repo checkout (e.g. `$HOME/github/uh-course-search`) with `dockerfile: deploy/home/Dockerfile`.
- Rename the env file (e.g. `.env.uhcs`).
- Put the data wherever that host keeps app data.
- If an offsite backup tool (restic, …) already copies that location, **exclude the live `db/` directory**, since copying a SQLite file mid-write can give an inconsistent copy. Let the tool pick up the consistent nightly copies in `backups/` instead, and lower `BACKUP_KEEP_DAYS`.

## Setup

Use this to stand the backend up on a new host, or to rebuild it. Run steps 1–5
on the server from `deploy/home/`.

1. **Build.**
   ```bash
   cp env.example .env            # set GATEWAY_SECRET=$(openssl rand -hex 32)
   mkdir -p data/db data/backups
   sudo chown -R 1000:1000 data   # the containers run as uid 1000 (node)
   docker compose build
   ```
2. **Load the data.** Either restore the newest nightly copies, or start empty.
   - **Restore:** copy `backups/search-YYYY-MM-DD.sqlite` and
     `backups/analytics-YYYY-MM-DD.sqlite` to `data/db/search.sqlite` and
     `data/db/analytics.sqlite`.
   - **Empty:** the migrate step below creates both files. The term list fills
     on the first daily refresh (step 6), and older terms are served on demand
     from Banner by the page cache until the capture backfills them.

   Then apply any pending migrations:
   ```bash
   docker compose run --rm cron yarn db:migrate-sqlite --db search --file /data/db/search.sqlite
   docker compose run --rm cron yarn db:migrate-sqlite --db analytics --file /data/db/analytics.sqlite
   ```
3. **Start.**
   ```bash
   docker compose up -d
   curl -fsS 127.0.0.1:8787/healthz    # → ok
   ```
   The gateway refuses to start if either database file is missing.
4. **Tunnel and Access.** First check how the host's cloudflared is configured:
   `systemctl cat cloudflared`.
   - **Dashboard-managed tunnel**, where `ExecStart` runs `tunnel run --token …`.
     The local `config.yml` is ignored. In Zero Trust → Networks → Tunnels →
     your tunnel → Public Hostnames, add `<gateway-host>` → `http://127.0.0.1:8787`.
     Through the API, that means GET then PUT
     `/accounts/<acct>/cfd_tunnel/<id>/configurations` with the rule inserted before
     the catch-all. This also creates the DNS record. No restart or sudo is needed.
   - **Locally-managed tunnel**, where `ExecStart` uses `--config`. Add the rule from
     `cloudflared-ingress.example.yml` to that config. Then run
     `cloudflared tunnel route dns <tunnel> <gateway-host>` and restart cloudflared.
   - Either way, in Zero Trust, create a service token. Then create a self-hosted
     Access application on `<gateway-host>` with a single **Service Auth** policy
     that allows only that token.
5. **Check through the tunnel** from another machine. This should return the
   number of terms (`n`).
   ```bash
   curl -sS https://<gateway-host>/v1/query \
     -H "CF-Access-Client-Id: $ID" -H "CF-Access-Client-Secret: $SECRET" \
     -H "Authorization: Bearer $GATEWAY_SECRET" -H 'Content-Type: application/json' \
     -d '{"db":"search","batch":false,"statements":[{"sql":"SELECT COUNT(*) AS n FROM term","params":[]}]}'
   ```
6. **Point the Worker at it.** Skip this when rebuilding with the same
   hostname, `GATEWAY_SECRET` and Access service token. Otherwise, from `web/`
   on a machine with wrangler auth, set the Worker secrets. Each
   `wrangler secret put` immediately redeploys the live Worker, so upload the
   credentials **first** and the URL **last**; otherwise the site queries the
   gateway without credentials and gets 401s until the rest land.
   ```bash
   wrangler secret put DB_GATEWAY_SECRET        # = GATEWAY_SECRET
   wrangler secret put CF_ACCESS_CLIENT_ID
   wrangler secret put CF_ACCESS_CLIENT_SECRET
   wrangler secret put DB_GATEWAY_URL           # https://<gateway-host>
   ```
   Load the site and run one search. `wrangler tail` should show no `DB gateway` errors.
7. **First refresh.** Run `docker compose exec cron /app/deploy/home/run-daily.sh`
   and confirm a new `sync_run` row. This also catches up on the days since a
   restored backup. After this, the crontab runs it nightly.

## Operations

- **Logs:** `docker compose logs -f gateway` shows one line per query (db, statement count, ms; never SQL or params). `docker compose logs -f cron` shows the refresh and backup output.
- **Manual refresh:** `docker compose exec -d cron sh -c '/app/deploy/home/run-daily.sh > /data/daily-manual.log 2>&1'`. Always go through `run-daily.sh`, never bare `yarn ingest daily`. It holds `/data/.daily.lock`, so a manual run and the 22:00 cron can't overlap; whichever starts second logs "skipped" and exits.
- **Term capture.** `run-capture.sh` (09:00, 13:00 and 17:00 HST) runs `yarn ingest backfill`, which fills each synced term's missing details: restrictions, fees/linked/syllabus and cross-list per CRN, and facts and prereqs per course. Completeness is read from the data (the per-fragment `*_synced_at` stamps), not from `sync_run`, so only gaps are fetched and an interrupted run resumes where it stopped. Active terms go first, then view-only terms newest-first. Set `CAPTURE_ENABLED=0` in `.env` to pause it (each run logs "paused" and exits 0; the daily refresh is unaffected), e.g. while crseavail is off so the backfill doesn't run from Banner alone. Each run stops after `CAPTURE_MAX_MINUTES` (default 180) and never past 21:45 HST, clear of the 22:00 refresh. It shares `/data/.daily.lock` with `run-daily.sh`, so the two never overlap; a blocked run logs "skipped" and exits 0. Each term's run writes a `sync_run` row with `kind='capture'` and its gap counts in `notes`. Items that fail every time (e.g. Banner 500s for a cancelled CRN) don't hold up the queue. Once a term's run finishes (rather than hitting the deadline) with gaps left, the term is skipped for 7 days while its gap count stays the same. A changed count, such as new sections or gaps filled when someone views a page, puts it back in the queue. A term whose capture errors is logged and passed over. If 3 terms in a row make no progress or error, the run stops, since Banner may be down.
  - **See what's left, without network calls:** `docker compose exec cron yarn ingest backfill --dryRun` lists every term with gaps and its gap count, in capture order. It reads only, so it skips the lock wrapper and works while a refresh or capture is running (through `run-capture.sh` it would just log "skipped").
  - **One term:** `docker compose exec cron /app/deploy/home/run-capture.sh --term 202700` captures just that term, even if it is being skipped.
  - **Late manual runs:** the 21:45 HST cut only applies to a run *started before* 21:45. A run started later gets its full `--maxMinutes` budget (default 180) and holds the shared lock, so the 22:00 refresh is skipped until it ends (the run logs a warning). After 21:45, pass a small budget: `docker compose exec cron /app/deploy/home/run-capture.sh --maxMinutes 10`.
- **crseavail:** with `CRSEAVAIL=1` (in `.env`), course facts and cross-lists come from UH's Class Availability API in bulk, falling back to Banner automatically per campus+subject when a response fails or looks wrong. Units are fetched one at a time, `CRSEAVAIL_DELAY_MS` (default 250) apart. Each fallback is logged with the unit and the reason (in `docker compose logs cron`, even with `LOG_SOURCE=0`) and recorded in `sync_run.notes` (`"crseavail":"degraded"`, `unitsFallback`). Unset it to go Banner-only. It ships **off**; see "Enabling crseavail" below.
- **Updates and schema changes.** Migrations are baked into the image, so build first and migrate from the new image. The Worker deploys from `master` on its own, so when a change adds a migration the Worker reads, migrate the home DB **before** that change reaches `master`: Worker code that reads a new column fails every search until the migration has run. Keep the cron jobs off the DB while migrating:
  ```bash
  git pull
  docker compose build
  docker compose exec cron yarn db:backup --dir /data/backups   # 1. fresh backup
  docker compose stop cron                                       # 2. no refresh/capture mid-migration
  docker compose run --rm cron yarn db:migrate-sqlite --db search --file /data/db/search.sqlite      # 3.
  docker compose run --rm cron yarn db:migrate-sqlite --db analytics --file /data/db/analytics.sqlite
  docker compose up -d        # recreate gateway + cron on the new image
  ```
  Add `--dryRun` to a migrate command to list what is pending without applying it. A migration that rewrites large tables can write about as much as the DB's size in one transaction, so check for that much free disk first.
- **Env var renames.** `SEARCH_D1_LOCAL_FILE` / `ANALYTICS_D1_LOCAL_FILE` are now `SEARCH_DB_FILE` / `ANALYTICS_DB_FILE`. The gateway and CLIs refuse to start while only the old names are set, so rename them in `.env` before deploying an image built after the rename. `REFRESH_ROLLING_DETAIL_CRNS` is only an alias for `REFRESH_ROLLING_RESTRICTION_CRNS`; replace it if your `.env` still sets it.
- **Restore:** `docker compose stop`, copy a `data/backups/<db>-YYYY-MM-DD.sqlite` over `data/db/<db>.sqlite`, delete its `-wal`/`-shm` files, then `docker compose up -d`.
- **Storage:** keep `./data` on a local disk. SQLite's WAL mode does not work on NFS/SMB mounts.

### Enabling crseavail

`CRSEAVAIL` ships commented out (Banner only). Turn it on only after the parity gate passes against data Banner already filled:

1. Pick a term whose details are fully captured (`docker compose exec cron yarn ingest backfill --dryRun` does not list it).
2. Run the gate (read-only; it calls crseavail even with `CRSEAVAIL` unset):
   ```bash
   docker compose exec cron yarn ingest crseavail-parity --term <fully-backfilled term>
   ```
   It prints a JSON report and exits 1 unless it passes: at most 5% of the units failed to fetch (`coverage`), the cross-list fetch worked, and every compared field matches at least 99%.
3. Only on a pass, set `CRSEAVAIL=1` in `.env` and `docker compose up -d cron`. Unset it again at any time to go back to Banner only.
