from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
INDEX = (ROOT / "templates" / "index.html").read_text(encoding="utf-8")
APP_JS = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
APP_PY = (ROOT / "app.py").read_text(encoding="utf-8")


class IndiaDirectoryUIStandaloneTests(unittest.TestCase):
    def test_directory_controls_cover_all_four_categories(self):
        for element_id in ("indiaDirectoryState", "indiaDirectoryCategory", "refreshIndiaDirectory", "indiaDirectoryGrid"):
            self.assertIn(f'id="{element_id}"', INDEX)
        for category in ("health", "food", "water", "shelter"):
            self.assertIn(f'<option value="{category}">', INDEX)

    def test_api_endpoint_is_local_and_does_not_proxy_external_search(self):
        self.assertIn('@app.get("/api/india-directory")', APP_PY)
        self.assertIn("get_india_directory_payload(selected_state, category)", APP_PY)
        self.assertIn("This is a source index, not a live merged facility feed.", APP_PY)

    def test_browser_loads_directory_from_lifegrid_api(self):
        self.assertIn("/api/india-directory?${params.toString()}", APP_JS)
        self.assertIn("loadIndiaDirectory()", APP_JS)
        self.assertIn("renderIndiaDirectory()", APP_JS)

    def test_source_cards_open_original_https_portals(self):
        self.assertIn('target="_blank" rel="noopener noreferrer"', APP_JS)
        self.assertIn("safeUrl(item.source_url)", APP_JS)


if __name__ == "__main__":
    unittest.main()
