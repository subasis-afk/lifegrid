# LIFEGRID Safety Pack (new)

A private household plan that combines your checklist, contacts and nearby help into one offline file you can print or keep on your phone. See `IMPROVEMENTS.md`. Nothing you type in the pack is sent to the LIFEGRID server.

# LIFEGRID 4.2.0 — Emergency response coordination

LIFEGRID 4.2.0 builds on the existing connected public-information platform with source-backed regional situation briefs, global event filters, local service discovery, moderated community groups and resource offers, private incident-information reporting with personal status tracking, source transparency and an optional local AI guide. Regional briefs summarise loaded GDACS records; incident reports remain private user submissions and are not emergency-service tickets.

# LIFEGRID 3.6.0 — External provider access setup and fallback centre

**Tagline:** One world. One connected network. Real help.

LIFEGRID 4.2.0 is a responsive Flask application with an emergency intelligence summary, regional situation briefs, local service discovery, moderated community coordination, a private incident-report workflow and an optional local AI guide with multilingual, source-grounded retrieval. It stores submissions and administrator records in SQLite and runs under the Waitress WSGI server. It does not dispatch responders or replace official emergency channels.

## 1.7.0 — multilingual source-grounded assistant
- Reply-language selector for English, Hindi, Odia, Bengali, Tamil, Telugu, Spanish, French and Arabic.
- Built-in fixed fallback replies in English, Hindi, Odia and Bengali. Other languages need the local model; the UI warns when it falls back to English.
- Retrieves live GDACS events for disaster/alert questions; if unavailable, it never substitutes sample alerts.
- Retrieves current Open-Meteo conditions when a city is supplied in the assistant city field, in the question, or in a signed-in account profile.
- Retrieves the relevant local service directory or community entries when asked.
- Displays source links separately from AI-generated prose, keeps the last six chat messages in browser memory for the active page only, and rate-limits assistant requests.
- Does not read or transmit device coordinates for assistant personalisation; weather lookup uses only the named city.


## 1.8.0 — account notifications and live condition checks
- Adds an account-specific notification centre with persistent notification history and unread counts. Both disaster and weather categories are off by default; a user must enable at least one and save preferences before checks begin.
- Disaster notices are created only from a successfully retrieved GDACS live feed, according to the user's selected minimum alert level and saved city/country match. A separate preference can include matching-severity global events.
- Weather notices use the signed-in user's saved notification city and current Open-Meteo model conditions. User-configurable precipitation and wind thresholds are used, and thunderstorm weather codes can create a condition notice.
- Notification checks run on demand and approximately every five minutes while the full site is open and visible. Live-feed outages do not create fake/demo notifications.
- Users can mark one notification or all notifications as read. History is stored per account in SQLite.
- Optional desktop browser notifications require a user click to request permission. They appear only while LIFEGRID is open and checking; background web push, SMS and email delivery are not part of this release.
- Notification location uses a user-entered account city/country, not browser GPS. Precise device coordinates are not uploaded or stored for notifications.


## 1.9.0 — organisation identity evidence review
- Organisation accounts can submit a verification request containing a legal organisation name, organisation type, public registration reference, registration jurisdiction, registering authority, public HTTPS registry URL, published organisation contact email and an optional explanation.
- Submissions do not immediately verify an organisation. They remain pending until an administrator manually reviews the public registry record, official website and public contact route.
- The administrator must record three separate evidence checks (registry, website and contact) and a substantive review note before approving. The system records the decision, reviewer, timestamp, notes and checked items in an audit log.
- Administrators can request more information or reject an application. Applicants can correct the record and submit a new request; older requests remain in the history as superseded/rejected/needs-information records.
- Approved organisation identity status is distinct from the moderator-reviewed status of an individual service listing. Public service cards show a separate **Verified organisation** badge only when the listing was submitted by an organisation account whose verification request was approved.
- The badge means that LIFEGRID recorded a manual evidence review. It is not government accreditation, legal certification, endorsement, or a guarantee that services are safe, open or available.
- No identity-document upload is collected in this release. Registry links must use HTTPS and cannot point to localhost or private/reserved IP addresses. Applicants should submit public registry references only, never private identity documents, passwords, personal ID numbers or confidential records.
- The current reviewer process is manual and depends on administrator judgement. There is no automatic government registry API integration, email-domain challenge, phone verification, sanctions screening or external auditor review.

## What works in this release

### 1. World Situation
- Self-hosted, tile-free world map built from Natural Earth public-domain vector boundaries, with clickable situation markers and zoom controls.
- Retrieves the GDACS public events feed when the feed can be reached.
- Event categories, map markers, filters, source links and refresh.
- If the feed cannot be reached or parsed, the alert list is empty and clearly reports that the live source is unavailable. No fictional event records are displayed.

### 2. Local Weather
- Enter a city or town to retrieve current weather model conditions from Open-Meteo.
- Shows temperature, feels-like temperature, humidity, precipitation, wind, place and source timestamp.
- Results are cached for 10 minutes. This is not an official severe-weather warning service.

### 3. Find Help and nearby search
- Search and category filters for health, food, shelter, water and community support.
- Optional browser location permission to sort mapped listings by approximate straight-line distance.
- Choose a search radius from 5 km to 50 km; closest mapped listings appear first.
- Browser GPS coordinates remain in page memory and are sent directly to OpenStreetMap Overpass for the nearby lookup; LIFEGRID does not receive or store them. City search sends the typed city name to Open-Meteo Geocoding, then the selected coordinates directly to Overpass.
- Clear the location at any time. If permission is denied or unavailable, keyword and city search continue to work.
- Service cards show distance as a straight-line estimate, not road travel time or navigation distance.
- The World Situation map remains a global disaster overview. Find Help has a separate detailed local street map powered by MapLibre GL JS. It uses OpenFreeMap as the primary tile provider, Maptoolkit as an automatic backup, and the bundled Natural Earth map as a final fallback, with service markers and “Show on map” actions from each result card.
- Suggest a service with optional public-service coordinates. Coordinates must identify the service site, not a private home.
- Save and remove directory entries in the current browser.
- Suggestions remain hidden from public visitors until an administrator reviews and approves them.
- The directory does not seed fictional listings. With no approved LIFEGRID listings, use the city search or explicit location option to retrieve OpenStreetMap community-mapped places. These are not provider-verified.

