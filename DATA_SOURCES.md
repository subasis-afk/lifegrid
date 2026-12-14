# LIFEGRID 4.2.0 — Data sources and setup guide

This guide explains which information sources can work immediately and which require access from the provider.

## Sources that do not need a LIFEGRID-specific approval value

- **GDACS global disaster events:** the World Situation refresh attempts the public GDACS events feed. The local history archive begins recording only stable event IDs LIFEGRID actually receives; it does not contain the entire history of global disasters.
- **Open-Meteo weather and city lookup:** used by the local weather section. Values are model data and should not be treated as official emergency warnings.
- **Open-Meteo / CAMS Global air quality:** LIFEGRID can show PM2.5, PM10, US AQI model index and selected pollutants for a selected city. CAMS Global is a model with about 45 km grid resolution. It is not a nearby monitor-station reading and it is not India's CPCB AQI.
- **OpenStreetMap nearby places:** these are community-mapped records and may be incomplete, outdated or misclassified. LIFEGRID does not automatically treat them as independently verified.

## India Meteorological Department (IMD)

The official IMD API reference lists district-wise warnings and district/station nowcast endpoints. The reference documents the `District` and `Station` fields as distinct values. However, the current IMD API Management Portal is an authenticated data-access gateway. The public API reference does not specify the exact authentication header name/value for the current gateway. LIFEGRID will not guess it and will not issue unauthenticated requests.

