from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
APP_PY = (ROOT / "app.py").read_text(encoding="utf-8")
APP_JS = (ROOT / "static/js/app.js").read_text(encoding="utf-8")
MAP_JS = (ROOT / "static/js/world-map.js").read_text(encoding="utf-8")
INDEX = (ROOT / "templates/index.html").read_text(encoding="utf-8")
CSS = (ROOT / "static/css/style.css").read_text(encoding="utf-8")


class SourceStatusUITests(unittest.TestCase):
    def test_public_status_endpoint_is_present_and_does_not_probe_upstreams(self):
        self.assertIn("@app.get(\"/api/status/sources\")", APP_PY)
        self.assertIn("source_status_snapshot()", APP_PY)
        self.assertIn("does not probe upstreams", APP_PY)

    def test_trust_centre_has_source_status_panel(self):
        self.assertIn('id="sourceStatusGrid"', INDEX)
        self.assertIn('id="refreshSourceStatus"', INDEX)
        self.assertIn(".source-status-grid", CSS)

    def test_browser_reports_overpass_source_outcomes(self):
        self.assertIn("setSourceStatus('osm_directory'", APP_JS)
        self.assertIn("state: state.osmServices.length ? 'available' : 'empty'", APP_JS)

    def test_missing_event_coordinates_are_not_drawn_at_zero_zero(self):
        self.assertIn("rawLatitude === null", MAP_JS)
        self.assertIn("rawLongitude === null", MAP_JS)
        self.assertIn("Do not turn missing source coordinates", MAP_JS)

    def test_stage_32_connectors_are_listed_as_separate_sources(self):
        self.assertIn("nasa_eonet", APP_PY)
        self.assertIn("odisha_official_directories", APP_PY)
        self.assertIn('id="nasaEonetResult"', INDEX)
        self.assertIn('id="officialDirectoryGrid"', INDEX)

    def test_map_provider_reports_loading_and_fallback_outcomes(self):
        self.assertIn("reportStreetMapStatus('checking'", MAP_JS)
        self.assertIn("reportStreetMapStatus('degraded'", MAP_JS)
        self.assertIn("lifegrid-source-status", MAP_JS)


if __name__ == "__main__":
    unittest.main()