### 4. LIFEGRID Assistant — optional local AI
- By default, `LIFEGRID_AI_PROVIDER=auto` checks for a local Ollama server and the configured model.
- When Ollama and the model are available, questions are processed by the local model through `http://127.0.0.1:11434`.
- If Ollama is unavailable, the built-in rules-based guide remains available.
- Questions about emergencies always receive a fixed safety response rather than a generated answer.
- The model is instructed not to invent service details, current alerts, opening hours or availability. AI output can still be wrong, so important claims must be checked against original sources.
- No paid cloud AI API key is required for the local Ollama option.

**Default local model:** `qwen2.5:3b`. You can change it in `.env` using `LIFEGRID_OLLAMA_MODEL`.

### 5. Community and Volunteer Network
- Signed-in users can save a private volunteer profile with interests, availability and remote-volunteering preference.
- Users can create community groups; groups remain hidden until administrator approval.
- Users can request to join approved groups. Membership remains pending until reviewed and can be withdrawn.
- Signed-in users can register for approved volunteer opportunities; registrations require moderator review and can be withdrawn.
- Users can offer food, water, shelter, transport, supplies or other resources in a separate moderation queue.
- A private participation panel tracks group requests, memberships, volunteer registrations, resource offers and recent activity.
- Private coordination messages connect an approved member/volunteer only to a currently verified organisation coordinator. Messaging is unavailable until the related membership or volunteer registration is approved; personal-account coordinators cannot receive messages. The API rejects messages containing phone numbers, email addresses or external links.
- Administrators can approve or reject groups, memberships, volunteer registrations and resource offers.
- Organisation-led groups, volunteer opportunities and resource offers require an organisation account with LIFEGRID verification status.
- Activity history is private to the account and capped at the most recent 200 events. Volunteer interests are not shown publicly.
- Approval makes a group, opportunity or resource offer visible; it is not proof of service quality, safety, stock or availability. LIFEGRID does not process payments or donations.

### 6. Accounts and profiles
- Open `/account` to create a personal account or an organisation account, or sign in with an existing account.
- Accounts use unique email addresses and password hashes; passwords must be 12–128 characters.
- Users can edit their name, city, country and preferred-language setting, and change their password after confirming the current password.
- Signed-in users can view the moderation status of their own service and community submissions. Submission ownership is kept private and is not exposed in public directory responses.
- Organisation profiles collect a contact name, organisation name and public website. New organisation accounts are labelled **not submitted** until they send separate verification evidence.
- Organisation accounts can submit public registration details and an HTTPS registry link for moderator review. Review outcomes and notes appear privately in the account profile.
- Administrator approval requires checks of the public registry, organisation website and published contact route. The process records a reviewer and audit history. This is a LIFEGRID evidence-review label, not a government endorsement or guarantee.
- Email verification, self-service password recovery and MFA are not included yet. Government registry API integration, automated legal identity screening, phone/email challenge and file-based identity evidence review are also not included.

### 7. Notification centre (signed-in accounts)
- Open the bell icon in the top navigation while signed in.
- Set disaster notifications, minimum GDACS alert level, optional global-event inclusion and the city/country to match against live event records.
- Set precipitation and wind thresholds for Open-Meteo condition notices. These are LIFEGRID convenience notices, not official severe-weather warnings.
- Enable at least one notification category and save preferences. Press **Check now** or leave the full website open. While the page is visible, it checks approximately every five minutes and keeps the last 50 account notifications visible in the centre (up to 200 retained in SQLite per account).
- Mark individual notifications or the full history as read. The unread count appears on the bell icon.
- Optional desktop browser notices require a direct permission action and are shown only while LIFEGRID is open and checking. No browser notification permission is requested automatically.
- Disaster records are deduplicated by GDACS event ID. Weather notices are deduplicated per saved city, date and condition type.
- Location matching checks the city/country text in the GDACS event title and reported region against the city/country typed into notification preferences; it does not use or send browser GPS coordinates. This is a text relevance filter, not a geographic radius.
- If GDACS or Open-Meteo is unavailable, the check reports that status and does not turn sample data into an alert.
- SMS, email, background push when the browser is closed and official authority warning delivery are not included.

### 8. Admin review centre
- Open `/admin` on the local installation.
- On first use, create an administrator account with a unique password of at least 12 characters. There is no default password.
- Review organisation evidence requests near the top of the control room. Open the public registry and website links yourself, check the published contact route, tick the three evidence checks only after completing them, and write a specific review note. Approve, request more information or reject.
- Review, approve or reject service and community submissions.
- Review actions are recorded in a local moderation log.
- Sign-in attempts have a basic in-memory rate limit. A production public site needs persistent abuse prevention and stronger account controls.

## Run on Windows

1. Install Python 3.10 or newer. During installation, enable **Add Python to PATH**.
2. Right-click the ZIP and choose **Extract All**. Open the extracted `lifegrid` folder.
3. Double-click `run_lifegrid.bat`. Do not open the ZIP itself.
4. The launcher creates `.venv`, installs dependencies, creates `.env` if needed, starts Waitress and opens the browser after checking the health endpoint. It keeps all startup errors visible in the same command window.
5. Open the exact local address printed in the command window if the browser does not open automatically (normally `http://127.0.0.1:5000`). The launcher reuses an already-running server only when its health endpoint reports this exact release version. If an older LIFEGRID process is still on port 5000, this updated release starts on another free port (often 5001), and you must use the new address printed in the window.
6. Open `/admin` on the same local address to set up the first administrator.
7. Keep the LIFEGRID command window open while using the website. Press Ctrl+C in that window to stop the server.

