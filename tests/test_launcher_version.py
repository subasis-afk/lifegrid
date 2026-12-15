from __future__ import annotations

import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "launch_lifegrid.py"
SPEC = importlib.util.spec_from_file_location("lifegrid_launcher", SCRIPT)
if SPEC is None or SPEC.loader is None:
    raise RuntimeError("Could not load LIFEGRID launcher.")
launcher = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(launcher)


class LauncherVersionTests(unittest.TestCase):
    def test_launcher_only_reuses_the_exact_current_build(self):
        original = launcher.read_health
        try:
            launcher.read_health = lambda _port: {
                "application": "LIFEGRID", "status": "ok", "version": "2.3.5"
            }
            self.assertFalse(launcher.health_check(5000))
            launcher.read_health = lambda _port: {
                "application": "LIFEGRID", "status": "ok", "version": launcher.APP_VERSION
            }
            self.assertTrue(launcher.health_check(5000))
        finally:
            launcher.read_health = original


if __name__ == "__main__":
    unittest.main()
