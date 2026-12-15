from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
INDEX = (ROOT / "templates" / "index.html").read_text(encoding="utf-8")
APP_JS = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
APP_PY = (ROOT / "app.py").read_text(encoding="utf-8")
ADMIN = (ROOT / "templates" / "admin.html").read_text(encoding="utf-8")


class Release360StandaloneTests(unittest.TestCase):
    def test_reliefweb_static_fallback_actions_are_not_duplicated(self):
        self.assertEqual(INDEX.count('href="https://reliefweb.int/updates"'), 1)
        self.assertIn("public_search_url", APP_JS)
        self.assertIn("Browse public ReliefWeb updates", APP_JS)

    def test_sachet_public_portal_and_state_rss_paths_are_visible_without_cap_identifier(self):
        self.assertIn("{% if sachet_feed_configured %}", INDEX)
        self.assertIn("https://sachet.ndma.gov.in/", INDEX)
        self.assertIn("https://sachet.ndma.gov.in/CapFeed", INDEX)
        self.assertIn("Integration_Guide_For_Agencies.pdf", INDEX)
        self.assertIn("sachet_feed_configured=bool(SACHET_CAP_IDENTIFIER)", APP_PY)

    def test_sachet_cap_xml_requires_identifier_and_keeps_etag(self):
        self.assertIn('if not SACHET_CAP_IDENTIFIER:', APP_PY)
        self.assertIn('headers["If-None-Match"]', APP_PY)
        self.assertIn("NDMA's public portal shows current alerts", INDEX)

    def test_official_directory_correction_report_is_signed_in_and_csrf_protected(self):
        self.assertIn('@app.post("/api/official-directory/reports")', APP_PY)
        self.assertIn('if not account:', APP_PY[APP_PY.index('def submit_official_directory_report'):APP_PY.index('@app.get("/api/india-directory")')])
        self.assertIn('if not json_csrf_valid():', APP_PY[APP_PY.index('def submit_official_directory_report'):APP_PY.index('@app.get("/api/india-directory")')])
        self.assertIn('official_directory_reports', APP_PY)

    def test_official_directory_correction_report_has_client_form_and_admin_queue(self):
        self.assertIn('data-directory-report-form', APP_JS)
        self.assertIn("/api/official-directory/reports", APP_JS)
        self.assertIn('id="directory-reports"', ADMIN)
        self.assertIn('admin_review_directory_report', APP_PY)

    def test_reports_do_not_modify_authoritative_source_records_automatically(self):
        report_fn = APP_PY[APP_PY.index('def submit_official_directory_report'):APP_PY.index('@app.get("/api/india-directory")')]
        self.assertIn("has not been changed", report_fn)
        admin_fn = APP_PY[APP_PY.index('def admin_review_directory_report'):APP_PY.index('@app.post("/admin/content/') ]
        self.assertIn("official_directory_reports", admin_fn)
        self.assertIn('moderation_log', admin_fn)


if __name__ == "__main__":
    unittest.main()