1. Create an account through the [IMD API registration page](https://api.imd.gov.in/public/register.php) and verify the account.
2. Sign in to the [IMD API Management Portal](https://api.imd.gov.in/public/index.php).
3. Contact [IMD API support](https://api.imd.gov.in/public/contact.php) and request access to the district-warning and district/station-nowcast APIs. Ask for the exact authentication header name and value format used by the API gateway. The public reference does not state this detail, so do not assume a Bearer token or a particular header name.
4. Copy the exact provider-supplied header name and value into the local `.env` file. Never paste credentials into the browser form or source code.

```ini
LIFEGRID_IMD_AUTH_HEADER_NAME=PASTE_EXACT_HEADER_NAME_FROM_IMD
LIFEGRID_IMD_AUTH_HEADER_VALUE=PASTE_EXACT_HEADER_VALUE_FROM_IMD
```

Restart LIFEGRID after editing `.env`. If IMD returns HTTP 401/403, verify the account, API permission, token validity and exact header format with IMD. LIFEGRID will not substitute a different provider's weather warning while labelling it as IMD data.

Until API access is enabled, use the official public [district-wise warning map](https://mausam.imd.gov.in/responsive/districtWiseWarningGIS.php) and [station-wise nowcast map](https://mausam.imd.gov.in/responsive/stationWiseNowcastGIS.php). These are interactive IMD pages, not API records displayed inside LIFEGRID. The [IMD API reference](https://api.imd.gov.in/public/api_reference.html) lists available endpoints and field definitions.

## NDMA SACHET CAP feed

The CAP connector requires an identifier issued to the consuming agency by NDMA. LIFEGRID does not contain an identifier and cannot create one. Read the [SACHET CAP feed page](https://sachet.ndma.gov.in/CapFeed) and the [agency integration guide](https://sachet.ndma.gov.in/docs/Integration_Guide_For_Agencies.pdf). When an authorised identifier has been issued, add this line to the local `.env` file:

```ini
LIFEGRID_SACHET_IDENTIFIER=PASTE_THE_IDENTIFIER_ISSUED_TO_YOUR_ORGANISATION
```

Replace the right-hand value with the actual provider-issued identifier. Never use the example text as a real value. Restart LIFEGRID after saving. The connector caches the CAP XML and uses ETag/If-None-Match as described by the NDMA guide. Only messages explicitly marked `Actual` and `Public` are shown. Cancellation messages suppress the alert identifiers they reference; expired, malformed, test and restricted messages are not displayed as live public alerts.

## UN OCHA ReliefWeb reports

ReliefWeb offers both a public updates website and an automated API. They have different access requirements.

- **Browse without API credentials:** open the [public ReliefWeb updates page](https://reliefweb.int/updates) and use its country/topic filters. LIFEGRID now shows this fallback automatically when no appname is configured.
- **Automated API inside LIFEGRID:** every API request needs a provider-approved `appname`. Request one through the [official ReliefWeb appname form](https://docs.google.com/forms/d/e/1FAIpQLScR5EE_SBhweLLg_2xMCnXNbT6md4zxqIB00OL0yZWyrqX_Nw/viewform). The form says official organisation email addresses are required; personal Gmail/Yahoo/Hotmail requests are not processed. For an organisation-operated installation, the adult project owner or organisation administrator should make the request.
- After approval, add the exact value to `.env`: 

```ini
LIFEGRID_RELIEFWEB_APPNAME=PASTE_THE_APPROVED_APPNAME_HERE
```

Restart LIFEGRID. An unapproved appname returns an access error; the public updates page remains available as a fallback. The API is governed by ReliefWeb terms and its source material may be owned by contributing publishers.

## Reading source statuses

- **Not checked:** the source has not been requested by this LIFEGRID installation yet.
- **Connected:** the provider returned usable records.
- **Connected · no matches:** the provider responded successfully but there were no matching records. This is not proof that no hazard exists.
- **Partially available:** one endpoint returned data while another endpoint failed.
- **Unavailable:** LIFEGRID could not retrieve or interpret the provider response.
- **Setup required:** the integration needs an identifier or appname that has not been configured.
- **Access required:** the provider did not permit the request; operator access or approval may be needed.
- **Last check is old:** a previously successful request is older than the status freshness window.

LIFEGRID is an information and assistance directory, not an emergency service or alert authority. Always open the original provider source and follow local authorities. Do not rely on modelled air quality, summaries or this application to make emergency decisions.


## LIFEGRID 3.2.0 — GDACS recovery, NASA EONET and Odisha official-directory pilot

### GDACS event data

LIFEGRID now uses the current documented GDACS Events API path `/gdacsapi/api/Events/geteventlist/events4app`, then the documented `SEARCH` endpoint, followed by the official GDACS RSS feeds (`rss_24h.xml` and `rss_7d.xml`) if the JSON endpoints are unavailable. Every record remains attributed to GDACS. Empty successful responses are distinguished from upstream failures. RSS records without coordinates remain visible in the event list but are not plotted as map markers.

GDACS API documentation: https://www.gdacs.org/gdacsapi/swagger/index.html
GDACS API quick start: https://www.gdacs.org/Documents/2025/GDACS_API_quickstart_v2.pdf
GDACS feed reference: https://www.gdacs.org/feed_reference.aspx

### NASA EONET companion feed

LIFEGRID can separately load NASA EONET v3 open natural-event metadata. These records appear in a separate card and source-status entry. EONET is not an emergency alert service and does not provide GDACS severity levels. EONET records must not be relabelled as GDACS alerts.

API: https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=100&days=30
Documentation: https://eonet.gsfc.nasa.gov/docs/v3

### Odisha official directory pilot

The first source-backed directory snapshot contains:
- the first ten visible records on page one of the Khordha District Administration hospital directory (page displayed last updated 24 Apr 2026);
- Bhubaneswar entries displayed on the Odisha Health Department empanelled private hospitals page;
- twelve Khordha-district entries from the 158-row CMRF Odisha flood/cyclone shelter infrastructure list;
- direct links to OSDMA's interactive shelter-location pages.

Sources:
- https://khordha.odisha.gov.in/en/directory/public-utilities/hospitals
- https://health.odisha.gov.in/en/healthostf/list-empanelled-private-hospitals
- https://cmrfodisha.gov.in/?q=node/5
- https://www.osdma.org/shelter-locations/
- https://www.osdma.org/preparedness/multi-purpose-cyclone-flood-shelters/

The pilot deliberately does not infer coordinates. These entries do not appear as nearby map markers. Government listing is not confirmation of current operating hours, emergency capacity, bed availability, shelter-open status, or supplies. OSDMA/CMRF shelter infrastructure records are not live shelter availability reports. The source page must be checked before relying on any listing.

This is a limited Odisha pilot, not a comprehensive national or global directory. Additional districts require source review and explicit provenance before entries are added.


## LIFEGRID 3.3.0 — India-wide official service-source finder

LIFEGRID now provides a State/UT selector and category-based directory of official portals. This intentionally routes people to the government system responsible for each service type instead of claiming that LIFEGRID has a unified, live national data feed. The endpoint `/api/india-directory` serves only local source metadata and the published DAY-NULM table snapshot; it does not call public providers on every page load.

### Healthcare — Health Facility Registry (ABDM)
- Portal: https://facility.abdm.gov.in/
- Publisher: National Health Authority, Ministry of Health and Family Welfare.
- The HFR is the national registry for health facilities including hospitals, clinics, diagnostic laboratories, imaging centres and pharmacies. PIB reported 5.36 lakh registered facilities as of 20 July 2026.
- LIFEGRID links to the public “Search for a Facility” facility registry. It does not retrieve or copy the whole HFR database. Registry listing does not confirm current opening, staffing, emergency capacity, beds, fees or specific treatment availability.

### Food distribution — NFSA and e-PDS
- NFSA PDS portal: https://nfsa.gov.in/portal/PDS_page
- e-PDS portal: https://epds.nic.in/
- Publishers: Department of Food and Public Distribution, Government of India / NIC.
- NFSA explains that PDS is a joint Central and State/UT responsibility and that operational activities, including Fair Price Shop supervision, rest with the State/UT governments. LIFEGRID directs users to those official State/UT portals.
- These portals concern the government ration-distribution system. They are not an all-purpose food-bank, soup-kitchen or emergency-meal directory. LIFEGRID does not obtain shop stock, ration entitlement or shop opening status from these gateway pages.

### Water-quality testing — Jal Jeevan Mission WQMIS
- Laboratory locator: https://ejalshakti.gov.in/WQMIS/Main/location_lab
- Publisher: Department of Drinking Water and Sanitation, Ministry of Jal Shakti, Government of India.
- The official page exposes State and District selectors for locating water-testing laboratories.
- This is a water-testing laboratory finder, not a free drinking-water distribution locator. Users must confirm hours, charges, sample requirements, available testing parameters and accreditation with the laboratory.

### Urban homeless shelters — DAY-NULM
- State-wise category report: https://nulm.gov.in/CommonReport/SUH_Rept_Get_Shelters_ByCategoryTypeStateWise.aspx
- Publisher: Ministry of Housing and Urban Affairs, Government of India.
- The report displays State/UT category counts for men, women, family, general and special shelters. LIFEGRID transcribes the 32 State/UT rows visible on the portal as a programme reference snapshot observed on 10 Dec 2026. The table does not display an effective date for each row.
- PIB reported on 30 Mar 2026 that the DAY-NULM Shelter for Urban Homeless mission period ended on 30 Sep 2024. These counts must not be treated as a live shelter locator, current opening/closing status or available capacity. LIFEGRID does not calculate a combined total across the categories.
- A State/UT missing from the displayed table is labelled “no row shown in source”; it is not assigned a zero count.

### Disaster-management resource portals
- NIDM / IDRN State Details: https://idrn.nidm.gov.in/TotalState/Index
- NDM India State/UT database: https://ndmindia.mha.gov.in/ndmi/database
- Odisha State Disaster Management Authority shelter locator: https://www.osdma.org/preparedness/multi-purpose-cyclone-flood-shelters/
- The IDRN and NDM India links are government reference portals. The Odisha portal exposes district and block selectors for multi-purpose cyclone/flood shelter infrastructure. None of these pages is interpreted by LIFEGRID as confirmation that a facility is open, safe, staffed, accepting people or has spare capacity. Follow current district and State/UT authority instructions during emergencies.

### National directory coverage and limitations
- The selector includes all 28 States and 8 Union Territories.
- The national service-source finder points to national systems that accept State/UT selection. It does not claim a uniform API, identical data fields, common refresh schedule or country-wide live search across those systems.
- Individual facility records continue to appear in LIFEGRID only when they have source provenance and are intentionally added or submitted/reviewed. No coordinates, addresses, contacts or operational status are inferred from aggregate counts.
- Official-source publication is not a guarantee of up-to-date operational availability. Open the original source and contact the provider or responsible authority before travelling. LIFEGRID is not an emergency service.


## LIFEGRID 3.4.0 — map and directory interaction
The global situation map now clusters nearby event markers and can focus individual GDACS records when their source includes valid coordinates. If detailed street-tile providers are unavailable, LIFEGRID retains an interactive simplified Natural Earth map with pan, zoom, event popups, cluster inspection, fit-all and reset controls. This simplified fallback is not a street map. Official Odisha source records still have no inferred coordinates; the “Search name and area on map” action is an approximate external text search, not a confirmed location pin.


## LIFEGRID 3.6.0 — Provider setup changes

LIFEGRID now offers a ReliefWeb public-website fallback when no approved `appname` exists. IMD requests are withheld until both an exact provider-supplied header name and value are configured. The browser form never accepts API keys. Setup links are provided for IMD registration, support, API reference, and official warning maps.


## LIFEGRID 3.6.0 — Provider access and source correction workflow

- NDMA SACHET's public website and State/UT RSS subscription page are linked directly. Direct CAP XML retrieval within LIFEGRID remains disabled unless an NDMA-issued identifier is configured. The CAP XML agency guide specifies the identifier endpoint and ETag/If-None-Match caching; LIFEGRID must retain that caching behaviour.
- ReliefWeb's public updates page is available without an API appname. Automated API search requires an approved appname on each request. The duplicate static fallback link row has been removed; the request result area owns the single fallback action group.
- Signed-in LIFEGRID users can report possible errors in the local Odisha source-backed directory. Reports are rate limited, do not accept personal phone/email/URLs in the note, and remain pending until an administrator re-checks the linked official source. The administrator action logs review state but does not alter government records.

## LIFEGRID 3.8.0 — recent snapshot recovery

- GDACS and NASA EONET retain their most recent successful in-process response for up to 24 hours when a later refresh fails.
- If that recent snapshot is served, the API and interface label it `stale` / `SAVED SNAPSHOT · NOT LIVE`; the previous successful timestamp is preserved and the source status is marked degraded.
- Snapshots older than 24 hours are not served as fallback. If there is no recent successful snapshot, the feed remains unavailable and no sample or fictional event records are substituted.
- The snapshot is held in application memory and is lost when the server process restarts. It is not a persistent archive or a substitute for checking GDACS, NASA EONET, or current official warnings.


## LIFEGRID 4.0.0 — emergency intelligence filters

The GDACS situation panel summarises records currently held by the page and supports filtering by text found in event location/details and by GDACS warning level. The location field is a text match, not geospatial proximity. The Orange/Red count is a simple count of those warning labels in the currently retrieved dataset; it is not a risk assessment.


## LIFEGRID 4.0.0 — regional situation brief
Regional summaries are derived only from the currently loaded GDACS records. They do not establish absence of hazards when no records match, do not estimate future risk, and do not replace local authority instructions.


## 4.1.0 community incident reports

Community incident reports are user-submitted information stored privately for LIFEGRID moderator review. They are not external-source observations, confirmed incidents, official warnings or emergency-service tickets. Report statuses describe LIFEGRID's internal review workflow only.


## LIFEGRID 4.2.0 — Resource coordination tracking

The administrator control room can record internal coordination plans against approved resource contribution offers. Records include a broad intended region, an administrator note, progress status and audit entries. This is not inventory management: offer quantities and current availability are not independently verified, no stock is reserved, and no provider is contacted or responder dispatched.
