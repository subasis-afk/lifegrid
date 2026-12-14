# LIFEGRID 4.2.0 — Production deployment guide

This guide packages a single-server Docker Compose deployment with Caddy terminating HTTPS. It does **not** create a domain, rent a server, configure DNS in your registrar, or publish the site automatically. Those require an account and actions by the domain/server owner.

## Deployment architecture and limits

- Caddy receives public HTTP/HTTPS traffic and proxies requests to LIFEGRID over the private Docker network.
- The LIFEGRID app is not published directly to the internet; only Caddy publishes ports 80 and 443.
- Caddy obtains and renews public TLS certificates when the domain DNS points to the server and inbound ports 80/443 are reachable.
- The app uses a persistent SQLite database on one server and one application instance. Do not add multiple app replicas or mount the SQLite volume on several hosts. For multi-node scaling, migrate the database and shared rate-limit/cache state to managed services first.
- A daily backup sidecar creates up to 14 integrity-checked local database backups. These backups are on the same server volume and are **not off-site**; copy them to a separate encrypted backup location.
- The application currently uses an in-memory rate-limit store. It is suitable for this one-instance configuration, not a multi-replica deployment.
- AI defaults to the built-in rules guide in the hosted configuration. A separate model host and a security review are required before enabling hosted AI.

## Requirements

1. A Linux server controlled by the site operator, with Docker Engine and the Docker Compose plugin installed.
2. A domain name controlled by the operator.
3. DNS A record (and optional AAAA record) pointing to the server's public address.
4. Inbound TCP ports 80 and 443 reachable from the public internet. UDP 443 is optional for HTTP/3.
5. A firewall that allows SSH administration only from trusted locations and allows public web traffic only on the required web ports.

## First deployment

1. Copy the LIFEGRID project folder to the server. Do not upload your development `instance` folder or any local `.env` file. The production Compose stack creates a separate `lifegrid_data` database volume; it does not automatically migrate accounts or records from a Windows/local installation. Plan and test any required database transfer before inviting users.
2. From the project directory, create the production environment file:

   ```sh
   cp .env.production.example .env.production
   ```

3. Generate unique keys:

   ```sh
   python3 scripts/generate_secrets.py
   ```

   Copy the two generated values into `.env.production`. Use a different random value for each. Never paste these secrets into chats, source control, screenshots or public issue trackers.
4. Edit `.env.production`:
   - Set `LIFEGRID_DOMAIN` to the real domain (without `https://` or a path).
   - Set `LIFEGRID_TRUSTED_HOSTS` to the exact hostname(s) that should reach the app, comma-separated.
   - Set `LIFEGRID_SECRET_KEY` to the generated secret.
   - Set `LIFEGRID_ADMIN_SETUP_TOKEN` to the other generated secret for first-admin creation.
5. Protect the file:

   ```sh
   chmod 600 .env.production
   ```

6. Confirm DNS points to this server and ports 80/443 are open. Then start the stack:

   ```sh
   docker compose --env-file .env.production up -d --build
   ```

7. Check service health and logs:

   ```sh
   docker compose --env-file .env.production ps
   docker compose --env-file .env.production logs --tail=100 lifegrid caddy backup
   ```

8. Visit `https://YOUR_DOMAIN/`. Caddy's automatic HTTPS requires public DNS to point to this machine and ports 80/443 to reach Caddy.
9. Open `https://YOUR_DOMAIN/admin` and create the first administrator. In production the setup form requires the one-time token from `.env.production`.
10. After the first administrator has been created, remove `LIFEGRID_ADMIN_SETUP_TOKEN` from `.env.production` and recreate the app and backup containers so the environment is refreshed:

   ```sh
   docker compose --env-file .env.production up -d --force-recreate lifegrid backup
   ```

   Existing administrator accounts continue to work; if the database has no admin account, LIFEGRID will refuse production startup until a new setup token is configured.
11. Review the Privacy notice and Terms of use pages. They are drafts, not legal advice. Before inviting the public, the operator must add its legal identity, monitored privacy contact, retention/deletion rules, applicable jurisdiction, age policy and any locally required disclosures. Have a qualified adult/operator and legal adviser review these pages where appropriate.

## Backups and restore

The backup sidecar creates an integrity-checked SQLite backup immediately when it starts, then every 24 hours, retaining the latest 14 backups in `/var/lib/lifegrid/backups` inside the persistent `lifegrid_data` volume.

