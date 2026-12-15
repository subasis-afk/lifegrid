"""Tests for map accuracy fixes and distinguishing LIFEGRID features."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import app as lifegrid  # noqa: E402

MAP_JS = (ROOT / "static" / "js" / "world-map.js").read_text(encoding="utf-8")
APP_JS = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
GEO_JS = (ROOT / "static" / "js" / "map-geo.js").read_text(encoding="utf-8")
POLISH_CSS = (ROOT / "static" / "css" / "polish.css").read_text(encoding="utf-8")


class MapAccuracyAndLifecycleTests(unittest.TestCase):
    def test_circular_markers_use_center_anchor_and_safe_hover_scale(self):
        self.assertIn("new maplibregl.Marker({ element, anchor: 'center' })", MAP_JS)
        self.assertNotIn("anchor: markerType === 'user' ? 'center' : 'bottom'", MAP_JS)
        self.assertIn("scale:1.18", POLISH_CSS)

    def test_focus_event_redraws_and_opens_popup_when_unclustering(self):
        start = MAP_JS.index("focusEvent(item) {")
        block = MAP_JS[start:MAP_JS.index("fitAll() {", start)]
        self.assertIn("closeAllPopups()", block)
        self.assertIn("if (!entry) { drawKey = ''; drawMapMarkers(); entry = findEventEntry(item); }", block)
        self.assertIn("if (entry && !entry.marker.getPopup?.()?.isOpen?.()) entry.marker.togglePopup();", block)

    def test_focus_location_preserves_gps_accuracy(self):
        block = MAP_JS[MAP_JS.index("focusLocation(latitude"):MAP_JS.index("focusPoint(item)")]
        self.assertIn("keptAccuracy", block)
        self.assertIn("current.userLocation = { lat, lng, accuracy: keptAccuracy };", block)
        self.assertIn("state.nearbyMap.focusLocation(state.userLocation.lat, state.userLocation.lng, state.nearbyRadiusKm, state.userLocation.accuracy)", APP_JS)

    def test_map_filter_handler_does_not_bind_fit_or_refresh_buttons(self):
        self.assertNotIn("$$('.map-control').forEach", APP_JS)
        self.assertIn("$$('.map-control[data-map-filter]').forEach", APP_JS)

    def test_radius_reexpansion_uses_cached_raw_services(self):
        self.assertIn("osmFetchedRadius", APP_JS)
        self.assertIn("osmRawServices", APP_JS)

    def test_fallback_upgrade_cleans_up_previous_listeners(self):
        upgrade = MAP_JS[MAP_JS.index("mapReady.then((lib)"):MAP_JS.index("fallback.render =")]
        self.assertIn("originalDestroy()", upgrade)

    def test_antimeridian_safe_geometry_helpers_exist(self):
        for symbol in ("unwrapRing", "clusterCenter", "withinBounds", "pathDistanceKm", "roundCoords", "nearestByCategory"):
            self.assertIn(symbol, GEO_JS)


class DistinguishingFeaturesTests(unittest.TestCase):
    def setUp(self):
        self.client = lifegrid.app.test_client()
        self.html = self.client.get("/").get_data(as_text=True)

    def test_unique_feature_containers_and_controls_are_rendered(self):
        for element_id in (
            'id="fieldModeToggle"',
            'id="toggleNasaOnMap"',
            'id="localHazardRadar"',
            'id="lifelineRadar"',
            'id="toggleSightlines"',
            'id="copyAreaSummary"',
            'id="sosQuickCard"',
            'id="sosRegionSelect"',
            'id="sosPhraseLang"',
        ):
            self.assertIn(element_id, self.html)
        self.assertIn('data-region-jump="india"', self.html)

    def test_interactive_map_tools_and_cross_links_exist(self):
        for hook in ("dataset.pickCenter", "dataset.measure", "dataset.recenter", "lg-sightlines", "lg-measure-line", "lifegrid-find-help-at", "lifegrid-map-pick-location"):
            self.assertIn(hook, MAP_JS)
        for fn in ("computeLifelineSightlines", "renderLifelineRadar", "renderLocalHazardRadar", "jumpToFindHelpAt", "copyAreaSummary", "initSosQuickCard", "setFieldMode"):
            self.assertIn(fn, APP_JS)

    def test_db_connect_closes_on_context_exit(self):
        conn = lifegrid.db_connect()
        self.assertIsInstance(conn, lifegrid._ClosingConnection)
        conn.close()


if __name__ == "__main__":
    unittest.main()
