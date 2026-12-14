"""Source-aware official service portals for the LIFEGRID India directory.

This module deliberately stores portal references and a clearly dated DAY-NULM
programme snapshot. It does not invent facility addresses, coordinates, opening
hours, or service availability.
"""
from __future__ import annotations

from copy import deepcopy

INDIA_STATE_UTS = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
    "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
    "Ladakh", "Lakshadweep", "Puducherry",
]

# Sources are national portals, not a claim that LIFEGRID has imported every
# underlying record or verified the availability of a listed service.
INDIA_OFFICIAL_SOURCES = [
    {
        "id": "india_hfr",
        "category": "health",
        "category_label": "Healthcare",
        "title": "Health Facility Registry (ABDM)",
        "publisher": "National Health Authority · Ministry of Health and Family Welfare · Government of India",
        "source_url": "https://facility.abdm.gov.in/",
        "coverage": "India-wide · public and private registered health facilities",
        "record_type": "National facility registry",
        "how_to_use": "Open the registry and choose “Search for a Facility”. Search by facility name or use the registry's available location filters.",
        "source_note": "The registry includes registered hospitals, clinics, diagnostic laboratories, imaging centres, pharmacies and other health facilities. The Government reported 5.36 lakh facilities registered as of 20 Jul 2026.",
        "caveat": "A registry entry is not a guarantee of current opening hours, emergency readiness, available beds, treatments, fees or current service capacity. Contact the facility before travelling.",
        "data_date": "Registry count reported by PIB as of 20 Jul 2026; individual records may change.",
        "state_filter": True,
    },
    {
        "id": "india_nfsa_pds",
        "category": "food",
        "category_label": "Food distribution",
        "title": "National Food Security Portal — Public Distribution System",
        "publisher": "Department of Food and Public Distribution · Government of India",
        "source_url": "https://nfsa.gov.in/portal/PDS_page",
        "coverage": "India-wide · state/UT-operated Public Distribution System",
        "record_type": "Official PDS information and state/UT portal directory",
        "how_to_use": "Open the portal and select your State/UT from the state links. Use that state's official food/PDS portal to look up ration-card services and Fair Price Shop information.",
        "source_note": "NFSA explains that PDS is a joint Central/State responsibility and that operational work, including Fair Price Shop supervision, rests with State/UT Governments.",
        "caveat": "This is a government ration-distribution system, not a general food-bank or emergency-meal directory. Ration eligibility, shop details, stock and opening times must be confirmed with the relevant State/UT portal or authority.",
        "data_date": "Portal reviewed 10 Dec 2026.",
        "state_filter": True,
    },
    {
        "id": "india_epds",
        "category": "food",
        "category_label": "Food distribution",
        "title": "e-PDS Portal of India",
        "publisher": "Department of Food and Public Distribution · Government of India / NIC",
        "source_url": "https://epds.nic.in/",
        "coverage": "National gateway with links to participating State/UT PDS systems",
        "record_type": "National PDS portal gateway",
        "how_to_use": "Open the gateway and select the relevant State/UT service link where available. For state-specific Fair Price Shop records, continue to the official State/UT portal.",
        "source_note": "The portal describes the national network of Fair Price Shops used to distribute food grains and essential commodities.",
        "caveat": "State portal availability and the details exposed differ. LIFEGRID does not receive shop stock, ration entitlement or opening-status data from this gateway.",
        "data_date": "Portal reviewed 10 Dec 2026.",
        "state_filter": True,
    },
    {
        "id": "india_jjm_wqmis",
        "category": "water",
        "category_label": "Water quality",
        "title": "Jal Jeevan Mission — Water Quality Laboratory Locator",
        "publisher": "Department of Drinking Water and Sanitation · Ministry of Jal Shakti · Government of India",
        "source_url": "https://ejalshakti.gov.in/WQMIS/Main/location_lab",
        "coverage": "India-wide · State and district filters",
        "record_type": "Water-testing laboratory locator",
        "how_to_use": "Open “Laboratories Information”, select your State and District, then use Search. Check the laboratory's capabilities and current contact details on the official page.",
        "source_note": "The WQMIS public locator exposes State and District selection for drinking-water testing laboratories.",
        "caveat": "This locates water-testing laboratories; it does not identify free drinking-water distribution points or guarantee that a sample can be tested immediately. Confirm hours, charges, sample requirements and accreditation with the laboratory.",
        "data_date": "Portal reviewed 10 Dec 2026.",
        "state_filter": True,
    },
    {
        "id": "india_day_nulm_shelters",
        "category": "shelter",
        "category_label": "Urban shelter information",
        "title": "DAY-NULM — Shelter for Urban Homeless state-wise report",
        "publisher": "Ministry of Housing and Urban Affairs · Government of India",
        "source_url": "https://nulm.gov.in/CommonReport/SUH_Rept_Get_Shelters_ByCategoryTypeStateWise.aspx",
        "coverage": "State/UT-wise programme summary where the portal provides a row",
        "record_type": "Programme summary · category counts, not individual location records",
        "how_to_use": "Open the report and find your State/UT row. LIFEGRID shows the category counts visible on this official report when checked; use the Ministry/state authority for current facility details.",
        "source_note": "The official report separates men, women, family, general and special shelter categories. The underlying page does not display a clear effective date for each state row.",
        "caveat": "This is not a live shelter locator, street-address list, open/closed feed or capacity check. PIB stated the DAY-NULM Shelter for Urban Homeless mission period ended on 30 Sep 2024. Treat the counts as programme reference data only; verify current services with the State/UT authority.",
        "data_date": "Portal snapshot observed 10 Dec 2026; effective date of the displayed state rows is not stated on the page. Mission period ended 30 Sep 2024.",
        "state_filter": True,
    },
    {
        "id": "india_idrn_state_directory",
        "category": "shelter",
        "category_label": "Disaster management contacts",
        "title": "India Disaster Resource Network — State Details",
        "publisher": "National Institute of Disaster Management · Ministry of Home Affairs · Government of India",
        "source_url": "https://idrn.nidm.gov.in/TotalState/Index",
        "coverage": "States and Union Territories",
        "record_type": "Disaster resource directory gateway",
        "how_to_use": "Open State Details and choose the relevant State/UT to view the disaster-resource information made available there.",
        "source_note": "The NIDM portal publishes a State Details list for disaster-management resources.",
        "caveat": "The portal is not a promise that a shelter is open or accepting people. Resource records may be incomplete or intended for disaster-management coordination. Follow current district and State/UT authority instructions.",
        "data_date": "Portal reviewed 10 Dec 2026.",
        "state_filter": True,
    },
    {
        "id": "india_state_disaster_authorities",
        "category": "shelter",
        "category_label": "Disaster management contacts",
        "title": "NDM India — State/UT disaster-management contacts",
        "publisher": "Ministry of Home Affairs · Government of India",
        "source_url": "https://ndmindia.mha.gov.in/ndmi/database",
        "coverage": "State/UT disaster-management authority reference directory",
        "record_type": "Government contact and portal reference",
        "how_to_use": "Choose your State/UT in the government reference page, then confirm the current contact and official web address before relying on it.",
        "source_note": "The Ministry's NDM India database provides a State/UT-wise disaster-management reference listing.",
        "caveat": "Contact records on a directory page may be revised. LIFEGRID does not dispatch assistance. For urgent situations use the current official emergency instructions for your area.",
        "data_date": "Portal reviewed 10 Dec 2026; confirm contact details at source.",
        "state_filter": True,
    },
    {
        "id": "odisha_osdma_shelters",
        "category": "shelter",
        "category_label": "Disaster shelter infrastructure",
        "title": "OSDMA — Multi-purpose cyclone/flood shelter locator",
        "publisher": "Odisha State Disaster Management Authority · Government of Odisha",
        "source_url": "https://www.osdma.org/preparedness/multi-purpose-cyclone-flood-shelters/",
        "coverage": "Odisha · district and block selection",
        "record_type": "State disaster-shelter infrastructure locator",
        "how_to_use": "Choose the District and Block on the OSDMA page to view the official shelter-location information.",
        "source_note": "OSDMA publishes a district/block selector for multi-purpose cyclone and flood shelters.",
        "caveat": "Infrastructure listing does not mean that a shelter is currently open, staffed, safe, accessible or has spare capacity. Follow district administration and OSDMA directions during an event.",
        "data_date": "Portal reviewed 10 Dec 2026.",
        "state_filter": False,
        "only_state": "Odisha",
    },
]

