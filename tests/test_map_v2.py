"""Map v2: self-hosted MapLibre, geometry module, overlays, basemaps and clustering (static checks + Node tests)."""
from __future__ import annotations

import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import app as lifegrid  # noqa: E402

MAP_JS = (ROOT / "static" / "js" / "world-map.js").read_text(encoding="utf-8")
APP_JS = (ROOT / "static" / "js" / "app.js").read_text(encoding="utf-8")
GEO_JS = (ROOT / "static" / "js" / "map-geo.js").read_text(encoding="utf-8")
LOADER_JS = (ROOT / "static" / "js" / "maplibre-loader.js").read_text(encoding="utf-8")


class SelfHostedMapLibreTests(unittest.TestCase):
    def setUp(self):
        self.client = lifegrid.app.test_client()

    def test_vendored_files_are_present_licensed_and_served(self):
        folder = ROOT / "static" / "vendor" / "maplibre-gl"
        for name in ("maplibre-gl.mjs", "maplibre-gl-worker.mjs", "maplibre-gl.css", "LICENSE.txt", "README.txt"):
            self.assertTrue((folder / name).is_file(), name)
        module = self.client.get("/static/vendor/maplibre-gl/maplibre-gl.mjs")
        self.assertEqual(module.status_code, 200)
        self.assertIn("javascript", module.mimetype)  # ES modules require a JavaScript MIME type

    def test_no_third_party_script_host_remains(self):
        html = self.client.get("/").get_data(as_text=True)
        self.assertNotIn("unpkg.com", html)
        self.assertNotIn("unpkg.com", LOADER_JS)
        policy = self.client.get("/").headers["Content-Security-Policy"]
        self.assertNotIn("unpkg.com", policy)
        self.assertIn("script-src 'self';", policy)

    def test_loader_imports_the_vendored_module(self):
        self.assertIn("../vendor/maplibre-gl/maplibre-gl.mjs", LOADER_JS)

    def test_terrain_host_is_allowed_for_tiles_only(self):
        policy = self.client.get("/").headers["Content-Security-Policy"]
        directives = {part.strip().split(" ")[0]: part for part in policy.split(";") if part.strip()}
        self.assertIn("https://s3.amazonaws.com", directives["img-src"])
        self.assertIn("https://s3.amazonaws.com", directives["connect-src"])
        self.assertNotIn("s3.amazonaws.com", directives["script-src"])


class MapV2WiringTests(unittest.TestCase):
    def test_geometry_script_loads_before_the_map_renderer(self):
        html = lifegrid.app.test_client().get("/").get_data(as_text=True)
        self.assertLess(html.index("js/map-geo.js"), html.index("js/world-map.js"))

    def test_local_map_enables_tilt_and_overlays(self):
        self.assertIn("mode: 'local'", APP_JS)
        self.assertIn("maxPitch: isLocal ? 70 : 0", MAP_JS)
        for layer in ("lg-search-line", "lg-rings-line", "lg-accuracy-fill", "lg-halo", "lg-hillshade"):
            self.assertIn(layer, MAP_JS)

    def test_overlays_are_reinstalled_whenever_the_style_changes(self):
        # setStyle() (backup provider, Light, Terrain) wipes custom layers; this hook restores them.
        self.assertIn("map.on('style.load', () => { installOverlays(); applyTerrain(); setOverlayData(); });", MAP_JS)

    def test_dense_services_are_clustered_and_culled(self):
        self.assertIn("function addServiceCluster(items)", MAP_JS)
        self.assertIn("SERVICE_CLUSTER_MIN", MAP_JS)
        self.assertIn("paddedBounds()", MAP_JS)

    def test_gps_accuracy_is_passed_to_the_map_but_never_sent_anywhere(self):
        self.assertIn("accuracyMetres", APP_JS)
        self.assertIn("never sent anywhere", APP_JS)
        # The accuracy value must not leak into the map-data request or the cached/stored records.
        query_builder = APP_JS[APP_JS.index("const query = `[out:json]"):][:400]
        self.assertNotIn("accuracy", query_builder)
        cache_writer = APP_JS[APP_JS.index("function writeOsmCache"):][:500]
        self.assertNotIn("accuracy", cache_writer)

    def test_motion_preferences_are_respected(self):
        self.assertIn("prefers-reduced-motion: reduce", MAP_JS)
        self.assertIn("motionMs(", MAP_JS)

    def test_geometry_module_has_no_dom_or_network_access(self):
        for forbidden in ("document.", "window.", "fetch(", "XMLHttpRequest"):
            self.assertNotIn(forbidden, GEO_JS.split("(function (root, factory)")[1].replace("root.LifegridGeo = api", ""))


class MapGeometryNodeTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node.js is not installed")
    def test_node_unit_tests_pass(self):
        result = subprocess.run(["node", str(ROOT / "tests" / "map_geo.test.js")], capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