### Stage 5 — organisation identity verification

- Organisation account holders submit their legal name, entity type, public registration reference, jurisdiction, registry authority, public HTTPS registry link and published contact email.
- The `/admin` control room displays requests with the evidence supplied. On the first visit to a fresh installation, create the initial administrator account using a unique password of at least 12 characters; subsequent visits require administrator sign-in. Administrators can approve, request more information or reject.
- To approve, the administrator must check and record the registry, official website and public contact route, and write a review note of at least 20 characters. Other decisions require a note of at least 10 characters.
- A verified organisation badge is separate from a moderator-reviewed service listing. Public service listings and community posts receive the organisation badge only when submitted by a currently verified organisation account.
- Verification is a manual LIFEGRID evidence review only. It must not be described as government accreditation, legal certification or a quality/safety guarantee.

### Stage 3 — multilingual, source-grounded assistant

The full server version includes a language selector for English, Hindi, Odia, Bengali, Tamil, Telugu, Spanish, French and Arabic. If an account is signed in, its saved preferred language is selected by default; otherwise, the browser language is used when available. The local Ollama model is instructed to answer in the selected language. The built-in fallback has fixed responses in English, Hindi, Odia and Bengali; if Ollama is offline and another language is selected, the fallback explicitly warns that it is using English.

When a question asks about global alerts, the assistant attempts to retrieve the live GDACS feed and returns original source links. When a weather question includes a city, it retrieves current Open-Meteo model conditions. It can also retrieve the existing LIFEGRID service directory and community records. The assistant does not use fictional sample alerts as live retrieval results. If a live feed is unavailable, it says so and links to the original publisher. A signed-in user's profile city can be used as the weather city when no city is supplied in the question or city field; no device coordinates are read or sent by the assistant.

The assistant is an informational feature, not an emergency service, medical professional or official warning authority. Live-feed availability varies. AI answers may be wrong; source links must be checked independently. The retired static preview is now an instruction page; use `run_lifegrid.bat` for all server-side functionality and live feeds.

### Enable the local AI assistant

1. Make sure Ollama is installed and running on this same computer.
2. Open Command Prompt and run `ollama list` to check the installed models.
3. If the configured model is missing, run `ollama pull qwen2.5:3b`.
4. Keep the Ollama service running, then restart LIFEGRID.
5. The assistant header should show **Local AI connected**. If it does not, the built-in guide is still available.

To change the model or turn local AI off, edit `.env` in the LIFEGRID folder:

```ini
LIFEGRID_AI_PROVIDER=auto
LIFEGRID_OLLAMA_URL=http://127.0.0.1:11434
LIFEGRID_OLLAMA_MODEL=qwen2.5:3b
```

Set `LIFEGRID_AI_PROVIDER=rules` to disable Ollama integration.

### Manual start on Windows

```bat
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python serve.py
```

Then visit `http://127.0.0.1:5000`.

## Deployment options

### Docker (local preview)

Docker and Docker Compose must be installed. From the LIFEGRID folder:

```bash
docker compose up --build -d
```

Open `http://127.0.0.1:5000`. The Compose file binds the app to localhost and stores SQLite data and the secret key in a persistent named volume. It is intended for local preview, not direct public internet exposure.

Stop it with:

```bash
docker compose down
```

The named data volume is retained. To delete it permanently, use `docker compose down -v` (this deletes the database and administrator account).

### Generic cloud host / VPS

The project includes a `Procfile` and Waitress entry point. Set these environment variables in the hosting dashboard:

```text
LIFEGRID_HOST=0.0.0.0
LIFEGRID_PORT=<the port provided by the host>
LIFEGRID_HTTPS=1
LIFEGRID_AI_PROVIDER=rules
LIFEGRID_INSTANCE_DIR=<a persistent writable mounted directory>
LIFEGRID_SECRET_KEY=<a long random secret>
```

Run `python serve.py` (or use the included Procfile). Configure the host's HTTPS reverse proxy/load balancer in front of Waitress. Mount persistent storage at `LIFEGRID_INSTANCE_DIR`; otherwise the SQLite database, administrator and session secret may be lost when the host replaces the instance. For public deployment, arrange backups and monitoring.

The local Ollama address `127.0.0.1:11434` points to the host/container itself. A cloud deployment will not automatically connect to Ollama running on your personal computer. Keep the hosted assistant in rules mode unless you deliberately configure a secured private model endpoint.

## Main API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Application health and version |
| GET | `/account` | Personal / organisation sign-in and profile page |
| POST | `/account` | Register, sign in, update profile or change password |
| POST | `/account/logout` | Sign out |
| GET | `/api/auth/me` | Current signed-in account status |
| GET | `/api/account/submissions` | Private submission history for the signed-in account |
| GET | `/api/alerts` | GDACS feed or labelled demo fallback |
| GET | `/api/alerts?refresh=1` | Force a fresh GDACS request |
| GET | `/api/services` | Approved service directory |
| POST | `/api/services` | Submit a listing for review |
| GET | `/api/community` | Approved community updates |
| POST | `/api/community` | Submit a community update |
| GET | `/api/community/hub` | Approved groups/resources and the signed-in account's private participation summary |
| GET | `/api/community/me` | Private volunteer profile, memberships, sign-ups and activity |
| POST | `/api/volunteer/profile` | Save private volunteer interests and availability (CSRF header required) |
| POST | `/api/community/groups` | Submit a group for moderation (CSRF header required) |
| POST | `/api/community/groups/<id>/join` | Request group membership (CSRF header required) |
| POST | `/api/community/groups/<id>/leave` | Withdraw a membership request or membership (CSRF header required) |
| POST | `/api/community/opportunities/<id>/join` | Register for an approved opportunity (CSRF header required) |
| POST | `/api/community/opportunities/<id>/withdraw` | Withdraw volunteer registration (CSRF header required) |
| POST | `/api/community/resources` | Submit a resource contribution for moderation (CSRF header required) |
| GET | `/api/community/messages` | Private conversation inbox for the signed-in account |
| POST | `/api/community/messages/start` | Start a coordination conversation after approval (CSRF header required) |
| GET | `/api/community/messages/<thread_id>` | Read a private conversation as a participant |
| POST | `/api/community/messages/<thread_id>` | Send a private coordination message (CSRF header required) |
| GET | `/api/assistant/status` | Check local Ollama and supported assistant languages |
| POST | `/api/assistant` | Language-selected assistant with relevant live/directory retrieval and source links |
| GET | `/api/weather?city=Bhubaneswar` | Current city weather lookup |
| GET | `/api/notifications` | Signed-in user's preferences, history and unread count |
| PUT | `/api/notifications/preferences` | Save opt-in disaster and weather settings (CSRF header required) |
| POST | `/api/notifications/check` | Check current live feeds and create deduplicated notices (CSRF header required) |
| POST | `/api/notifications/<id>/read` | Mark one account notification as read |
| POST | `/api/notifications/read-all` | Mark the signed-in account's notifications as read |

