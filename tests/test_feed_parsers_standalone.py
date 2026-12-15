"""Pure feed-parser tests that can run without Flask or outbound network access."""
from __future__ import annotations

import ast
import hashlib
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
APP_SOURCE = (ROOT / "app.py").read_text(encoding="utf-8")
TREE = ast.parse(APP_SOURCE)
FUNCTION_NAMES = {
    "point_from_geometry",
    "_mapping_value",
    "_safe_gdacs_event_url",
    "_gdacs_category",
    "parse_gdacs_event",
    "parse_gdacs_rss",
    "parse_nasa_eonet_event",
}
FUNCTIONS = [node for node in TREE.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name in FUNCTION_NAMES]
NAMESPACE = {"hashlib": hashlib, "re": re, "ET": ET, "urlparse": urlparse}
exec(compile(ast.Module(body=FUNCTIONS, type_ignores=[]), filename="app_feed_parsers", mode="exec"), NAMESPACE)


class FeedParserTests(unittest.TestCase):
    def test_gdacs_rss_parses_event_and_keeps_missing_coordinates_empty(self):
        xml = """<?xml version='1.0'?>
        <rss version='2.0' xmlns:georss='http://www.georss.org/georss'><channel>
          <item><title>Flood event in Example Region</title>
            <guid>https://www.gdacs.org/report.aspx?eventid=12345</guid>
            <link>https://www.gdacs.org/report.aspx?eventtype=FL</link>
            <pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate>
            <category>Flood</category><description>Source supplied flood summary.</description>
          </item>
        </channel></rss>"""
        items = NAMESPACE["parse_gdacs_rss"](xml)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["category"], "Flood")
        self.assertEqual(items[0]["lat"], None)
        self.assertEqual(items[0]["lng"], None)
        self.assertTrue(items[0]["id_is_source"])
        self.assertEqual(items[0]["mode"], "live")

    def test_gdacs_rss_reads_georss_latitude_longitude_order(self):
        xml = """<rss xmlns:georss='http://www.georss.org/georss'><channel><item>
          <title>Wildfire</title><guid>fire-01</guid><link>https://www.gdacs.org/</link>
          <category>Wildfire</category><georss:point>20.30 85.80</georss:point>
        </item></channel></rss>"""
        item = NAMESPACE["parse_gdacs_rss"](xml)[0]
        self.assertAlmostEqual(item["lat"], 20.30)
        self.assertAlmostEqual(item["lng"], 85.80)

    def test_gdacs_rss_rejects_dtd_and_entity_declarations(self):
        parser = NAMESPACE["parse_gdacs_rss"]
        with self.assertRaises(ValueError):
            parser("<!DOCTYPE rss [<!ENTITY x 'unsafe'>]><rss/>")

    def test_gdacs_json_parser_keeps_zero_coordinates(self):
        item = NAMESPACE["parse_gdacs_event"]({
            "properties": {"eventid": "EQ-0", "eventtype": "EQ", "eventname": "Equator event", "latitude": 0, "longitude": 0},
            "geometry": None,
        }, allow_missing_coordinates=True)
        self.assertIsNotNone(item)
        self.assertEqual(item["lat"], 0.0)
        self.assertEqual(item["lng"], 0.0)

    def test_nasa_eonet_severe_storm_is_not_mislabeled_as_cyclone(self):
        item = NAMESPACE["parse_nasa_eonet_event"]({
            "id": "EONET_1", "title": "Severe storm", "categories": [{"title": "Severe Storms"}],
            "geometry": [{"date": "2026-12-10T10:00:00Z", "type": "Point", "coordinates": [85.8, 20.3]}],
            "sources": [],
        })
        self.assertEqual(item["category"], "Storm")
        self.assertEqual(item["severity"], "Not rated by NASA EONET")
        self.assertEqual(item["source_key"], "nasa_eonet")


if __name__ == "__main__":
    unittest.main()