Create a manual backup:

```sh
docker compose --env-file .env.production run --rm --no-deps lifegrid python scripts/backup_database.py
```

List backup files:

```sh
docker compose --env-file .env.production exec backup ls -lh /var/lib/lifegrid/backups
```

Copy backups off the server to a separate encrypted location using the operator's approved backup process. A local Docker volume is not protection against server loss, ransomware or accidental volume deletion.

Restore a backup only after stopping the app and backup worker:

```sh
docker compose --env-file .env.production stop lifegrid backup
docker compose --env-file .env.production run --rm --no-deps lifegrid python scripts/restore_database.py /var/lib/lifegrid/backups/NAME_OF_BACKUP.sqlite3 --yes
docker compose --env-file .env.production up -d
```

The restore script validates the backup and saves a copy of the previous database before replacing it. Verify accounts, submissions, moderation history and notifications after restore.

## Monitoring and operations

- Health endpoint: `https://YOUR_DOMAIN/api/health` (returns a minimal status response).
- Logs: `docker compose --env-file .env.production logs -f lifegrid caddy backup`.
- Check disk space, backup freshness, Caddy certificate renewal logs, service health and OS security updates regularly.
- Configure an independent uptime monitor and alerting destination outside this application; external monitoring is not included.
- Keep Docker images and Python dependencies updated, review release notes, and test upgrades against a copy of the database before production updates.
- Keep at least one recent off-site backup and periodically perform a restore drill.

## Security notes and known gaps

- Production boot requires a 32+ character secret key, HTTPS mode and an explicit trusted-host allowlist. The app trusts one reverse proxy only when `LIFEGRID_PROXY_FIX=1`; the provided Compose stack places Caddy as that single proxy and does not publish the app port.
- Session cookies are HttpOnly, SameSite=Lax and Secure in production. Session lifetime is 12 hours. The app attempts restrictive 0700 directory and 0600 database/backup file permissions; the host disk and off-site backup destination should also be encrypted and access-controlled.
- Responses include a Content Security Policy, clickjacking and MIME-sniffing protections, private no-store caching on account/admin pages and HSTS in HTTPS mode.
- First-administrator setup on a new production database requires a separate one-time setup token.
- Privacy and terms pages are draft content and require operator/legal review.
- This release does not implement email verification, password-reset email, MFA, external penetration testing, centralised multi-node rate limiting, PostgreSQL, off-site backup integration, SIEM/security alerting or a formal privacy request portal.
- SQLite is for this single-node deployment only. Do not claim high availability or global multi-region scaling from this configuration.
- The production Compose stack is separate from the local Windows data folder; existing local accounts and submissions are not imported automatically.


## Nearby-service lookup reliability (2.3.2)

Browser-side Overpass lookups now try an appropriate regional mirror first, then the global Private.coffee endpoint, then the FOSSGIS endpoint. The request uses POST, serializes no personal profile fields, and only sends the selected public search coordinates and Overpass query. Successful results are cached in browser memory for five minutes. Failed results are not cached. HTTP 429/406 responses stop fallback and ask the user to wait at least 30 seconds, respecting published Overpass guidance. Public Overpass services are best-effort and do not provide an availability guarantee; use a managed or self-hosted provider for a production service with an uptime requirement.


## Nearby street map (2.3.3)

The map uses MapLibre GL JS 6.21.0, self-hosted from `static/vendor/maplibre-gl/` (no third-party script host). OpenFreeMap Liberty (`https://tiles.openfreemap.org/styles/liberty`) is the primary basemap. If the map has not completed loading after 8.5 seconds, the app tries Maptoolkit Summer (`https://styles.maptoolkit.org/summer.json`) as a second independent provider. When Maptoolkit is active, its required logo (minimum 24 px high) is shown and MapLibre’s always-expanded attribution control displays the clickable copyright links from the provider TileJSON. If both tile providers fail, LIFEGRID uses its bundled Natural Earth SVG fallback and retains the nearby service cards. The CSP allows the required provider resource domains and the `blob:` workers used by MapLibre. Both public tile providers are best-effort community services; neither is a production SLA. Review Maptoolkit's Community License eligibility before using it commercially.


## LIFEGRID 3.0.0 map fallback behaviour

