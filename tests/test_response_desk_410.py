from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ResponseDesk410Tests(unittest.TestCase):
    def test_database_and_api_workflow_exist(self):
        app = (ROOT / "app.py").read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS emergency_incident_reports", app)
        self.assertIn("@app.post(\"/api/response/reports\")", app)
        self.assertIn("@app.get(\"/api/response/reports/mine\")", app)
        self.assertIn("@app.post(\"/admin/response-reports/<int:report_id>\")", app)
        self.assertIn("WHERE account_id=?", app)
        self.assertIn("incident_report_text_is_private_safe", app)
        self.assertIn("/api/response/reports", app[app.index("@app.after_request"):app.index('@app.get("/api/alerts")')])

    def test_report_form_is_private_and_not_dispatch(self):
        html = (ROOT / "templates" / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="incidentReportForm"', html)
        self.assertIn('id="myIncidentReports"', html)
        self.assertIn("not an emergency service", html.lower())
        self.assertIn("approximate area", html.lower())
        form = html.split('<form id="incidentReportForm"', 1)[1].split('</form>', 1)[0]
        self.assertNotIn('name="lat"', form)
        self.assertNotIn('name="lng"', form)

    def test_frontend_and_admin_controls_are_connected(self):
        js = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
        admin = (ROOT / "templates" / "admin.html").read_text(encoding="utf-8")
        self.assertIn("/api/response/reports", js)
        self.assertIn("loadIncidentReports", js)
        self.assertIn('id="response-reports"', admin)
        self.assertIn("pending_incident_reports", admin)
        self.assertIn("{{ stats.incident_reports_open }}", admin)

    def test_version_is_410(self):
        app = (ROOT / "app.py").read_text(encoding="utf-8")
        launcher = (ROOT / "scripts" / "launch_lifegrid.py").read_text(encoding="utf-8")
        self.assertIn('APP_VERSION = "4.2.0"', app)
        self.assertIn('APP_VERSION = "4.2.0"', launcher)
        self.assertIn("LIFEGRID 4.2.0", (ROOT / "VERSION.txt").read_text(encoding="utf-8"))

if __name__ == "__main__":
    unittest.main()
