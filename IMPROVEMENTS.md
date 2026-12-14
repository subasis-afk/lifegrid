# LIFEGRID 4.2.0 — fixes and improvements in this revision

## Bugs fixed
- **NASA EONET records** were missing the `is_alert_service: false` flag, so they could be treated like official alert-service records. Fixed in `parse_nasa_eonet_event`.
- **Duplicate map controls**: the offline/static world map created its Zoom out / Zoom in / Fit / Reset buttons twice (copy-paste duplicate in `world-map.js`). Removed.
- **Mobile horizontal scrolling**: the map toolbar forced the page wider than the phone screen (476 px on a 390 px display). Grid children can now shrink and toolbars wrap.
- Test bug: a CSV header check compared bytes with a string. Fixed.
- Removed an unused import in `scripts/wait_for_server.py`.

## Map: faster and more accurate
- **One request per area.** Nearby search now queries every category at once and filters by category, text and radius in the browser. Switching chips or choosing a smaller radius no longer hits OpenStreetMap again.
- **Session cache** (10 minutes, this tab only, rounded coordinates) so repeat searches and page reloads are instant and put less load on public Overpass servers.
- Overpass query uses `out center qt` (quadtile order) for faster server-side processing.
- **Better GPS accuracy**: high-accuracy fix first (8 s), automatic fallback to a coarse fix, and a warning when the reported accuracy is worse than 5 km.
- **Marker rendering**: markers are no longer destroyed and rebuilt on every pan. They rebuild only when data changes or the clustering zoom level changes, throttled to one redraw per animation frame.
- Search box input is debounced (150 ms) and updates the map markers too.

## Performance
- Gzip for static assets and public JSON APIs (app.js: 130 KB → 32 KB). Dynamic HTML and account/admin/authenticated endpoints are deliberately not compressed.
- Cache headers: fonts and images cached for 7 days; CSS/JS revalidate with ETag.
- Below-the-fold sections use `content-visibility: auto` (map sections excluded on purpose).
- Preload for the heading font; preconnect to the map library and tile hosts.

## UI
- **Self-hosted Manrope and DM Sans** (variable woff2, 61 KB total). The old stylesheet named these fonts but never loaded them. Content-Security-Policy is unchanged.
- Type sizes raised from 7–11 px to 12–16 px across alerts, service cards, chat, trust and footer sections.
- Visible keyboard focus rings, a "Skip to main content" link, larger touch targets, forced-colors and print styles.
- All changes are in a new `static/css/polish.css` loaded after `style.css`, so the original theme is untouched and easy to revert.

## Verification
- 164 of 164 tests pass (2 were failing before).
- Browser check: no JavaScript errors; no horizontal overflow at 390, 768 and 1280 px.
- Mocked-provider test: 1 network request served the initial search, category chips, a smaller radius, and a page reload.
- Not testable here: live GDACS/Overpass/tile providers (the sandbox is offline), so the live-data paths still rely on the project's own tests and your first real run.


---

# Revision 2 — production hardening and the Safety Pack

## New feature: LIFEGRID Safety Pack
A household emergency plan that turns into a single **offline file**.
- Users write a plan once (meeting points, two contacts, private notes, region-specific emergency numbers, a 12-item readiness checklist with a progress score).
- LIFEGRID adds the nearest mapped help it has already loaded (health, shelter, water, food, support) and nearby alerts, each with its **source and trust label** ("Community-mapped, not verified", "Reviewed by LIFEGRID moderators"), straight-line distances, and the **time the pack was generated**.
- Output: live preview, **Download offline pack (.html)** (opens on any phone with no internet, no JavaScript), and **Print or save as PDF**.
- Privacy by design: the plan lives only in `localStorage`; no network call is made by the feature (enforced by a test); the saved location is rounded to about 1 km; one-click erase; the preview is a sandboxed frame with no scripts.
- Fits the project requirements: "Do not expose users' precise locations", "Clearly label unconfirmed reports", and a service that still helps when connectivity fails.
- Code: `static/js/help-pack.js` (pure functions, shared by browser and Node), controller `initSafetyPack()` in `app.js`, section `#pack` in `templates/index.html`.