The app does not equate one tile error with an offline map. It waits for MapLibre load/idle, attempts a second independent provider if the primary provider does not finish within its timeout, and uses the bundled local map if both fail. The GDACS feed badge is separate and may say OFFLINE even when the basemap is functioning.


### Operational source status

`GET /api/status/sources` returns the most recent observed upstream status and a local database health check. It intentionally does not probe third-party providers on each status-page refresh. This avoids generating unnecessary traffic to public data providers. Browser-side map and Overpass state is displayed in the current page session.


## Optional 3.1 data connector configuration

The application can display extra provider data after the operator configures the optional credentials in the production environment:

- `LIFEGRID_SACHET_IDENTIFIER`: authorised NDMA SACHET CAP feed identifier. The consumer stores the XML and ETag and sends `If-None-Match` on subsequent fetches as described by NDMA.
- `LIFEGRID_RELIEFWEB_APPNAME`: pre-approved ReliefWeb API appname. ReliefWeb requires approval before requests are made. Public website browsing does not need this value.
- `LIFEGRID_IMD_AUTH_HEADER_NAME` and `LIFEGRID_IMD_AUTH_HEADER_VALUE`: exact authentication header details supplied by IMD after portal registration/access approval. The public API reference does not specify the header, so do not guess it.

Do not set guessed identifiers or unapproved names. Restart the app after adding environment values. IMD district warnings and station nowcasts are only requested after credentials are configured; the browser links to the official district-wise warning and station-nowcast pages while API access is pending. Keep API values in the server-side `.env` file only. CAMS Global air-quality model values are approximately 45 km resolution and must not be labelled CPCB monitor readings.


## LIFEGRID 3.6.0 provider access setup

See `DATA_SOURCES.md` for step-by-step ReliefWeb appname request requirements and IMD account/API access steps. The ReliefWeb appname form states that official organisation email addresses are required. IMD's support page lists the current API access contacts. LIFEGRID does not collect these credentials through its browser interface.


## 4.0.0 interface additions

The World Situation panel includes a source-record summary and client-side location-text and warning-level filters. No additional credentials or services are required.


## 4.0.0 regional situation brief
The World Situation panel includes a regional brief form. It searches the currently loaded GDACS event text and reports source-backed counts and labels. Live/stale status is disclosed; this is not a predictive risk model.


## 4.1.0 response-report workflow

The database automatically creates the `emergency_incident_reports` table at startup. Existing SQLite databases are preserved; no manual schema edit is required. Reports are account-scoped and are visible only to their submitting account and authorised LIFEGRID administrators. This workflow does not connect to public-safety agencies or dispatch responders. Do not advertise it as emergency call intake. Configure administrator access, secure backups and retention policies before any public deployment.


## LIFEGRID 4.2.0 — Resource coordination tracker

The administrator control room can record and track internal coordination plans against approved resource offers. Records include a broad intended region, a note, progress status and administrator audit entries. The workflow does not reserve stock, verify offers, contact contributors, dispatch responders or confirm delivery.


## LIFEGRID 4.2.0 — Resource coordination records

The `resource_allocations` table is created automatically at application startup. It references existing resource contributions and cascades when the source offer is deleted. Administrator-created records are stored in the existing SQLite database and administrative changes are written to the moderation audit log. Back up the database before upgrading. The records are internal workflow notes only and do not constitute dispatch, stock reservation or confirmation of delivery.


## Map providers and third-party hosts (v4.2.2+)

| Purpose | Host | Notes |
|---|---|---|
| MapLibre GL JS 6.21.0 | this site (`static/vendor/maplibre-gl/`) | Self-hosted, BSD-3-Clause, integrity verified against npm. No script host in the CSP. |
| Streets / Light basemaps | `tiles.openfreemap.org` | Public instance, no SLA. Backup: Maptoolkit (shows its required logo). |
| Terrain (hillshade + 3D relief, opt-in) | `s3.amazonaws.com/elevation-tiles-prod` | AWS Terrain Tiles (Terrarium). Only contacted when a user selects Terrain. Attribution: Mapzen, USGS, NASA SRTM and others (shown on the map). If it fails three times the map returns to Streets automatically. |
| Nearby places | Overpass API mirrors | Unchanged. |

To upgrade MapLibre, replace the three files in `static/vendor/maplibre-gl/` from one npm release and run `pytest` plus the scripts in `tests/e2e/`.