## Configuration and data storage

- `.env`: local configuration; do not publish or share it.
- `instance/lifegrid.sqlite3`: SQLite records, administrator and moderation history.
- `instance/secret_key.txt`: generated Flask session secret if `LIFEGRID_SECRET_KEY` is not supplied.
- `LIFEGRID_INSTANCE_DIR`: can point to a persistent mounted directory for deployment.
- Saved directory entries: browser local storage.
- Personal / organisation account records and password hashes: `accounts` table in the SQLite database. Back up this database securely; never publish it or commit it to source control.

Deleting the SQLite database resets the local submissions, administrator and review history. Keep a private backup before moving computers.

## Data sources and important limits

- **GDACS:** public global disaster event feed. Review its current terms and disclaimers before public/commercial use: https://www.gdacs.org/.
- **Open-Meteo:** weather model data: https://open-meteo.com/en/docs. Review current usage and commercial terms before commercial use.
- **Natural Earth:** bundled low-resolution country boundaries for the vector map. Natural Earth geographic data is public domain; see https://www.naturalearthdata.com/.
- **Directory and community:** no fictional service or community records are seeded. LIFEGRID-reviewed service/community items appear only after genuine user submission and moderation. Nearby OpenStreetMap results are community-mapped and not provider-verified. LIFEGRID is not connected to an authoritative hospital, NGO or government registry and does not dispatch help.

## Before public launch

This is a functional application prototype with local persistence and live-feed attempts, not a certified emergency or humanitarian service. Before public use:

- Add email verification, password recovery, multi-factor authentication and stronger role-based permissions.
- Replace in-memory rate limits with persistent abuse prevention and add spam controls.
- Verify providers directly, including last-confirmed time, expiry, hours and capacity.
- Integrate official national warning systems and local service partners; GDACS is not a complete local warning system.
- Review provider licences, quotas, attribution, privacy law and commercial-use terms.
- Commission security, privacy, accessibility and safeguarding reviews.
- Add backups, monitoring, incident response and automated deployment tests.

**Safety:** LIFEGRID is not an emergency service. Never rely on this website instead of local emergency services and official authority instructions. A live global event feed is not a complete local warning system.


## No-install browser preview

The former static preview has been retired because it showed fictional content. `preview.html` is now an instruction page, and `OPEN_LIFEGRID_PREVIEW.bat` starts the full Flask server. Use `run_lifegrid.bat` for all website features and live source connections.

For the full database-backed application, use `run_lifegrid.bat` as described above.


### Map rendering (fixed in this release)

The world map is bundled as a local SVG at `static/img/world-map.svg` and rendered by `static/js/world-map.js`. It does not request OpenStreetMap raster tiles or depend on Leaflet, so a public tile-server 403 response cannot blank the map. The geographic boundaries are sourced from Natural Earth low-resolution country data (public domain). Situation markers are placed using the same equirectangular projection as the SVG. Selecting a marker opens its record; the zoom controls scale the local vector map.


## Account module

Use the **Sign in / Join** button in the main navigation or open `/account`. The full Flask server is required. `preview.html` is only an instruction page and cannot create server-side accounts. Personal and organisation accounts are stored locally in SQLite. An organisation account starts with `not_submitted` verification status; no organisation receives a verified badge from self-registration. If a verified organisation changes its legal profile name or official website, the earlier review is invalidated and a fresh request is required. Account submissions are associated with the current account when a user is signed in, but anonymous contributions remain supported.


## Location privacy and accuracy
The browser's location permission is requested only after a visitor presses **Use my location**. The browser calculates distances locally from public service coordinates already loaded in the directory. Visitor coordinates are never included in API requests, stored in SQLite, or saved to local storage. The browser location indicator is cleared when the visitor clears the location or reloads the page. Nearby distance is a straight-line estimate, not a route or travel-time estimate. Browser geolocation generally requires localhost or an HTTPS website. The self-hosted local map displays event and service markers; it does not provide turn-by-turn navigation.

Service coordinates entered in a suggestion form describe the public facility location. Both latitude and longitude are required together and are validated. Such a submission remains pending moderation and is not shown publicly until approved. A coordinate by itself does not verify that the service exists or is currently available.


## Stage 4 — Notifications
Notification settings and history are available only in the full Flask website for signed-in users. The bell icon opens the centre. Set the saved town/country, disaster minimum severity, optional global event switch and weather thresholds, then press **Check now**. When the full website remains open in a visible browser tab, it also checks every five minutes. The browser Notification API is optional and is requested only after clicking **Enable in this browser**. It does not provide background push after the page is closed.

Location-aware disaster matching is based on matching whole words in the GDACS event title and reported region against the saved city/country text. This is a basic relevance filter, not a true geospatial radius or local authority warning system. Weather condition notices are threshold-based current model checks from Open-Meteo and must not be interpreted as official warnings.


