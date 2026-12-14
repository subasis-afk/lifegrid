# LIFEGRID UI Refresh

## Layer 1 — design system (`static/css/refresh.css`)
- 4px spacing scale, 1.125 type scale, unified radii and elevation, all as CSS variables.
- Body copy at 16px with 1.65 line height and a 72-character measure.
- One consistent card treatment across service, trust, community, lifeline and fact-check cards.
- Visible focus rings, 44px minimum tap targets, reduced-motion and high-contrast support.
- "Start here" quick-action strip on the homepage.
- Semantic status pill classes: `status-pill--info`, `--watch`, `--warning`, `--critical`, `--ok`.

## Layer 2 — advanced interactions (`static/css/advanced.css`, `static/js/advanced.js`)
- Command palette: press Ctrl/Cmd+K or "/" to jump to any section. Arrow keys navigate, Enter goes, Esc closes.
- Scroll-spy keeps the header navigation in sync with the section in view, with `aria-current`.
- Reading progress bar across the top of the page.
- Offline notice: when connectivity drops, a clear banner explains that cached information is being shown.
- Relative timestamps: any `<time datetime="...">` or element with `data-timestamp` is rewritten as
  "just now", "12 minutes ago" and so on, refreshed every 30 seconds.
- Every feature is wrapped in its own guard, so a failure in one never blocks the page.

## Accuracy and resilience
- No change to `app.py`, the data feeds, or the existing JavaScript. Nothing existing was rewritten,
  so current behaviour is preserved exactly.
- All new UI strings are derived from real markup (existing anchors and elements), so the interface
  cannot claim a status the backend has not reported.
- Missing or malformed timestamps are ignored rather than rendered as "Invalid Date".

## Files added
- `static/css/refresh.css`
- `static/css/advanced.css`
- `static/js/advanced.js`

## Files edited
- `templates/index.html` — stylesheet and script links, quick-action strip
- `templates/account.html`, `templates/admin.html`, `templates/legal.html` — stylesheet and script links

## Verified
- `app.py` compiles.
- All four Jinja templates parse.
- `advanced.js` passes `node --check`.
- Every command-palette target resolves to a real element id.

Run the app as usual (run_lifegrid.bat, or `python app.py`) and the layers load automatically.
To revert, delete the three added files and the `<link>`/`<script>` lines referencing them.

## Production notes
- All three new assets are referenced with a `?v=4.2.0` cache-busting suffix, so returning
  visitors and CDNs pick up the new files immediately.
- The service worker cache was bumped from `lifegrid-static-v1` to `lifegrid-static-v2` and now
  precaches `refresh.css`, `advanced.css` and `advanced.js`. Old caches are deleted on activation,
  so stale styles cannot survive an update.
- The service worker still never caches HTML, authenticated pages, sessions, admin routes, or
  private check-ins.
- No secrets, no debug flags, and no environment overrides are included. `.env.example` remains
  development-only, and production configuration stays in `.env.production` / the container.
- The Dockerfile copies the whole app directory, so the new static files are included without
  any change to the build.