## Production hardening (backend)
- **SQLite WAL mode** with `busy_timeout`, so readers are no longer blocked by writers under 8 server threads.
- **Rate limiter** is now thread-safe and bounded (periodic purge and a hard key cap). Before, it grew without limit and had a read-modify-write race.
- **GDACS refresh is single-flight**: when the cache expires, one request refreshes it and the others wait, instead of every visitor querying up to four upstream endpoints at once.
- Compression deliberately excludes HTML and authenticated endpoints (BREACH risk with per-session tokens); this is now covered by a test.

## Frontend fixes
- Header navigation wrapped onto two lines after adding a link; fixed with nowrap and responsive spacing.

## Verification
- 173 tests pass (164 existing, 9 new), plus 13 Node unit tests for the pack module (run automatically by pytest).
- Browser end-to-end: plan saved and restored after reload, preview built from mocked map data, hostile input escaped, download opens offline with JavaScript disabled, erase removes storage, no console errors.


---

# Revision 3 — advanced map system

## Accuracy
- **Geodesic search circle**: the search radius is drawn as a true circle on the globe (every vertex exactly the chosen distance away; measured error 0.0 m in the browser test), with **distance rings** at sensible steps. Previously there was no visible boundary, and the old zoom table framed only a few kilometres around the user even for a 25 km search.
- **GPS uncertainty circle**: the browser's reported accuracy is drawn as a blue circle and stated in the legend, so a coarse fix is not mistaken for a precise one. The accuracy value is used only to draw the circle; it is never sent anywhere or stored.
- **Camera framing** now fits the user and their nearest results (or the whole search circle when there are none) instead of a fixed zoom, and respects `prefers-reduced-motion`.
- **Direction as well as distance**: cards and popups say "~0.7 km NE · straight-line".
- **Duplicate clean-up**: a place mapped twice in OpenStreetMap (building outline plus point) is merged when it shares a category and name within 40 m. Different names are never merged.

## Representation
- **Alert markers** show the standard GDACS event code (EQ, TC, FL, WF, VO…) with a ring in the alert level colour; red alerts pulse (not with reduced motion). **Clusters take the colour of their most severe member**, so a group can never hide a red alert. A halo layer reinforces the level, and the legend states that halo size is not the affected area.
- **Service clustering**: dense areas show category-coloured count badges instead of an unreadable pile of pins; selecting one zooms to its members. Only pins near the viewport are created (130 results → 72 DOM pins in the test), and an open popup survives a pan.
- **Legend** built from what is actually drawn (radius, rings, accuracy, alert levels).

## Realism
- **Basemap switcher**: Streets (3D buildings when tilted), Light, and **Terrain** (hillshade plus 3D relief, tilted automatically). **Tilt 3D** button; right-drag or Ctrl-drag rotates. Local map only; the world overview stays flat. The choice is remembered.
- Terrain is opt-in and the only feature that contacts the AWS terrain tile host. Three consecutive failures return the map to Streets with a message.
- All overlays are re-installed after any style change, including the automatic switch to the backup provider (tested).

## Reliability and security
- **MapLibre is self-hosted** (`static/vendor/maplibre-gl/`, integrity verified against npm): ~300 KB gzipped from the same origin, no third-party script, and `unpkg.com` removed from the Content-Security-Policy.
- Map handle registered on its container and exposed through `getMap()`.

## Verification
- 185 pytest tests pass (12 new for this revision) including 11 Node tests for the geometry module.
- `tests/e2e/` holds Playwright checks that drive the **real WebGL map** with mocked providers: overlays installed, geodesic accuracy, Light/Terrain/Streets/Tilt switching, popup persistence, primary-provider failover, library-missing fallback, mobile layout. All pass.
- Not verified here (no internet in the build sandbox): the live OpenFreeMap style, Maptoolkit, and AWS terrain tiles. The code paths are exercised with mocks, and failures degrade to the previous style.


---

# Revision 4 — map accuracy fixes, Windows reliability, and distinguishing LIFEGRID features

