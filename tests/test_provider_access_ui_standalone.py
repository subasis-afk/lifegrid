from pathlib import Path
import unittest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
APP_PY = (PROJECT_ROOT / "app.py").read_text(encoding="utf-8")
APP_JS = (PROJECT_ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
HTML = (PROJECT_ROOT / "templates" / "index.html").read_text(encoding="utf-8")

class ProviderAccessUITests(unittest.TestCase):
    def test_reliefweb_api_missing_appname_returns_public_web_fallback(self):
        self.assertIn('"api_enabled": False', APP_PY)
        self.assertIn("https://reliefweb.int/updates", APP_PY)
        self.assertIn("public-website-fallback", APP_PY)
        self.assertIn("Browse public ReliefWeb updates", APP_JS)

    def test_reliefweb_appname_request_uses_official_request_form(self):
        self.assertIn("1FAIpQLScR5EE_SBhweLLg_2xMCnXNbT6md4zxqIB00OL0yZWyrqX_Nw", APP_PY)
        self.assertIn("Request an appname", APP_JS)
        self.assertIn("official organisation email", APP_JS)

    def test_imd_does_not_send_unauthenticated_requests(self):
        self.assertIn("if not authentication_headers", APP_PY)
        self.assertIn("approved account/API access", APP_PY)
        self.assertIn("**authentication_headers", APP_PY)
        self.assertIn('code = 424 if status.get("state") in {"needs_configuration", "needs_access"} else 502', APP_PY)

    def test_imd_setup_exposes_official_registration_support_and_warning_maps(self):
        for url in (
            "https://api.imd.gov.in/public/register.php",
            "https://api.imd.gov.in/public/contact.php",
            "https://mausam.imd.gov.in/responsive/districtWiseWarningGIS.php",
            "https://mausam.imd.gov.in/responsive/stationWiseNowcastGIS.php",
        ):
            self.assertIn(url, HTML)
        self.assertIn("Create IMD API account", APP_JS)
        self.assertIn("Station nowcast map", APP_JS)

    def test_provider_credentials_are_configurable_only_server_side(self):
        self.assertIn("LIFEGRID_IMD_AUTH_HEADER_NAME=", (PROJECT_ROOT / ".env.example").read_text(encoding="utf-8"))
        self.assertIn("LIFEGRID_IMD_AUTH_HEADER_VALUE=", (PROJECT_ROOT / ".env.production.example").read_text(encoding="utf-8"))
        self.assertNotIn("LIFEGRID_IMD_AUTH_HEADER_VALUE", HTML)

if __name__ == "__main__":
    unittest.main()