## LIFEGRID 2.0.0 — Stage 6: Community and Volunteer Network

Implemented in the full Flask application:
- Private volunteer profile (interests, availability, remote participation preference).
- Community group creation with administrator approval.
- Group join requests and withdrawal; membership is not active until approved.
- Volunteer opportunity registration and withdrawal; records require moderator review.
- Structured resource contributions (food, water, shelter, transport, supplies, other) with administrator moderation.
- Private account activity history for the signed-in user.
- Private coordination messages only between approved participants and a currently verified organisation coordinator. The message API rejects phone numbers, email addresses and off-platform links.
- Administrator queues for groups, group memberships, volunteer registrations, and resource offers.
- Organization-led group/opportunity/resource submissions require a LIFEGRID-verified organization account.

Resource-offer approval is publication moderation only; it is not proof of stock, quality, safety, or availability. LIFEGRID does not process money or donations. Private volunteer profile data and direct messages are never included in public community APIs. Message history is accessible only to conversation participants while their approved group/opportunity relationship remains active. Personal-account coordinators cannot receive private messages through this feature. The API also blocks phone-number patterns, email addresses and external links. Do not share passwords, identity numbers or private addresses.


## LIFEGRID 2.1.0 — Stage 7: Administrator Control Room

The full Flask application now includes an administrator control room at `/admin` with: 

- Platform totals for accounts, active/deactivated accounts, organisations, verified organisations, pending review queues, community groups and approved volunteer signups.
- Six-month account registration and non-demo submission trends.
- Organisation verification status breakdown.
- Searchable account management with filters for account type, account state and organisation verification status.
- Administrator activation/deactivation of accounts. Deactivation prevents account access on the next request and hides account-attributed public service/community/group/resource listings; the account and its history are retained.
- Editing, publishing/restoring and removing user-submitted service and community content. Demo data is read-only. Removal is a soft removal from public listings; records remain stored for audit.
- Administrator password change with current-password confirmation and a minimum length of 12 characters.
- Combined recent moderation and organisation-verification audit history.
- CSV exports for aggregate platform overview and administrator audit history. The overview export contains aggregate counts and month-by-month trends, not account emails or other personal account data.

### Administrator access and security limits

The first administrator is created once at `/admin` on a new installation. The current prototype has one administrator privilege level; it does not yet support multiple administrator roles, delegated permissions, or admin invitation workflows. Keep the administrator password unique and private. Changes to user account state and content are recorded in the moderation log.

An account deactivation is reversible from the Accounts panel. It does not delete the account or its records. Organisation verification remains a separate evidence-review status; deactivation does not grant or erase verification. Publishing organisation-led content requires an active, currently verified organisation account.

The analytics are computed from the local SQLite database and represent stored application records only. They are not a count of the worldwide population or external humanitarian activity. CSV report downloads are available only to a signed-in administrator.


## 2.2.0 — production deployment and security

- Adds a Docker Compose deployment with Caddy as the only public web entry point, automatic HTTPS, a private backend network, a non-root app container, read-only container filesystem, capability restrictions, persistent application data and bounded container logs.
- Production mode requires a strong environment-provided secret key, HTTPS mode and an explicit trusted-host list. It can trust exactly one configured reverse proxy; the provided Compose stack exposes the backend only within the private Compose network.
- Adds a production-only one-time token for first-administrator setup on a brand-new database. The operator can remove the token after creating the first administrator.
- Adds a Content Security Policy, HSTS in HTTPS mode, cache-prevention headers on account/admin pages, security headers, and local-only account/admin scripts. External Google Fonts requests were removed.
- Adds draft Privacy notice and Terms of use pages. The operator must replace/complete these with accurate legal identity, privacy contact, retention, deletion, age-policy and jurisdiction details before public launch.
- Adds SQLite Online Backup API-based backup and validated restore scripts. Docker Compose runs a daily local backup worker, retaining 14 database backups. These backups must still be copied to a separate encrypted off-site location.
- Documents deployment prerequisites, DNS and firewall requirements, monitoring, backup restore, and known limitations in `DEPLOYMENT.md`.
- Hosted configuration defaults to the built-in rules assistant. No domain, cloud server, managed database, external monitoring or off-site storage is purchased or configured automatically.

### Important production limitations

This package is configured for **one server and one LIFEGRID application instance using a persistent SQLite database**. It is not a multi-node or multi-region deployment. The rate limiter and live cache are in process memory. PostgreSQL, shared rate limiting/cache, email delivery, password reset, MFA, off-site backup integration, independent monitoring and external security audits remain future work. The Privacy notice and Terms of use are drafts and need operator/legal review.

For deployment, see `DEPLOYMENT.md` and `.env.production.example`.


## 2.3.0 — live-data cleanup

- Removed all fictional demonstration alerts, sample service providers and sample community cards from the user-facing website.
- Removed legacy sample rows from existing SQLite databases during upgrade; real user submissions and accounts are preserved.
- GDACS failures now return an unavailable status and an empty event list; no fake alerts are substituted.
- Added nearby service discovery from OpenStreetMap Overpass after explicit browser-location permission, selected city search or manual coordinates. Coordinates are sent directly from the browser to Overpass for the request and are not stored by LIFEGRID.
- Nearby OpenStreetMap records are labelled community-mapped and not verified.
- The former offline preview is now an instruction page; both launcher shortcuts start the full Flask server. Startup failure no longer opens an offline sample preview.


2.3.0 CITY-BASED SERVICE SEARCH
------------------------------
The Find Help directory supports three ways to set a search area: browser location (only after a user click and permission), explicit city search through Open-Meteo geocoding, or manually entered coordinates. City-search coordinates are sent directly from the browser to OpenStreetMap Overpass to retrieve nearby community-mapped features; LIFEGRID does not persist them. OpenStreetMap results are not provider-verified.


## 2.3.1 — live-only directory and city search

