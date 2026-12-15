# Browser end-to-end map checks (optional)

These drive the real WebGL map in headless Chromium with the map providers mocked, so they need
no internet. They are not part of the default `pytest` run because they need Playwright:

    pip install playwright && playwright install chromium
    python serve.py &                      # serves http://127.0.0.1:5000
    python tests/e2e/e2e_styles.py         # overlays, geodesic circle, Light/Terrain/Tilt, popup persistence
    python tests/e2e/e2e_failover.py       # primary provider down -> backup provider, overlays re-installed
    python tests/e2e/e2e_edges.py          # vendored library missing -> simplified map; mobile layout

Each script prints PASS/FAIL lines and `FAILURES 0` when everything is fine.
