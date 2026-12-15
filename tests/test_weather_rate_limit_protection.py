import importlib.util
import pathlib
import sys
import threading
import time
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import app


class WeatherRateLimitProtectionTests(unittest.TestCase):
    def setUp(self):
        app.LIVE_CACHE.clear()
        app.WEATHER_RATE_LIMITED_UNTIL = 0.0

    def test_successful_cache_is_reused_without_upstream_call(self):
        payload = {"place": "Barbil", "temperature": 25, "updated_at": "2026-12-15T10:00"}
        app.cache_set("weather:barbil", payload)
        with patch.object(app, "_fetch_weather_for_city") as fetch:
            result = app.get_weather_for_city("Barbil")
        fetch.assert_not_called()
        self.assertTrue(result["cached"])
        self.assertFalse(result["stale"])

    def test_429_uses_last_successful_snapshot_and_starts_cooldown(self):
        payload = {"place": "Barbil", "temperature": 25, "updated_at": "2026-12-15T10:00"}
        app.cache_set("weather:barbil", payload)
        error = requests_error_429()
        with patch.object(app, "_fetch_weather_for_city", side_effect=error):
            result = app.get_weather_for_city("Barbil")
        self.assertEqual(result["temperature"], 25)
        self.assertTrue(result["stale"])
        self.assertIn("last successful", result["cache_note"])
        self.assertGreater(app.WEATHER_RATE_LIMITED_UNTIL, time.time())

    def test_cooldown_avoids_upstream_call(self):
        app.WEATHER_RATE_LIMITED_UNTIL = time.time() + 60
        with patch.object(app, "_fetch_weather_for_city") as fetch:
            with self.assertRaises(Exception):
                app.get_weather_for_city("Barbil")
        fetch.assert_not_called()


def requests_error_429():
    import requests
    response = requests.Response()
    response.status_code = 429
    error = requests.HTTPError("429 Client Error: Too Many Requests")
    error.response = response
    return error


if __name__ == "__main__":
    unittest.main()
