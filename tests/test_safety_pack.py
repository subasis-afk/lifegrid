"""Safety Pack: page wiring, static assets, privacy properties and the JS unit tests."""
from __future__ import annotations

import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import app as lifegrid  # noqa: E402


class SafetyPackPageTests(unittest.TestCase):
    def setUp(self):
        self.client = lifegrid.app.test_client()
        self.html = self.client.get("/").get_data(as_text=True)

    def test_section_nav_and_script_are_wired(self):
        self.assertIn('id="pack"', self.html)
        self.assertIn('href="#pack"', self.html)
        self.assertIn("js/help-pack.js", self.html)
        # The pack module must load before app.js, which calls it during start-up.
        self.assertLess(self.html.index("js/help-pack.js"), self.html.index("js/app.js"))

    def test_preview_frame_is_sandboxed(self):
        self.assertIn('id="packPreview"', self.html)
        self.assertIn('sandbox="allow-same-origin allow-modals"', self.html)
        self.assertNotIn("allow-scripts", self.html.split('id="packPreview"')[1].split(">")[0])

    def test_plan_is_never_posted_to_the_server(self):
        script = (ROOT / "static" / "js" / "help-pack.js").read_text(encoding="utf-8")
        controller = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
        start = controller.index("function initSafetyPack")
        body = controller[start:controller.index("document.addEventListener('DOMContentLoaded'", start)]
        for forbidden in ("fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket"):
            self.assertNotIn(forbidden, script)
            self.assertNotIn(forbidden, body)

    def test_static_assets_are_served_and_compressed(self):
        response = self.client.get("/static/js/help-pack.js", headers={"Accept-Encoding": "gzip"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("Content-Encoding"), "gzip")

    def test_pages_with_session_tokens_are_not_compressed(self):
        response = self.client.get("/", headers={"Accept-Encoding": "gzip"})
        self.assertIsNone(response.headers.get("Content-Encoding"))


class SafetyPackJavaScriptTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
    def test_node_unit_tests_pass(self):
        result = subprocess.run(["node", str(ROOT / "tests" / "safety_pack.test.js")], capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


class ProductionHardeningTests(unittest.TestCase):
    def test_rate_limiter_purges_stale_keys_and_stays_bounded(self):
        with lifegrid.app.test_request_context("/", environ_base={"REMOTE_ADDR": "203.0.113.9"}):
            lifegrid.RATE_LIMITS.clear()
            for index in range(lifegrid._RATE_MAX_KEYS + 50):
                lifegrid.RATE_LIMITS[f"old:{index}"] = [0.0]
            lifegrid._rate_last_purge = 0.0
            self.assertTrue(lifegrid.allow_submission("probe", limit=2, window_seconds=60))
            self.assertLessEqual(len(lifegrid.RATE_LIMITS), 5)  # stale entries are gone
            self.assertTrue(lifegrid.allow_submission("probe", limit=2, window_seconds=60))
            self.assertFalse(lifegrid.allow_submission("probe", limit=2, window_seconds=60))
            lifegrid.RATE_LIMITS.clear()

    def test_database_uses_wal_mode(self):
        with lifegrid.db_connect() as db:
            self.assertEqual(db.execute("PRAGMA journal_mode").fetchone()[0].lower(), "wal")

    def test_gdacs_refresh_is_single_flight(self):
        import threading
        calls = []
        original = lifegrid._fetch_live_gdacs_uncached
        lifegrid.LIVE_CACHE.pop("gdacs", None)

        def slow_fetch():
            calls.append(1)
            import time
            time.sleep(0.15)
            lifegrid.cache_set("gdacs", [{"id": "x"}])
            return [{"id": "x"}]

        lifegrid._fetch_live_gdacs_uncached = slow_fetch
        try:
            threads = [threading.Thread(target=lifegrid.fetch_live_gdacs) for _ in range(6)]
            [t.start() for t in threads]
            [t.join() for t in threads]
        finally:
            lifegrid._fetch_live_gdacs_uncached = original
            lifegrid.LIVE_CACHE.pop("gdacs", None)
        self.assertEqual(len(calls), 1, "six concurrent visitors must trigger exactly one upstream refresh")


if __name__ == "__main__":
    unittest.main()