# Counts copied from the DAY-NULM official State-wise Details table. They are
# kept by category exactly as shown and are NOT summed into a claimed total.
# Several States/UTs are not present in the source table; absence is not zero.
DAY_NULM_SHELTER_COUNTS = [
    {"state": "Andaman and Nicobar Islands", "men": 0, "women": 0, "family": 0, "general": 1, "special": 0},
    {"state": "Andhra Pradesh", "men": 17, "women": 5, "family": 0, "general": 111, "special": 0},
    {"state": "Assam", "men": 8, "women": 2, "family": 0, "general": 13, "special": 0},
    {"state": "Bihar", "men": 2, "women": 8, "family": 0, "general": 112, "special": 0},
    {"state": "Chandigarh", "men": 1, "women": 0, "family": 0, "general": 1, "special": 0},
    {"state": "Chhattisgarh", "men": 0, "women": 2, "family": 0, "general": 43, "special": 2},
    {"state": "Goa", "men": 2, "women": 1, "family": 0, "general": 2, "special": 0},
    {"state": "Gujarat", "men": 3, "women": 1, "family": 1, "general": 116, "special": 0},
    {"state": "Haryana", "men": 25, "women": 4, "family": 0, "general": 123, "special": 0},
    {"state": "Himachal Pradesh", "men": 3, "women": 1, "family": 0, "general": 34, "special": 1},
    {"state": "Jammu and Kashmir", "men": 0, "women": 0, "family": 0, "general": 1, "special": 0},
    {"state": "Jharkhand", "men": 27, "women": 11, "family": 0, "general": 22, "special": 0},
    {"state": "Karnataka", "men": 70, "women": 10, "family": 0, "general": 27, "special": 0},
    {"state": "Kerala", "men": 22, "women": 44, "family": 4, "general": 80, "special": 16},
    {"state": "Madhya Pradesh", "men": 1, "women": 2, "family": 0, "general": 117, "special": 0},
    {"state": "Maharashtra", "men": 14, "women": 7, "family": 1, "general": 68, "special": 13},
    {"state": "Manipur", "men": 0, "women": 0, "family": 0, "general": 1, "special": 0},
    {"state": "Meghalaya", "men": 0, "women": 0, "family": 0, "general": 4, "special": 0},
    {"state": "Mizoram", "men": 11, "women": 10, "family": 2, "general": 35, "special": 38},
    {"state": "Nagaland", "men": 0, "women": 0, "family": 0, "general": 3, "special": 0},
    {"state": "Delhi", "men": 92, "women": 18, "family": 18, "general": 56, "special": 7},
    {"state": "Odisha", "men": 2, "women": 1, "family": 4, "general": 39, "special": 0},
    {"state": "Puducherry", "men": 0, "women": 1, "family": 0, "general": 1, "special": 0},
    {"state": "Punjab", "men": 1, "women": 0, "family": 2, "general": 164, "special": 0},
    {"state": "Rajasthan", "men": 1, "women": 1, "family": 1, "general": 233, "special": 4},
    {"state": "Sikkim", "men": 0, "women": 1, "family": 0, "general": 2, "special": 1},
    {"state": "Tamil Nadu", "men": 16, "women": 16, "family": 1, "general": 162, "special": 92},
    {"state": "Telangana", "men": 30, "women": 38, "family": 0, "general": 109, "special": 36},
    {"state": "Tripura", "men": 1, "women": 1, "family": 0, "general": 8, "special": 1},
    {"state": "Uttar Pradesh", "men": 9, "women": 2, "family": 0, "general": 239, "special": 0},
    {"state": "Uttarakhand", "men": 3, "women": 1, "family": 0, "general": 22, "special": 0},
    {"state": "West Bengal", "men": 4, "women": 4, "family": 0, "general": 73, "special": 2},
]

