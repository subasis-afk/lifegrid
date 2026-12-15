"""Tests for Revision 5: multilingual UI, citizen check-ins, fact-checks, family safe check-in, watch zones, and PWA."""
from __future__ import annotations

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import app as lifegrid  # noqa: E402


class CitizenFeaturesTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous_db_file = lifegrid.DB_FILE
        lifegrid.DB_FILE = Path(self.temp_dir.name) / "lifegrid-features-test.sqlite3"
        lifegrid.LIVE_CACHE.clear()
        lifegrid.RATE_LIMITS.clear()
        lifegrid.init_db()
        lifegrid.app.config.update(TESTING=True)
        self.client = lifegrid.app.test_client()

    def tearDown(self):
        lifegrid.DB_FILE = self.previous_db_file
        lifegrid.LIVE_CACHE.clear()
        lifegrid.RATE_LIMITS.clear()
        self.temp_dir.cleanup()

    def _register_and_login_account(self, email: str = "citizen@example.com") -> str:
        home = self.client.get("/account")
        token = re.search(r'name="csrf_token"\s+value="([^"]+)"', home.get_data(as_text=True)).group(1)
        resp = self.client.post(
            "/account",
            data={
                "action": "register",
                "account_type": "person",
                "full_name": "Asha Citizen",
                "email": email,
                "password": "StrongPassword123!",
                "confirm_password": "StrongPassword123!",
                "city": "Bhubaneswar",
                "country": "India",
                "preferred_language": "en",
                "csrf_token": token,
            },
            follow_redirects=True,
        )
        self.assertEqual(resp.status_code, 200)
        page = self.client.get("/")
        return re.search(r'<meta name="csrf-token" content="([^"]+)">', page.get_data(as_text=True)).group(1)

    def _setup_and_login_admin(self) -> str:
        admin_page = self.client.get("/admin")
        token = re.search(r'name="csrf_token"\s+value="([^"]+)"', admin_page.get_data(as_text=True)).group(1)
        resp = self.client.post(
            "/admin",
            data={
                "action": "setup",
                "username": "moderator1",
                "password": "AdminStrongPassword123!",
                "csrf_token": token,
            },
            follow_redirects=True,
        )
        self.assertEqual(resp.status_code, 200)
        return re.search(r'name="csrf_token"\s+value="([^"]+)"', resp.get_data(as_text=True)).group(1)

    def test_pwa_manifest_and_service_worker_served_safely(self):
        manifest = self.client.get("/manifest.webmanifest")
        self.assertEqual(manifest.status_code, 200)
        data = json.loads(manifest.get_data(as_text=True))
        self.assertEqual(data["short_name"], "LIFEGRID")
        self.assertEqual(data["start_url"], "/")

        sw = self.client.get("/sw.js")
        self.assertEqual(sw.status_code, 200)
        self.assertEqual(sw.headers.get("Service-Worker-Allowed"), "/")
        body = sw.get_data(as_text=True)
        self.assertIn("url.pathname.startsWith('/static/')", body)

    def test_multilingual_ui_and_feature_markup_present(self):
        resp = self.client.get("/")
        html = resp.get_data(as_text=True)
        self.assertEqual(resp.headers["Permissions-Policy"], "camera=(), microphone=(), geolocation=(self)")
        for marker in (
            'id="uiLanguageSelect"',
            "js/i18n.js",
            'id="filterOpen247"',
            'id="filterWheelchair"',
            'id="watchZonesPanel"',
            'id="heroQuickCities"',
            'id="familySafePanel"',
            'id="factCheckPanel"',
            'rel="manifest"',
        ):
            self.assertIn(marker, html)
        self.assertLess(html.index("js/i18n.js"), html.index("js/app.js"))

    def test_service_checkin_requires_auth_rejects_pii_and_returns_latest_unverified(self):
        unauth = self.client.post("/api/services/checkins", json={"service_key": "osm-node-1", "service_name": "City Clinic", "status": "open"})
        self.assertEqual(unauth.status_code, 401)

        csrf = self._register_and_login_account()
        bad_pii = self.client.post(
            "/api/services/checkins",
            headers={"X-CSRFToken": csrf},
            json={"service_key": "osm-node-1", "service_name": "City Clinic", "status": "open", "note": "Call 9876543210"},
        )
        self.assertEqual(bad_pii.status_code, 400)

        ok = self.client.post(
            "/api/services/checkins",
            headers={"X-CSRFToken": csrf},
            json={"service_key": "osm-node-1", "service_name": "City Clinic", "status": "open", "note": "Pharmacy open at gate 2"},
        )
        self.assertEqual(ok.status_code, 201)
        self.assertFalse(ok.json["checkin"]["verified"])

        lookup = self.client.get("/api/services/checkins?keys=osm-node-1,osm-node-2")
        self.assertEqual(lookup.status_code, 200)
        self.assertEqual(lookup.json["items"]["osm-node-1"]["status"], "open")
        self.assertEqual(lookup.json["items"]["osm-node-1"]["label"], "Unverified citizen check-in")

    def test_fact_check_submission_stays_hidden_until_admin_approves(self):
        csrf = self._register_and_login_account()
        sub = self.client.post(
            "/api/trust/fact-checks",
            headers={"X-CSRFToken": csrf},
            json={"claim_text": "Rumour claiming city reservoir gates failed", "region": "Khordha", "source_label": "Forwarded post"},
        )
        self.assertEqual(sub.status_code, 201)
        check_id = sub.json["id"]

        public_before = self.client.get("/api/trust/fact-checks")
        self.assertEqual(public_before.json["items"], [])

        admin_csrf = self._setup_and_login_admin()
        approve = self.client.post(
            f"/admin/fact-checks/{check_id}",
            data={
                "csrf_token": admin_csrf,
                "action": "approve",
                "verdict": "false",
                "source_label": "State Water Resources Dept",
                "source_url": "https://odisha.gov.in/water-bulletin",
                "summary": "Official engineers confirmed spillway gates are operating normally.",
            },
            follow_redirects=True,
        )
        self.assertEqual(approve.status_code, 200)

        public_after = self.client.get("/api/trust/fact-checks")
        items = public_after.json["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["verdict"], "false")
        self.assertEqual(items[0]["source_label"], "State Water Resources Dept")

    def test_family_safe_checkin_lifecycle_privacy_and_cache_headers(self):
        csrf = self._register_and_login_account()
        bad = self.client.post(
            "/api/safety/checkin",
            headers={"X-CSRFToken": csrf},
            json={"display_label": "Asha", "approximate_area": "Khordha", "status_note": "Email me at asha@example.com"},
        )
        self.assertEqual(bad.status_code, 400)

        created = self.client.post(
            "/api/safety/checkin",
            headers={"X-CSRFToken": csrf},
            json={"display_label": "A. M.", "approximate_area": "Khordha district", "status_note": "Safe at community hall"},
        )
        self.assertEqual(created.status_code, 201)
        code = created.json["checkin"]["lookup_code"]
        self.assertRegex(code, r"^LGS-[A-F0-9]{6}$")

        # Public lookup by exact code succeeds and has no-store private Cache-Control
        found = self.client.get(f"/api/safety/checkin/{code}")
        self.assertEqual(found.status_code, 200)
        self.assertIn("no-store", found.headers.get("Cache-Control", ""))
        self.assertEqual(found.json["checkin"]["approximate_area"], "Khordha district")

        invalid_fmt = self.client.get("/api/safety/checkin/BADCODE")
        self.assertEqual(invalid_fmt.status_code, 400)

        deleted = self.client.post(f"/api/safety/checkin/{code}/delete", headers={"X-CSRFToken": csrf}, json={})
        self.assertEqual(deleted.status_code, 200)
        after_delete = self.client.get(f"/api/safety/checkin/{code}")
        self.assertEqual(after_delete.status_code, 404)


if __name__ == "__main__":
    unittest.main()