- Retired the old no-install browser preview; all launch shortcuts now start the full Flask server. Startup errors stay visible instead of falling back to fictional records.
- Corrected the quick-start guide so it describes the actual live-data workflow.
- Added city lookup for nearby services using Open-Meteo Geocoding. The user can choose from matching city results without enabling device GPS.
- The chosen city coordinates are sent directly from the browser to OpenStreetMap Overpass for community-mapped service discovery. Coordinates are not saved by LIFEGRID.
- Kept the public service and community lists free of seeded example records. A blank list is shown when no real approved/nearby records are returned.


## 2.3.2 — Overpass service reliability

Nearby OpenStreetMap lookups now use POST requests and try an appropriate regional Overpass mirror first, followed by the global Private.coffee provider and the FOSSGIS provider when an endpoint is unavailable. HTTP 429/406 responses are respected with a wait message rather than retried against another provider. Successful searches are cached for five minutes; failed searches are not cached, allowing a later retry. Service listings remain real OpenStreetMap community records or approved LIFEGRID submissions; no sample records are inserted.


## 2.3.3 — Nearby map clarity

The global and local maps use MapLibre GL JS. OpenFreeMap Liberty is the primary basemap. If its resources do not complete loading, LIFEGRID tries Maptoolkit Summer as a backup and displays the required Maptoolkit logo plus MapLibre’s expanded, clickable TileJSON attribution. If neither provider loads, the bundled Natural Earth SVG remains available and nearby service cards remain usable. When a visitor chooses a city or browser location, the local map flies to that area and frames returned nearby-service markers.

The original Natural Earth SVG remains available as a local fallback if the external detailed map library or style cannot load. In fallback mode the interface explicitly says that detailed streets are unavailable; nearby service cards remain available below the map. The application does not substitute fictional nearby listings.

OpenFreeMap public instance: https://openfreemap.org/ (no API key; no SLA). Backup provider: Maptoolkit Community Tiles, https://www.maptoolkit.org/, subject to its Community License, 24 px logo and visible linked attribution requirements. MapLibre 6.21.0 is self-hosted from `static/vendor/maplibre-gl/`. The Content Security Policy allows the required OpenFreeMap and Maptoolkit style/tile/logo resources in addition to the app's existing sources.


## 2.3.4 — Nearby map clarity and navigation

- Added a dedicated detailed street map inside Find Help; the World Situation map remains a separate global disaster overview.
- The nearby map automatically zooms to the chosen city or permitted browser location. It does not keep the user stuck at world scale.
- Nearby service markers display category initials (H, F, S, W, +) with distinct category colours and source-aware popups.
- Added a “Show on map” action to geolocated service cards. Selecting a result moves the local map to that specific place and opens its popup.
- Added a live results count and clear map instructions. When no nearby data is returned, the directory continues to show an honest empty/error state.
- Removed the ten-second MapLibre import timeout. The bundled fallback is retained only if the library truly fails to load; if so, an external OpenStreetMap link is available for the selected area.
- The detailed map uses MapLibre GL JS with OpenFreeMap Liberty and an automatic Maptoolkit backup provider. The bundled Natural Earth SVG remains the final fallback. The public map provider requires internet access and does not provide a service-level guarantee. Nearby OpenStreetMap records remain community-mapped and are not independently verified by LIFEGRID.


## LIFEGRID 2.3.5 — Nearby service link behavior

- Nearby OpenStreetMap services now display details inside LIFEGRID map popups and result cards.
- The application no longer links service cards or map popups to OpenStreetMap node/way detail pages (these pages are not a public place-details API and may return HTTP 429).
- Optional directions links open Google Maps using the mapped coordinates.
- Visible OpenStreetMap contributor attribution is retained.
- The static-map fallback opens the selected area in Google Maps rather than redirecting to OpenStreetMap.


## 2.3.5 — Nearby service details and rate-limit-friendly navigation

- Clicking an OpenStreetMap service marker now opens the service details inside LIFEGRID rather than navigating to an individual `openstreetmap.org/node/...`, `way/...`, or `relation/...` page.
- Nearby service cards likewise no longer link to OSM element pages. The OSM element identifier is retained only as an internal reference.
- Cards and map popups can offer a Google Maps directions link based on the mapped coordinates.
- OpenStreetMap contributor attribution remains visible in the service card and map popup; MapLibre also displays basemap attribution.
- The static-map fallback opens the selected area in Google Maps, not the OSM website.
- Public Overpass HTTP 429/406 responses are respected with a wait message; LIFEGRID does not switch providers to evade an explicit rate limit.


## LIFEGRID 3.0.0 — legacy OpenStreetMap link and stale-server fix

- The launcher now checks the exact `/api/health` build version before reusing an existing LIFEGRID process. If an older version is still running on port 5000, the updated build starts on the next free port and prints both addresses, avoiding silent reuse of stale application code.
- Older saved service records are checked during serialization. Links to `openstreetmap.org/node/...`, `/way/...`, and `/relation/...` (including `osm.org` aliases) are suppressed and classified as community-mapped OSM entries. Existing SQLite data is preserved; no manual database edit is needed.
- Service cards and MapLibre popups suppress legacy OSM object-page URLs even if a record is misclassified or came from an older database. Users stay inside LIFEGRID and can use the optional Google Maps directions action instead.
- At the 2.3.6 release, the health endpoint reported `2.3.6` and the launcher reused only an exact-version server; the 3.0.0 release extended that health information with a public source-status endpoint.


## LIFEGRID 3.0.0 — resilient map loading

- Map status waits for a completed MapLibre load/idle state instead of treating one early tile error as proof that the whole map is offline.
- If OpenFreeMap has not completed loading within 8.5 seconds, LIFEGRID switches to Maptoolkit's Summer vector style.
- Maptoolkit's community service requires its logo to be shown at 24 px minimum height and visible clickable attribution to Maptoolkit and OpenStreetMap; the interface adds both while that provider is active.
- If the backup provider also fails, LIFEGRID switches to the bundled Natural Earth map and keeps the actual nearby-results list available.
- The “OFFLINE” pill in World Situation refers to GDACS feed availability, not the basemap provider.
- The Maptoolkit community service is best-effort and has no SLA. Review the provider's current community licence and eligibility before a commercial/public launch.


