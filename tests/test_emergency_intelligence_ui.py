from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class EmergencyIntelligenceUITests(unittest.TestCase):
    def test_dashboard_and_filters_are_present(self):
        html = (ROOT / 'templates' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('id="emergencyIntel"', html)
        self.assertIn('id="alertLocationFilter"', html)
        self.assertIn('id="alertSeverityFilter"', html)

    def test_filters_apply_to_source_records_and_summary_is_separate(self):
        js = (ROOT / 'static' / 'js' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('state.alertLocationQuery', js)
        self.assertIn('state.alertSeverityFilter', js)
        self.assertIn("['red', 'orange']", js)
        self.assertIn('renderEmergencyIntel(state.alerts)', js)

    def test_version_matches_current_release(self):
        app = (ROOT / 'app.py').read_text(encoding='utf-8')
        launcher = (ROOT / 'scripts' / 'launch_lifegrid.py').read_text(encoding='utf-8')
        self.assertIn('APP_VERSION = "4.2.0"', app)
        self.assertIn('APP_VERSION = "4.2.0"', launcher)

if __name__ == '__main__':
    unittest.main()