STATE_ALIASES = {
    "orissa": "Odisha",
    "andaman & nicobar islands": "Andaman and Nicobar Islands",
    "andaman and nicobar": "Andaman and Nicobar Islands",
    "dadra & nagar haveli and daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
    "dadra and nagar haveli and daman diu": "Dadra and Nagar Haveli and Daman and Diu",
    "nct of delhi": "Delhi",
    "new delhi": "Delhi",
    "j&k": "Jammu and Kashmir",
    "jammu & kashmir": "Jammu and Kashmir",
    "jammu kashmir": "Jammu and Kashmir",
}


def normalize_state(state: str | None) -> str:
    raw = " ".join(str(state or "").strip().split())
    if not raw or raw.casefold() in {"all", "all india", "india"}:
        return "All India"
    alias = STATE_ALIASES.get(raw.casefold())
    if alias:
        return alias
    for known in INDIA_STATE_UTS:
        if known.casefold() == raw.casefold():
            return known
    return "All India"


def get_india_directory_payload(state: str | None = None, category: str | None = None) -> dict:
    selected_state = normalize_state(state)
    selected_category = str(category or "all").strip().casefold()
    if selected_category not in {"all", "health", "food", "water", "shelter"}:
        selected_category = "all"

    sources = []
    for source in INDIA_OFFICIAL_SOURCES:
        if selected_category != "all" and source["category"] != selected_category:
            continue
        if source.get("only_state") and selected_state != source["only_state"]:
            continue
        item = deepcopy(source)
        if selected_state != "All India":
            item["selected_state"] = selected_state
            if item["category"] in {"health", "food", "water"}:
                item["how_to_use"] = item["how_to_use"] + f" Selected location in LIFEGRID: {selected_state}."
            elif item["category"] == "shelter" and item.get("only_state") != selected_state:
                item["how_to_use"] = item["how_to_use"] + f" For {selected_state}, use the State/UT selection on the official portal."
        sources.append(item)

    shelter_rows = deepcopy(DAY_NULM_SHELTER_COUNTS)
    if selected_state != "All India":
        shelter_rows = [row for row in shelter_rows if row["state"].casefold() == selected_state.casefold()]

    return {
        "ok": True,
        "mode": "official_portal_index",
        "selected_state": selected_state,
        "selected_category": selected_category,
        "states": ["All India", *INDIA_STATE_UTS],
        "total_sources": len(sources),
        "sources": sources,
        "shelter_summary": shelter_rows,
        "shelter_summary_count": len(shelter_rows),
        "shelter_summary_source": "DAY-NULM Ministry of Housing and Urban Affairs state-wise report",
        "shelter_summary_observed": "10 Dec 2026",
        "shelter_summary_effective_date": "Not displayed on the source table",
        "shelter_program_note": "PIB reported that the DAY-NULM Shelter for Urban Homeless mission period ended on 30 Sep 2024. These state-wise category counts are programme reference data, not a live shelter locator, open/closed status, current capacity or confirmation that a shelter is operating.",
        "coverage_note": "The DAY-NULM page displays rows for 32 States/UTs. A State/UT not present in that table is shown as no row in this source, not as zero shelters.",
        "general_note": "These links open official external portals. LIFEGRID does not claim that a portal is currently reachable, that all its records are complete, or that a listed facility is open. Check the provider's original page and contact the authority before travelling.",
    }
