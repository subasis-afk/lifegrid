from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / "app.py").read_text(encoding="utf-8")
JS = (ROOT / "static/js/app.js").read_text(encoding="utf-8")


class StaleFeedRecoveryTests(unittest.TestCase):
    def test_stale_cache_has_a_finite_age_limit(self):
        self.assertIn("STALE_CACHE_MAX_AGE_SECONDS = 24 * 60 * 60", APP)
        self.assertIn("def cache_get_stale(", APP)
        self.assertIn("if age_seconds > max_age", APP)

    def test_stale_snapshot_does_not_overwrite_last_success_time(self):
        self.assertIn("stale_snapshot: bool = False", APP)
        self.assertIn("and not stale_snapshot", APP)
        self.assertIn('stale_snapshot=True', APP)

    def test_gdacs_fallback_is_explicitly_not_live(self):
        self.assertIn('stale = cache_get_stale("gdacs")', APP)
        self.assertIn('set_source_status("gdacs", "degraded", stale_detail', APP)
        self.assertIn('"mode": mode', APP)
        self.assertIn("SAVED SNAPSHOT · NOT LIVE", JS)

    def test_nasa_fallback_preserves_metadata_disclaimer(self):
        self.assertIn('stale = cache_get_stale("nasa_eonet")', APP)
        self.assertIn('set_source_status("nasa_eonet", "degraded", stale_detail', APP)
        self.assertIn("not an alert service", APP)

    def test_frontend_never_calls_stale_snapshot_live(self):
        self.assertIn("state.alertMode === 'stale' ? 'SAVED SNAPSHOT · NOT LIVE'", JS)
        self.assertIn("data.mode === 'stale' ? 'degraded'", JS)

    def test_release_version_is_bumped_in_server_and_launcher(self):
        self.assertIn('APP_VERSION = "4.2.0"', APP)
        launcher = (ROOT / "scripts/launch_lifegrid.py").read_text(encoding="utf-8")
        self.assertIn('APP_VERSION = "4.2.0"', launcher)


if __name__ == "__main__":
    unittest.main()
