from __future__ import annotations

import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from india_directory import (  # noqa: E402
    DAY_NULM_SHELTER_COUNTS,
    INDIA_STATE_UTS,
    INDIA_OFFICIAL_SOURCES,
    get_india_directory_payload,
    normalize_state,
)


class IndiaDirectoryStandaloneTests(unittest.TestCase):
    def test_all_states_and_union_territories_are_listed(self):
        self.assertEqual(len(INDIA_STATE_UTS), 36)
        self.assertEqual(len({state.casefold() for state in INDIA_STATE_UTS}), 36)

    def test_all_four_service_categories_have_official_portals(self):
        payload = get_india_directory_payload()
        self.assertEqual({source["category"] for source in payload["sources"]}, {"health", "food", "water", "shelter"})
        self.assertTrue(all(source["source_url"].startswith("https://") for source in payload["sources"]))

    def test_odisha_specific_shelter_locator_is_not_shown_for_other_states(self):
        odisha = get_india_directory_payload("Odisha", "shelter")
        bihar = get_india_directory_payload("Bihar", "shelter")
        all_india = get_india_directory_payload("All India", "shelter")
        self.assertIn("odisha_osdma_shelters", {source["id"] for source in odisha["sources"]})
        self.assertNotIn("odisha_osdma_shelters", {source["id"] for source in bihar["sources"]})
        self.assertNotIn("odisha_osdma_shelters", {source["id"] for source in all_india["sources"]})

    def test_day_nulm_table_is_a_limited_snapshot_not_live_shelter_status(self):
        payload = get_india_directory_payload("Odisha", "shelter")
        self.assertEqual(len(DAY_NULM_SHELTER_COUNTS), 32)
        self.assertEqual(payload["shelter_summary"][0]["state"], "Odisha")
        self.assertIn("ended on 30 Sep 2024", payload["shelter_program_note"])
        self.assertIn("not a live shelter locator", payload["shelter_program_note"])

    def test_states_missing_from_source_table_are_not_assumed_to_have_zero_shelters(self):
        for state in ("Arunachal Pradesh", "Ladakh", "Lakshadweep", "Dadra and Nagar Haveli and Daman and Diu"):
            payload = get_india_directory_payload(state, "shelter")
            self.assertEqual(payload["shelter_summary"], [], state)
            self.assertIn("not as zero", payload["coverage_note"])

    def test_state_aliases_normalise_without_guessing_cities(self):
        self.assertEqual(normalize_state("Orissa"), "Odisha")
        self.assertEqual(normalize_state("J&K"), "Jammu and Kashmir")
        self.assertEqual(normalize_state("NCT of Delhi"), "Delhi")
        self.assertEqual(normalize_state("Bhubaneswar"), "All India")


if __name__ == "__main__":
    unittest.main()
