from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class RegionalBrief400Tests(unittest.TestCase):
    def test_version_and_ui_hooks_exist(self):
        app = (ROOT / "app.py").read_text(encoding="utf-8")
        launcher = (ROOT / "scripts" / "launch_lifegrid.py").read_text(encoding="utf-8")
        html = (ROOT / "templates" / "index.html").read_text(encoding="utf-8")
        js = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn('APP_VERSION = "4.2.0"', app)
        self.assertIn('APP_VERSION = "4.2.0"', launcher)
        self.assertIn('id="regionalBriefForm"', html)
        self.assertIn('id="regionalBriefResult"', html)
        self.assertIn('function buildRegionalSituationBrief', js)
        self.assertIn("state.alertMode === 'stale'", js)
        self.assertIn('not a prediction', js)

    def test_brief_uses_loaded_records_without_invented_data(self):
        js = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn('state.alerts.filter((item)', js)
        self.assertIn('No matching GDACS records', js)
        self.assertIn('does not prove that the area has no hazard', js)

if __name__ == "__main__":
    unittest.main()
