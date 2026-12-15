from pathlib import Path
import unittest


PROJECT_ROOT = Path(__file__).resolve().parents[1]
APP_JS = (PROJECT_ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
WORLD_MAP_JS = (PROJECT_ROOT / "static" / "js" / "world-map.js").read_text(encoding="utf-8")


class NearbyServiceLinkTests(unittest.TestCase):
    def test_osm_elements_are_not_exposed_as_public_detail_links(self):
        self.assertNotIn("https://www.openstreetmap.org/${osmType}/${osmId}", APP_JS)
        self.assertNotIn("OpenStreetMap record ↗", APP_JS)
        self.assertNotIn("OpenStreetMap record ↗", WORLD_MAP_JS)

    def test_osm_cards_suppress_external_element_page_link_even_for_legacy_rows(self):
        self.assertIn("function isOpenStreetMapElementUrl(value)", APP_JS)
        self.assertIn("const source = osmRecord ? '' : safeServiceSourceUrl(item.source_url);", APP_JS)
        self.assertIn("def is_openstreetmap_element_url(value: object) -> bool:", (PROJECT_ROOT / "app.py").read_text(encoding="utf-8"))

    def test_map_popups_suppress_legacy_osm_object_page_links(self):
        self.assertIn("item.is_osm || isOpenStreetMapElementUrl(item.source_url || item.url)", WORLD_MAP_JS)

    def test_directions_are_available_from_mapped_coordinates(self):
        self.assertIn("https://www.google.com/maps/dir/?api=1&destination=", APP_JS)
        self.assertIn("Get directions ↗", WORLD_MAP_JS)

    def test_fallback_area_link_does_not_redirect_to_openstreetmap(self):
        self.assertIn("Open this area in Google Maps ↗", WORLD_MAP_JS)
        self.assertNotIn("https://www.openstreetmap.org/#map=", WORLD_MAP_JS)

    def test_old_server_version_is_not_reused_by_launcher(self):
        launcher = (PROJECT_ROOT / "scripts" / "launch_lifegrid.py").read_text(encoding="utf-8")
        self.assertIn('APP_VERSION = "4.2.0"', launcher)
        self.assertIn('payload.get("version") == APP_VERSION', launcher)
        self.assertIn("start the updated release on a different free port", launcher)

    def test_openstreetmap_attribution_is_retained(self):
        self.assertIn("© OpenStreetMap contributors", APP_JS)
        self.assertIn("Map data © OpenStreetMap contributors", WORLD_MAP_JS)


if __name__ == "__main__":
    unittest.main()
