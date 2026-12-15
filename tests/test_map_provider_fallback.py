from pathlib import Path
import unittest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MAP_JS = (PROJECT_ROOT / "static" / "js" / "world-map.js").read_text(encoding="utf-8")
APP_PY = (PROJECT_ROOT / "app.py").read_text(encoding="utf-8")
STYLE_CSS = (PROJECT_ROOT / "static" / "css" / "style.css").read_text(encoding="utf-8")
APP_JS = (PROJECT_ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")


class MapProviderFallbackTests(unittest.TestCase):
    def test_primary_and_independent_fallback_providers_exist(self):
        self.assertIn("https://tiles.openfreemap.org/styles/liberty", MAP_JS)
        self.assertIn("https://styles.maptoolkit.org/summer.json", MAP_JS)

    def test_map_falls_back_to_bundled_map_if_both_providers_fail(self):
        self.assertIn("switchToStaticFallback()", MAP_JS)
        self.assertIn("mountStaticFallback(container, options)", MAP_JS)
        self.assertIn("Detailed street tiles are unavailable from both map providers", MAP_JS)

    def test_backup_provider_required_logo_and_clickable_attribution_exist(self):
        self.assertIn("maptoolkit-attribution.png", MAP_JS)
        self.assertIn("maptoolkit-attribution.png", MAP_JS)
        self.assertIn("customAttribution: '', compact: false", MAP_JS)
        self.assertIn("maptoolkit-brand", STYLE_CSS)
        self.assertIn("height:24px", STYLE_CSS)

    def test_content_security_policy_allows_maptoolkit_resources(self):
        self.assertIn("https://*.maptoolkit.org", APP_PY)
        self.assertIn("https://styles.maptoolkit.org", APP_PY)

    def test_feed_offline_label_is_not_confused_with_map_offline(self):
        self.assertIn("GDACS OFFLINE", APP_JS)

    def test_version_bumped_for_stale_server_detection(self):
        self.assertIn('APP_VERSION = "4.2.0"', APP_PY)
        launcher = (PROJECT_ROOT / "scripts" / "launch_lifegrid.py").read_text(encoding="utf-8")
        self.assertIn('APP_VERSION = "4.2.0"', launcher)

    def test_global_events_cluster_and_can_be_opened_from_a_cluster(self):
        self.assertIn("function addEventCluster(items)", MAP_JS)
        self.assertIn("function makeClusterPopupContent(items, onSelect)", MAP_JS)
        self.assertIn("lifegrid-cluster-marker", MAP_JS)
        self.assertIn("map.project([Number(item.lng ?? item.lon), Number(item.lat)])", MAP_JS)

    def test_map_has_interactive_offline_fallback_controls(self):
        self.assertIn("world-map-fallback-controls", MAP_JS)
        self.assertIn("function fitAll()", MAP_JS)
        self.assertIn("pointermove", MAP_JS)
        self.assertIn("container.addEventListener('wheel'", MAP_JS)
        self.assertIn("function openPopup(items, anchor)", MAP_JS)
        self.assertIn("interactive simplified map", MAP_JS)

    def test_alert_cards_can_focus_map_and_toolbar_can_fit_events(self):
        self.assertIn('id="fitWorldEvents"', (PROJECT_ROOT / "templates" / "index.html").read_text(encoding="utf-8"))
        self.assertIn("data-focus-event=", APP_JS)
        self.assertIn("state.map?.focusEvent?.(item)", APP_JS)
        self.assertIn("state.map?.fitAll?.()", APP_JS)

    def test_official_directory_records_can_be_saved_without_fake_coordinates(self):
        self.assertIn("data-save-official-id", APP_JS)
        self.assertIn("Search name and area on map", APP_JS)
        self.assertIn("No verified coordinates in this source record", APP_JS)
        self.assertIn("saved_kind: 'official'", APP_JS)

    def test_tile_failure_reports_degraded_not_total_map_unavailability(self):
        self.assertIn("reportStreetMapStatus('degraded', 'Detailed street tiles could not be loaded", MAP_JS)

    def test_map_resizes_when_hidden_container_becomes_visible_or_changes_size(self):
        self.assertIn('new ResizeObserver((entries)', MAP_JS)
        self.assertIn('map.resize()', MAP_JS)
        self.assertIn('mapResizeObserver?.disconnect()', MAP_JS)
        self.assertIn('cancelAnimationFrame(resizeFrame)', MAP_JS)


if __name__ == "__main__":
    unittest.main()