## LIFEGRID 3.0.0 — Source status and reliability transparency

The Trust Centre now includes a source-status panel for the LIFEGRID database, GDACS, Open-Meteo geocoding, Open-Meteo weather, nearby OpenStreetMap/Overpass search, and detailed street-map tiles.

Statuses reflect the latest request made by the current LIFEGRID server or browser session. The status endpoint does not continuously probe third-party providers. “Not checked” means there has not yet been a request in this session; “Connected · no matches” means the provider responded successfully but returned no relevant records. Browser-only sources (Overpass and map tiles) update in the open browser session.

This panel is an operational aid, not an uptime guarantee, independent audit, or emergency alert service.


## LIFEGRID 3.2.0 — Global data integration

This release adds data integrations that preserve source provenance and never invent records:

- **IMD district warnings and station nowcasts:** requests the documented district-warning and district-nowcast endpoints, matching the district and station fields separately. The IMD API portal may impose access/registration requirements; when it returns 401/403, LIFEGRID shows `Access required` and links to the official portal rather than using another source as if it were IMD.
- **NDMA SACHET CAP feed:** implements the official CAP XML endpoint and the ETag/If-None-Match caching flow described in NDMA's integration guide. It remains unconfigured until an authorised `LIFEGRID_SACHET_IDENTIFIER` is supplied. The parser only displays public, actual, non-cancel, unexpired CAP messages.
- **Open-Meteo / CAMS Global air quality:** displays PM2.5, PM10, US AQI model index and selected pollutants for the city coordinates already resolved by the weather lookup. The global model is approximately 45 km resolution; this is not a CPCB AQI station reading.
- **UN OCHA ReliefWeb reports:** connector supports the official reports API, but requests are disabled until a pre-approved `LIFEGRID_RELIEFWEB_APPNAME` is configured.
- **LIFEGRID-collected GDACS history:** stores source-identified events actually observed by this installation and provides category totals. It is not a complete historical global disaster archive and starts accumulating only after the upgrade.

### Optional connector configuration

