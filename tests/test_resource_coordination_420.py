from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / "app.py").read_text(encoding="utf-8")
ADMIN = (ROOT / "templates" / "admin.html").read_text(encoding="utf-8")


class ResourceCoordination420Tests(unittest.TestCase):
    def test_version_and_schema_are_present(self):
        self.assertIn('APP_VERSION = "4.2.0"', APP)
        self.assertIn("CREATE TABLE IF NOT EXISTS resource_allocations", APP)
        self.assertIn("FOREIGN KEY(resource_id) REFERENCES resource_contributions(id) ON DELETE CASCADE", APP)

    def test_only_approved_resource_offers_can_be_allocated(self):
        self.assertIn("WHERE id=? AND status='approved'", APP)
        self.assertIn("Choose an approved offer", ADMIN)

    def test_allocation_statuses_are_constrained(self):
        for status in ("planned", "in_progress", "completed", "cancelled"):
            self.assertIn(status, APP)
        self.assertIn("CHECK(progress_status IN ('planned','in_progress','completed','cancelled'))", APP)

    def test_admin_routes_require_session_and_csrf(self):
        self.assertIn('def admin_create_resource_allocation():', APP)
        self.assertIn('def admin_update_resource_allocation(allocation_id: str):', APP)
        self.assertIn('if not admin_required():', APP)
        self.assertIn('if not csrf_valid():', APP)

    def test_ui_explains_that_records_are_not_dispatch_or_verified_stock(self):
        self.assertIn('id="resource-coordination"', ADMIN)
        self.assertIn('does not reserve stock', ADMIN)
        self.assertIn('mean that help has been delivered', ADMIN)
        self.assertIn('Existing coordination records', ADMIN)


if __name__ == "__main__":
    unittest.main()