## Map system accuracy and bug fixes
- **Fixed `Fit events` and `Refresh` crash**: `.map-control` filter listener in `app.js` previously matched `#fitWorldEvents` and `#refreshFeed`, setting `state.mapFilter` to `undefined` and throwing a `TypeError` when filtering alerts. Restricted to `.map-control[data-map-filter]`.
- **Preserved GPS accuracy circle**: `applyUserLocation()` followed by `focusLocation()` previously overwrote `userLocation` without `accuracy`. `focusLocation()` now preserves accuracy.
- **Concentric coordinate anchoring & hover scaling**: circular markers (`event`, `service`, `natural`, `user`) now use `anchor: 'center'` so markers sit directly on their coordinates and concentrically inside severity halos; hover scaling uses CSS `scale` instead of `transform` so it never conflicts with marker positioning.
- **`focusEvent` & `focusPoint` reliability**: redraws clustered/culled pins and opens the target popup reliably (closing overlapping popups first), even when already centered or with `prefers-reduced-motion`.
- **Antimeridian & polar geometry**: `circleBounds`, `clusterCenter`, `withinBounds`, and `unwrapRing` in `map-geo.js` now handle ±180° antimeridian wrap-around and high latitudes cleanly.
- **Instant radius re-expansion**: shrinking and re-expanding search radius within an already-fetched Overpass radius filters cached `osmRawServices` in memory without redundant network calls.
- **Static fallback lifecycle & search ring**: async MapLibre upgrade calls `originalDestroy()` on the fallback so resize listeners don't leak, and the fallback renders the geodesic search polygon and zoom-compensated pins.
- **Database connection lifecycle**: `app.py` `db_connect()` uses `_ClosingConnection` so SQLite connections close cleanly on context-manager exit (fixing Windows handle retention).

## Unique distinguishing features
- **Nearest Critical Lifelines Matrix & Map Sightlines**: automatically identifies the closest mapped Medical, Water, Food, Shelter, and Support location from the user's centre, displays distance and compass bearing, and draws optional geodesic sightlines on `#nearbyMap`.
- **Cross-Linked Hazard Proximity Radar & Event-to-Help Jump**: cross-checks loaded GDACS and NASA EONET events within 500 km of the selected search centre, and lets users jump straight from any disaster popup or alert card into **Find Help** centered on that event's coordinates.
- **On-Map Pin Picker & Geodesic Distance Ruler**: interactive `Set pin`, `Measure` (multi-point straight-line km/m, segment bearing, and walking-time estimate), and `Re-centre` tools in `#nearbyMap`.
- **World Map Region Quick-Jumps & NASA EONET Dual-Layer Toggle**: instant framing presets (Global, India & S. Asia, Asia-Pacific, Europe, Americas, Africa) and a toggleable unrated NASA EONET natural-event overlay clearly separated from GDACS warning levels.
- **Multilingual Emergency Quick-Card & Low-Bandwidth Field Mode**: 9-language essential crisis phrasebook (copyable and optionally spoken via Web Speech) paired with regional emergency numbers, privacy-safe `~1 km` area brief copy, and a high-contrast low-motion Field Mode toggle.


---

# Revision 5 — Citizen & Country Readiness Features + UI Polish

- **Full Multilingual UI Switcher** ([static/js/i18n.js](static/js/i18n.js)): instant top-header UI translation across English, Hindi (`हिन्दी`), Odia (`ଓଡ଼ିଆ`), and Bengali (`বাংলা`) synced with the Assistant and SOS phrasebook.
- **OSM Accessibility & 24×7 Filters + Citizen Check-Ins**: quick filters for `24×7 mapped` and `Wheelchair access` parsed directly from OpenStreetMap tags, plus signed-in timestamped facility check-ins (`GET/POST /api/services/checkins`) clearly marked as unverified citizen observations.
- **"Verify Before You Forward" Fact-Check Desk** (`#factCheckPanel`, `/api/trust/fact-checks`, `#fact-checks` in Admin): moderator-approved claim clarifications (`Official / Verified`, `False / Debunked`, `Unconfirmed / Developing`) with official source links, plus user claim submission.
- **Privacy-Safe "I Am Safe" Short-Code Check-In & Watch Zones**: 72-hour auto-expiring `LGS-XXXXXX` reunification codes (`/api/safety/checkin`) with strict PII checks and `~1 km` browser watch zones comparing hazard proximity across saved family areas.
- **Offline Shell PWA & UI Upgrade**: `/manifest.webmanifest`, `/sw.js` caching public static assets offline without touching authenticated routes, hero quick-locate city pills, `/` search shortcut, and unified modern card/header styling in [polish.css](file:///C:/Users/ASUS/.gemini/antigravity/scratch/lifegrid/static/css/polish.css).