Copy the optional variables from `.env.example` into `.env` only after obtaining the required provider-issued identifiers. Do not invent an NDMA identifier or ReliefWeb appname. Restart LIFEGRID after changing `.env`. For NDMA, use the official [SACHET CAP feed page](https://sachet.ndma.gov.in/CapFeed) and its [CAP XML integration guide](https://sachet.ndma.gov.in/docs/Integration_Guide_For_Agencies.pdf). For ReliefWeb, use the [API documentation](https://apidoc.reliefweb.int/) and request an approved appname. IMD API endpoints and field definitions are documented at [IMD API Reference](https://api.imd.gov.in/public/api_reference.html).

All model values and external reports should be checked at their source. LIFEGRID is not an emergency service or an official alert issuer.


## LIFEGRID 3.2.0 — India and global data integrations

This release adds source-backed connectors with explicit setup states.

- **IMD district warnings and station nowcasts:** calls documented IMD public API endpoints, matches the `District` and `Station` fields separately, and requires exact district-name matching (with a small set of known spelling aliases). The form accepts both district (e.g. Khordha) and station/city (e.g. Bhubaneswar). Access-denied responses are marked `needs_access`; LIFEGRID does not replace them with a different provider's warning.
- **NDMA SACHET CAP:** parses official CAP XML only when an authorised feed identifier is configured. It requires explicit `status=Actual` and `scope=Public`, rejects DTD/entity declarations, ignores cancelled/non-public/test records, validates expiry values and uses ETag/If-None-Match caching.
- **Open-Meteo / CAMS Global air quality:** exposes PM2.5, PM10, US AQI model index and selected pollutants. The global model is about 45 km resolution and is not a local monitoring-station measurement or CPCB AQI.
- **UN OCHA ReliefWeb:** latest report connector is disabled until an approved `appname` is supplied. URLs are restricted to ReliefWeb domains. A 401/403 response is marked as an access/configuration issue.
- **Local GDACS-observed history:** records only events with stable source IDs that LIFEGRID has actually retrieved. It begins accumulating after this release and is not a complete global historical archive.

The NDMA and ReliefWeb connectors are intentionally not enabled by default. Obtain the identifier/appname directly from the respective provider and only then set `LIFEGRID_SACHET_IDENTIFIER` or `LIFEGRID_RELIEFWEB_APPNAME` in `.env`. The IMD API documentation describes the data fields, but live endpoint access may require registration/approval.


## 3.2.0 — Data reliability and official directory pilot

This release corrects the GDACS connector to use the current documented API route and adds the official 24-hour/7-day GDACS RSS feeds as a fallback. NASA EONET v3 is available as a separate natural-event metadata catalogue and is never described as an official alert source.

Find Help includes a small Odisha government-source directory snapshot: ten Khordha public health directory entries, Bhubaneswar hospitals listed by the Odisha Health Department as empanelled, and twelve Khordha shelter-infrastructure records from the CMRF Odisha list. Each entry carries its original government source link. The data is not geocoded, is not placed on the nearby map, and is not presented as a live operating/capacity report.

See `DATA_SOURCES.md` for exact source URLs, dates and limitations.


## LIFEGRID 3.4.0 — India-wide official service-source finder

Find Help now includes an India-wide official resource index with a State/UT selector and category filters for healthcare, food distribution, water-quality testing and shelter/disaster-management information. The finder links to the responsible Government of India systems and to the Odisha State Disaster Management Authority for Odisha shelter infrastructure. It is a portal directory, not a claim that all facilities have been imported into LIFEGRID or that the external portals are reachable at all times.

The integrated portal set includes: ABDM Health Facility Registry; NFSA Public Distribution System and e-PDS; Jal Jeevan Mission WQMIS water-testing laboratory locator; DAY-NULM State-wise Shelter for Urban Homeless report; NIDM India Disaster Resource Network State Details; and the Ministry of Home Affairs NDM India State/UT disaster-management reference database.

The DAY-NULM State-wise Details table is shown as category counts exactly as displayed by the Ministry portal. Its effective date is not published on the table. PIB reported that the DAY-NULM Shelter for Urban Homeless mission period ended on 30 Sep 2024. The counts are historical programme reference data—not an open shelter directory, live status or current capacity. State/UTs missing from the source table are not interpreted as having zero shelters.

The existing Odisha individual-record pilot remains separately labelled and continues to show its source links and operational-status limitations. No coordinates are inferred. The national directory finder does not manufacture addresses, phone numbers, operating hours, map markers or availability claims.

See `DATA_SOURCES.md` for all source URLs, coverage and caveats.


## LIFEGRID 3.4.0 — interactive global map and local-directory usability
- Groups dense GDACS markers into numbered clusters on both MapLibre and the bundled Natural Earth fallback map. Select a cluster to inspect individual source records.
- Adds map zoom, pan, fit-all and reset controls when detailed street tiles are unavailable. The fallback is an interactive global outline, not a street map.
- Adds a Fit events toolbar action and Locate on map controls on GDACS event cards where the source record includes valid coordinates.
- Adds a clearer degraded source status when detailed map tiles fail; the interactive world-outline fallback remains usable.
- Adds a name-and-area Google Maps search for Odisha official directory records that have no source-provided coordinates, plus local saved-list support. This is approximate text search, not a verified facility pin.
- Retains no-fake-record handling and coordinate validation; entries with missing coordinates are never plotted at 0,0.


## LIFEGRID 3.6.0 — Provider access setup and useful public fallbacks

This release improves two provider-access flows that previously ended in an error message.

### UN OCHA ReliefWeb
- The public ReliefWeb updates website can be opened without LIFEGRID API credentials: https://reliefweb.int/updates
- Automated ReliefWeb API requests still require a provider-approved `appname` on every request. LIFEGRID now returns a public-website fallback with links instead of making an unauthorised call when no approved appname is configured.
- Request an appname through the official form: https://docs.google.com/forms/d/e/1FAIpQLScR5EE_SBhweLLg_2xMCnXNbT6md4zxqIB00OL0yZWyrqX_Nw/viewform. The form states that an organisation's official email is required and requests from personal Gmail/Yahoo/Hotmail addresses are not processed. For an organisation-operated deployment, the adult project owner/organisation administrator should handle the request. Do not invent an organisation or email address.
- After approval, set `LIFEGRID_RELIEFWEB_APPNAME` in `.env` and restart the server. A configured but unapproved value produces an explicit access error and still offers the public website fallback.

### India Meteorological Department (IMD)
- IMD's official public API reference lists district-warning and station/district-nowcast endpoints: https://api.imd.gov.in/public/api_reference.html
- The current IMD API Management Portal provides account registration and login: https://api.imd.gov.in/public/index.php. The public API reference page does not document the exact authentication header name/value required by the current gateway. LIFEGRID does not guess a token format.
- Create and verify an account at https://api.imd.gov.in/public/register.php, then contact IMD API support at https://api.imd.gov.in/public/contact.php to confirm that API access is enabled and obtain the exact authentication header name and value.
- Configure those exact provider-supplied values locally using `LIFEGRID_IMD_AUTH_HEADER_NAME` and `LIFEGRID_IMD_AUTH_HEADER_VALUE` in `.env`. Never paste API keys or passwords into the LIFEGRID browser form or share them in chat.
- Until credentials are configured, LIFEGRID does not send unauthenticated IMD API requests. The IMD card links to the official district-wise warning map (https://mausam.imd.gov.in/responsive/districtWiseWarningGIS.php) and station-wise nowcast map (https://mausam.imd.gov.in/responsive/stationWiseNowcastGIS.php). These official pages are browser-based alternatives; they are not API results embedded in LIFEGRID.

This release also adds a provider-setup help panel and a clear distinction between direct public-website browsing and automated API access. No credentials are bundled in the project.


## LIFEGRID 3.8.0 — responsive map viewport recovery
- The detailed street map now observes its container size and explicitly recalculates the map viewport when a hidden panel or tab becomes visible, or when the layout changes.
- The observer is disconnected and any queued resize callback is cancelled when the map is destroyed.
- This improves map rendering after responsive layout changes; it does not guarantee upstream tile-provider availability or add new map data.


## LIFEGRID 4.0.0 — emergency intelligence

The World Situation panel now includes an event summary (total events, Orange/Red events and distinct named regions), a location-text filter for country/city/region terms, and a warning-level filter. Filters operate only on records returned by GDACS; they do not calculate distance or infer a user location. Category filtering on the map toolbar remains available.


## LIFEGRID 4.0.0 — regional situation briefs
The World Situation panel can build a text-based regional brief from currently loaded GDACS records. It reports matching record counts, observed event categories, named areas and source warning levels. It does not infer hazard probability, calculate proximity or replace official local warnings.


## LIFEGRID 4.1.0 — Private incident information reports

Signed-in users can submit non-immediate incident observations using a reference code and view their own report status. Authorised administrators can review the queue and add private status notes. Reports are not publicly listed, are not sent to emergency services, and do not represent verified incident facts or dispatch assignments. The form accepts broad area descriptions only and rejects phone numbers, email addresses, external links and coordinate pairs. For immediate danger or urgent medical needs, contact local emergency services.


## LIFEGRID 4.2.0 — Resource allocation and coordination tracking

Administrators can create internal coordination records from approved resource contribution offers, record an intended broad destination region and update progress (planned, in progress, completed or cancelled). Each change is recorded in the existing moderation audit log. These records do not reserve stock, validate quantity, contact providers, dispatch responders or confirm delivery. Resource offers remain user-submitted and require direct confirmation before operational reliance.
