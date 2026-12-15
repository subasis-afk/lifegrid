(() => {
  'use strict';

  const state = {
    alerts: [], services: [], community: [],
    serviceCategory: 'all', serviceQuery: '', globalQuery: '', alertLocationQuery: '', alertSeverityFilter: 'all', mapFilter: 'all',
    map: null, nearbyMap: null, markers: [], alertMode: 'unavailable', officialDirectoryItems: [], officialDirectorySources: [], indiaDirectoryData: null, nasaEonetItems: [], osmServices: [], osmRawServices: [], osmLoading: false, osmError: '', osmProvider: '', osmLastKey: '', osmLastRadius: 0, osmFetchedRadius: 0, osmLastFetchedAt: 0, osmRequestId: 0, osmController: null, citySearchMatches: [], savedIds: readSavedIds(), userLocation: null, userLocationLabel: '', nearbyRadiusKm: 25, filterOpen247: false, filterWheelchair: false, serviceCheckins: {}, factChecks: [], watchZones: readWatchZones(), uiLanguage: 'en', showNasaOnMap: false, showSightlines: true, fieldMode: false, assistantHistory: [], sourceStatuses: {}, notifications: [], notificationPrefs: null, notificationCheckRunning: false
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const SOURCE_CATALOG = [
    { id: 'database', name: 'LIFEGRID database', provider: 'Local database', description: 'Accounts, reviewed listings and application records.' },
    { id: 'gdacs', name: 'Global disaster events', provider: 'GDACS', description: 'Current global disaster event records.' },
    { id: 'nasa_eonet', name: 'Additional global natural events', provider: 'NASA EONET v3', description: 'Curated natural-event metadata; not an emergency alert service.' },
    { id: 'odisha_official_directories', name: 'Odisha official directory references', provider: 'Khordha / Odisha Health / OSDMA / CMRF', description: 'Locally bundled official listings; service operation and capacity are not confirmed.' },
    { id: 'india_official_resource_index', name: 'India official service-source finder', provider: 'ABDM / NFSA / Jal Jeevan Mission / DAY-NULM / NIDM', description: 'Official portal links and programme reference data; this is not a merged live national facility database.' },
    { id: 'open_meteo_geocoding', name: 'City search', provider: 'Open-Meteo Geocoding', description: 'Resolves a city name to a map location.' },
    { id: 'open_meteo_weather', name: 'Current weather', provider: 'Open-Meteo Forecast', description: 'Current model conditions for a selected city.' },
    { id: 'open_meteo_air_quality', name: 'Air quality model', provider: 'Open-Meteo / CAMS Global', description: 'Modelled pollutant concentrations; not CPCB station readings.' },
    { id: 'imd_district_warnings', name: 'India district weather warnings', provider: 'India Meteorological Department', description: 'IMD API results require provider-issued account/API access; official interactive warning maps remain available.' },
    { id: 'sachet_cap', name: 'India national disaster alerts', provider: 'NDMA SACHET CAP / public RSS', description: 'Public NDMA alerts and State/UT RSS options are available at SACHET; direct CAP XML ingestion inside LIFEGRID requires an authorised identifier.' },
    { id: 'reliefweb', name: 'Humanitarian reports', provider: 'UN OCHA ReliefWeb', description: 'Browse the public ReliefWeb updates website; automated results require an approved appname.' },
    { id: 'gdacs_archive', name: 'LIFEGRID event history', provider: 'Local GDACS observations', description: 'Events observed by this installation; not a complete historic catalogue.' },
    { id: 'osm_directory', name: 'Nearby mapped services', provider: 'OpenStreetMap Overpass', description: 'Community-mapped service locations around your chosen area.' },
    { id: 'street_map', name: 'Detailed street map', provider: 'OpenFreeMap / Maptoolkit', description: 'Map tiles used for streets and local place context.' }
  ];
  const SOURCE_STATE_LABELS = {
    not_checked: 'Not checked', checking: 'Checking…', available: 'Connected', stale: 'Last check is old',
    empty: 'Connected · no matches', degraded: 'Partially available', unavailable: 'Unavailable', needs_configuration: 'Setup required', needs_access: 'Access required'
  };

  function sourceCheckedLabel(value) {
    if (!value) return 'No check this session';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString();
  }

  function setSourceStatus(id, update = {}) {
    const previous = state.sourceStatuses[id] || { id, state: 'not_checked' };
    state.sourceStatuses[id] = {
      ...previous,
      ...update,
      id,
      checked_at: update.checked_at || (update.state && update.state !== 'not_checked' ? new Date().toISOString() : previous.checked_at || null)
    };
    renderSourceStatuses();
  }

  function renderSourceStatuses() {
    const host = $('#sourceStatusGrid');
    if (!host) return;
    host.innerHTML = SOURCE_CATALOG.map((meta) => {
      const item = state.sourceStatuses[meta.id] || { state: 'not_checked' };
      let stateKey = item.state || 'not_checked';
      if (['available', 'empty', 'degraded'].includes(stateKey) && item.checked_at) {
        const checkedTime = new Date(item.checked_at).getTime();
        if (Number.isFinite(checkedTime) && Date.now() - checkedTime > 30 * 60 * 1000) stateKey = 'stale';
      }
      const status = SOURCE_STATE_LABELS[stateKey] || 'Not checked';
      const detail = item.detail || meta.description;
      const checked = sourceCheckedLabel(item.checked_at);
      const duration = Number.isFinite(Number(item.duration_ms)) ? ` · ${Math.round(Number(item.duration_ms))} ms` : '';
      const code = item.status_code ? ` · HTTP ${Number(item.status_code)}` : '';
      return `<article class="source-status-card">
        <div class="source-status-card-top"><strong>${escapeHtml(meta.name)}</strong><span class="source-health-pill source-${escapeHtml(stateKey)}">${escapeHtml(status)}</span></div>
        <span class="source-status-provider">${escapeHtml(item.provider || meta.provider)}</span>
        <p>${escapeHtml(detail)}</p>
        <small>Last checked: ${escapeHtml(checked)}${escapeHtml(duration)}${escapeHtml(code)}</small>
      </article>`;
    }).join('');
    const latest = SOURCE_CATALOG.map((meta) => state.sourceStatuses[meta.id]?.checked_at).filter(Boolean).sort().at(-1);
    const updated = $('#sourceStatusUpdated');
    if (updated) updated.textContent = latest ? `Latest recorded check: ${sourceCheckedLabel(latest)}. Statuses are local observations, not an uptime guarantee.` : 'No external source has been checked in this page session yet.';
  }

  async function loadSourceStatuses() {
    try {
      const data = await fetchJson('/api/status/sources');
      (data.items || []).forEach((item) => setSourceStatus(item.id, item));
      renderSourceStatuses();
      return data;
    } catch (_error) {
      setSourceStatus('database', { state: 'unavailable', detail: 'The LIFEGRID status endpoint could not be reached.' });
      return null;
    }
  }

  window.addEventListener('lifegrid-source-status', (event) => {
    const detail = event.detail || {};
    if (detail.id) setSourceStatus(detail.id, detail);
  });

  function readWatchZones() {
    try {
      const value = JSON.parse(localStorage.getItem('lifegrid-watch-zones') || '[]');
      return Array.isArray(value) ? value.slice(0, 3) : [];
    } catch (_error) { return []; }
  }

  function persistWatchZones() {
    try { localStorage.setItem('lifegrid-watch-zones', JSON.stringify(state.watchZones.slice(0, 3))); }
    catch (_error) { /* optional */ }
  }

  function readSavedIds() {
    try {
      const value = JSON.parse(localStorage.getItem('lifegrid-saved-services') || '[]');
      return Array.isArray(value) ? value : [];
    } catch (_error) { return []; }
  }

  function persistSavedIds() {
    try { localStorage.setItem('lifegrid-saved-services', JSON.stringify(state.savedIds)); }
    catch (_error) { showToast('Browser storage is unavailable.'); }
    updateSavedCount();
  }

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, { headers: { Accept: 'application/json', ...(options.headers || {}) }, ...options });
    let payload;
    try { payload = await response.json(); }
    catch (_error) { throw new Error(`The server returned an unreadable response (${response.status}).`); }
    if (!response.ok || payload.ok === false) throw new Error(payload.error || `Request failed (${response.status}).`);
    return payload;
  }

  async function postJson(url, data) {
    return fetchJson(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  }

  function csrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.content || '';
    return { 'Content-Type': 'application/json', 'X-CSRFToken': token };
  }

  async function notificationRequest(url, method = 'POST', data = {}) {
    return fetchJson(url, { method, headers: csrfHeaders(), body: method === 'GET' ? undefined : JSON.stringify(data) });
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ''));
      return ['http:', 'https:'].includes(url.protocol) && !isOpenStreetMapElementUrl(url.href) ? url.href : '';
    } catch (_error) { return ''; }
  }

  function isOpenStreetMapElementUrl(value) {
    try {
      const url = new URL(String(value || ''));
      const host = url.hostname.toLowerCase().replace(/\.$/, '');
      return ['openstreetmap.org', 'www.openstreetmap.org', 'osm.org', 'www.osm.org'].includes(host)
        && /^\/(node|way|relation)\/\d+(?:\/|$)/i.test(url.pathname);
    } catch (_error) { return false; }
  }

  function safeServiceSourceUrl(value) {
    // Old databases may retain a source_url pointing to an OSM object page.
    // Those pages are not service-detail pages and may return HTTP 429.
    return isOpenStreetMapElementUrl(value) ? '' : safeUrl(value);
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function setFeedback(selector, message, isError = false) {
    const element = $(selector);
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('is-error', isError);
    element.classList.add('visible');
  }

  const categoryMeta = {
    health: { label: 'Health', icon: '✚' }, food: { label: 'Food support', icon: '◉' },
    shelter: { label: 'Shelter', icon: '⌂' }, water: { label: 'Water', icon: '≈' },
    support: { label: 'Community support', icon: '◇' }
  };

  function renderNasaEonetEvents() {
    const host = $('#nasaEonetResult');
    if (!host) return;
    if (!state.nasaEonetItems.length) {
      const status = state.sourceStatuses.nasa_eonet?.state;
      host.innerHTML = status === 'unavailable'
        ? '<div class="integration-empty">NASA EONET could not be reached. No sample natural events are shown. Try Refresh later or open the official NASA source.</div>'
        : '<div class="integration-empty">NASA EONET returned no open natural-event records for this request. This is not a GDACS alert status.</div>';
      return;
    }
    host.innerHTML = state.nasaEonetItems.map((item) => {
      const url = safeUrl(item.source_url);
      return `<article class="integration-item nasa-event-item">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.category_source_label || item.category)} · ${escapeHtml(item.time)} · NASA EONET</small>
        <p>${escapeHtml(item.summary)}</p>
        <small>Severity: not rated by EONET · ${item.lat != null && item.lng != null ? 'Mapped location included' : 'No coordinates supplied'}</small>
        ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open source record ↗</a>` : ''}
      </article>`;
    }).join('');
  }

  async function loadNasaEonetEvents(force = false) {
    const host = $('#nasaEonetResult');
    if (host && !state.nasaEonetItems.length) host.innerHTML = '<div class="loading-state">Loading NASA EONET open natural events…</div>';
    const button = $('#loadNasaEonetEvents');
    if (button) button.disabled = true;
    try {
      const data = await fetchJson(`/api/natural-events${force ? '?refresh=1' : ''}`);
      state.nasaEonetItems = data.items || [];
      setSourceStatus('nasa_eonet', {
        state: data.mode === 'unavailable' ? 'unavailable' : (data.mode === 'stale' ? 'degraded' : (state.nasaEonetItems.length ? 'available' : 'empty')),
        detail: data.mode === 'unavailable' ? (data.error || 'NASA EONET is unavailable.') : (data.status_detail || `${state.nasaEonetItems.length} open natural-event record(s) from NASA EONET. These are not warning alerts.`),
        checked_at: data.fetched_at || new Date().toISOString(),
      });
      renderNasaEonetEvents();
      renderMapMarkers();
      renderLocalHazardRadar();
    } catch (error) {
      state.nasaEonetItems = [];
      setSourceStatus('nasa_eonet', { state: 'unavailable', detail: error.message || 'NASA EONET request failed.' });
      renderNasaEonetEvents();
      renderMapMarkers();
      renderLocalHazardRadar();
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderIndiaDirectory() {
    const data = state.indiaDirectoryData;
    if (!data) return;
    const stateSelect = $('#indiaDirectoryState');
    if (stateSelect && stateSelect.options.length <= 1 && Array.isArray(data.states)) {
      stateSelect.innerHTML = data.states.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
      stateSelect.value = data.selected_state || 'All India';
    }
    const grid = $('#indiaDirectoryGrid');
    if (grid) {
      const items = Array.isArray(data.sources) ? data.sources : [];
      if (!items.length) {
        grid.innerHTML = '<div class="integration-empty">No official portal reference is listed for this category and State/UT. Check the central ministry directory or State/UT authority.</div>';
      } else {
        grid.innerHTML = items.map((item) => {
          const url = safeUrl(item.source_url);
          return `<article class="official-directory-card india-portal-card">
            <div class="official-directory-card-top"><span class="official-record-type">${escapeHtml(item.category_label || item.category)}</span><span class="official-listing-pill">GOVERNMENT PORTAL</span></div>
            <h4>${escapeHtml(item.title)}</h4>
            <p class="official-directory-location">${escapeHtml(item.publisher)}</p>
            <small>${escapeHtml(item.coverage || '')}</small>
            <div class="india-portal-instructions"><strong>How to use</strong><p>${escapeHtml(item.how_to_use || '')}</p></div>
            <p class="india-portal-caveat">${escapeHtml(item.caveat || '')}</p>
            <div class="official-directory-source"><strong>${escapeHtml(item.record_type || 'Official information')}</strong><small>${escapeHtml(item.data_date || '')}</small>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open official portal ↗</a>` : ''}</div>
          </article>`;
        }).join('');
      }
    }
    const meta = $('#indiaDirectoryMeta');
    if (meta) meta.textContent = `${data.total_sources || 0} official portal reference(s) for ${data.selected_state || 'All India'} · directory source index updated ${sourceCheckedLabel(data.checked_at)}.`;

    const shelterSection = $('#indiaShelterReference');
    const shelterRows = $('#indiaShelterRows');
    const shelterNote = $('#indiaShelterNote');
    const category = data.selected_category || 'all';
    if (shelterSection) shelterSection.hidden = !['all', 'shelter'].includes(category);
    if (shelterRows && ['all', 'shelter'].includes(category)) {
      const rows = Array.isArray(data.shelter_summary) ? data.shelter_summary : [];
      if (!rows.length) {
        shelterRows.innerHTML = `<tr><td colspan="6">The DAY-NULM table does not show a row for ${escapeHtml(data.selected_state || 'this State/UT')}. This must not be interpreted as zero shelters.</td></tr>`;
      } else {
        shelterRows.innerHTML = rows.map((row) => `<tr><th scope="row">${escapeHtml(row.state)}</th><td>${Number(row.men)}</td><td>${Number(row.women)}</td><td>${Number(row.family)}</td><td>${Number(row.general)}</td><td>${Number(row.special)}</td></tr>`).join('');
      }
    }
    if (shelterNote) shelterNote.textContent = `${data.shelter_program_note || ''} ${data.coverage_note || ''}`;
    setSourceStatus('india_official_resource_index', {
      state: 'available',
      detail: `Loaded ${data.total_sources || 0} official portal reference(s). Portal links are available; provider records are not merged or operationally verified.`,
      checked_at: data.checked_at || new Date().toISOString(),
    });
  }

  async function loadIndiaDirectory() {
    const stateName = $('#indiaDirectoryState')?.value || 'All India';
    const category = $('#indiaDirectoryCategory')?.value || 'all';
    const grid = $('#indiaDirectoryGrid');
    if (grid) grid.innerHTML = '<div class="loading-state">Loading official portal references…</div>';
    const button = $('#refreshIndiaDirectory');
    if (button) button.disabled = true;
    try {
      const params = new URLSearchParams({ state: stateName, category });
      const data = await fetchJson(`/api/india-directory?${params.toString()}`);
      state.indiaDirectoryData = data;
      renderIndiaDirectory();
    } catch (error) {
      if (grid) grid.innerHTML = `<div class="integration-empty">The official source index could not be loaded: ${escapeHtml(error.message || 'request failed')}.</div>`;
      setSourceStatus('india_official_resource_index', { state: 'unavailable', detail: error.message || 'Official India source index failed.' });
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderOfficialDirectory() {
    const host = $('#officialDirectoryGrid');
    if (!host) return;
    const query = ($('#officialDirectorySearch')?.value || '').trim().toLowerCase();
    const category = $('#officialDirectoryFilter')?.value || 'all';
    const filtered = state.officialDirectoryItems.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      const searchable = [item.name, item.category, item.location, item.district, item.record_type, item.source_title].join(' ').toLowerCase();
      return !query || searchable.includes(query);
    });
    const meta = $('#officialDirectoryMeta');
    if (meta) meta.textContent = `${filtered.length} of ${state.officialDirectoryItems.length} source-backed records · directory snapshot checked ${state.officialDirectoryCheckedAt || 'during this session'}`;
    if (!filtered.length) {
      host.innerHTML = '<div class="integration-empty">No official directory records match this search. Try a different name, block or record type.</div>';
    } else {
      host.innerHTML = filtered.map((item) => {
        const url = safeUrl(item.source_url);
        const shelter = item.category === 'shelter_infrastructure';
        return `<article class="official-directory-card">
          <div class="official-directory-card-top"><span class="official-record-type">${shelter ? 'SHELTER INFRASTRUCTURE' : 'HEALTH FACILITY'}</span><span class="official-listing-pill">OFFICIAL SOURCE LISTING</span></div>
          <h4>${escapeHtml(item.name)}</h4>
          <p class="official-directory-location">${escapeHtml(item.location)}</p>
          ${item.record_type ? `<small>${escapeHtml(item.record_type)}</small>` : ''}
          <p class="official-directory-status">${shelter ? 'Infrastructure entry only. Current open status, staff and capacity are not confirmed.' : 'Listed by a government directory. Current hours, services and availability are not confirmed.'}</p>
          <div class="official-directory-source"><strong>${escapeHtml(item.source_title)}</strong><small>${escapeHtml(item.source_updated)}</small>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open official source ↗</a>` : ''}</div>
          <small class="official-no-coordinates">No verified coordinates in this source record · not placed as a precise marker on the nearby map.</small>
          <div class="official-directory-actions"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([item.name,item.location,item.district,'Odisha','India'].filter(Boolean).join(', '))}" target="_blank" rel="noopener noreferrer">Search name and area on map ↗</a><button type="button" data-save-official-id="${escapeHtml(item.id)}">${state.savedIds.includes(String(item.id)) ? '✓ Saved' : '+ Save'}</button></div>
          <small class="official-map-search-note">Map search is a name-and-area lookup, not a confirmed facility pin. Check the official source and confirm the correct result.</small>
          ${document.body.dataset.authenticated === 'true' ? `<details class="official-report-details"><summary>Report a listing issue</summary><form class="official-report-form" data-directory-report-form data-record-id="${escapeHtml(item.id)}"><label>What needs checking?<select name="issue_type" required><option value="incorrect_details">Name or details appear incorrect</option><option value="location_issue">Location or locality needs checking</option><option value="contact_or_source">Official source/contact link needs checking</option><option value="no_longer_listed">Record no longer appears at the source</option><option value="duplicate">Possible duplicate record</option><option value="other">Other issue</option></select></label><label>Describe the issue<textarea name="details" maxlength="600" required placeholder="Explain what appears incorrect. Do not include phone numbers, email addresses or private information."></textarea></label><button type="submit">Send correction report</button><p class="official-report-status" role="status" aria-live="polite"></p></form></details>` : `<a class="official-report-signin" href="/account">Sign in to report a listing issue</a>`}
        </article>`;
      }).join('');
    }
    const sourcesHost = $('#officialDirectorySources');
    if (sourcesHost && state.officialDirectorySources.length) {
      sourcesHost.innerHTML = '<strong>Official source pages</strong>' + state.officialDirectorySources.map((source) => {
        const url = safeUrl(source.source_url);
        return url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title)} ↗</a>` : '';
      }).join('');
    }
  }

  async function loadOfficialDirectory() {
    const host = $('#officialDirectoryGrid');
    if (host && !state.officialDirectoryItems.length) host.innerHTML = '<div class="loading-state">Loading source-backed Odisha records…</div>';
    const button = $('#refreshOfficialDirectory');
    if (button) button.disabled = true;
    try {
      const data = await fetchJson('/api/official-directory');
      state.officialDirectoryItems = data.items || [];
      state.officialDirectorySources = data.sources || [];
      state.officialDirectoryCheckedAt = data.checked_at || '';
      setSourceStatus('odisha_official_directories', {
        state: 'available', detail: `${state.officialDirectoryItems.length} official source-backed record(s) loaded from the Odisha pilot directory snapshot. Availability is not confirmed.`,
        checked_at: new Date().toISOString(),
      });
      renderOfficialDirectory();
    } catch (error) {
      if (host) host.innerHTML = `<div class="integration-empty">The local official-directory snapshot could not be loaded: ${escapeHtml(error.message || 'request failed')}.</div>`;
      setSourceStatus('odisha_official_directories', { state: 'unavailable', detail: error.message || 'Official directory could not be loaded.' });
    } finally {
      if (button) button.disabled = false;
    }
  }

  function setupOfficialDirectoryEvents() {
    $('#loadNasaEonetEvents')?.addEventListener('click', () => loadNasaEonetEvents(true));
    $('#refreshIndiaDirectory')?.addEventListener('click', loadIndiaDirectory);
    $('#indiaDirectoryState')?.addEventListener('change', loadIndiaDirectory);
    $('#indiaDirectoryCategory')?.addEventListener('change', loadIndiaDirectory);
    $('#refreshOfficialDirectory')?.addEventListener('click', () => loadOfficialDirectory());
    $('#officialDirectorySearch')?.addEventListener('input', renderOfficialDirectory);
    $('#officialDirectoryFilter')?.addEventListener('change', renderOfficialDirectory);
    const officialGrid = $('#officialDirectoryGrid');
    officialGrid?.addEventListener('submit', async (event) => {
      const form = event.target.closest('form[data-directory-report-form]');
      if (!form) return;
      event.preventDefault();
      const submitButton = form.querySelector('button[type="submit"]');
      const status = form.querySelector('.official-report-status');
      const payload = {
        record_id: form.dataset.recordId,
        issue_type: form.elements.issue_type.value,
        details: form.elements.details.value.trim(),
      };
      if (submitButton) submitButton.disabled = true;
      if (status) status.textContent = 'Sending correction report…';
      try {
        const result = await fetchJson('/api/official-directory/reports', {
          method: 'POST', headers: csrfHeaders(), body: JSON.stringify(payload),
        });
        form.innerHTML = `<p class="integration-note">${escapeHtml(result.message || 'Your correction report was sent for moderator review.')}</p>`;
      } catch (error) {
        if (status) status.textContent = error.message || 'The report could not be sent. Please try again.';
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  async function loadInitialData() {
    const results = await Promise.allSettled([
      fetchJson('/api/alerts'), fetchJson('/api/services'), fetchJson('/api/community')
    ]);

    if (results[0].status === 'fulfilled') {
      const data = results[0].value;
      state.alerts = data.items || [];
      state.alertMode = data.mode || 'unavailable';
      updateFeedStatus(data);
    } else {
      state.alerts = [];
      updateFeedStatus({ mode: 'unavailable', source: 'Could not reach the alert service.' });
      $('#alertList').innerHTML = '<div class="loading-state">Could not load the alert feed. Check your connection and refresh.</div>';
    }

    if (results[1].status === 'fulfilled') state.services = results[1].value.items || [];
    else $('#serviceGrid').innerHTML = '<div class="loading-state">The service directory could not be loaded. Refresh to try again.</div>';

    if (results[2].status === 'fulfilled') state.community = results[2].value.items || [];
    else $('#communityGrid').innerHTML = '<div class="loading-state">Community updates could not be loaded.</div>';

    renderAlerts();
    renderServices();
    renderCommunity();
    await loadSourceStatuses();
    loadOfficialDirectory();
    loadIndiaDirectory();
    loadNasaEonetEvents(false);
    loadFactChecks();
    loadCommunityHub();
    if (document.body.dataset.authenticated === 'true') {
      loadIncidentReports();
      loadCommunityMessages();
      loadMySafeCheckins();
    }
    initMap();
    renderSavedModal();
    updateAssistantStatus();
    if ($('#notificationsButton')) {
      await loadNotificationCenter();
      if (hasNotificationOptIn()) {
        checkNotificationFeed(true);
        startNotificationPolling();
      }
    }
  }

  function updateNotificationBadge() {
    const badge = $('#notificationCount');
    if (badge) {
      const count = Number(state.notificationUnread || 0);
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.toggle('has-unread', count > 0);
      badge.setAttribute('aria-label', `${count} unread notifications`);
    }
    const label = $('#notificationUnreadLabel');
    if (label) label.textContent = `${Number(state.notificationUnread || 0)} unread`;
  }

  function applyNotificationPreferences(preferences) {
    state.notificationPrefs = preferences || {};
    $('#prefDisasters').checked = Boolean(preferences.disaster_enabled);
    $('#prefWeather').checked = Boolean(preferences.weather_enabled);
    $('#prefGlobal').checked = Boolean(preferences.global_disaster_enabled);
    $('#prefSeverity').value = preferences.min_disaster_severity || 'Orange';
    $('#prefCity').value = preferences.location_city || '';
    $('#prefCountry').value = preferences.location_country || '';
    $('#prefRain').value = preferences.weather_rain_mm ?? 10;
    $('#prefWind').value = preferences.weather_wind_kmh ?? 50;
  }

  function renderNotificationHistory() {
    const history = $('#notificationHistory');
    if (!history) return;
    if (!state.notifications.length) {
      history.innerHTML = '<div class="empty-saved">No notifications have been recorded yet. Use “Check now” to retrieve live source updates.</div>';
      return;
    }
    history.innerHTML = state.notifications.map((item) => {
      const source = safeUrl(item.source_url);
      const date = item.created_at ? new Date(item.created_at).toLocaleString() : 'Time not supplied';
      const kind = item.notification_type === 'disaster' ? 'LIVE GDACS EVENT' : 'WEATHER NOTICE';
      return `<article class="notification-card ${item.is_read ? '' : 'is-unread'}">
        <div class="notification-card-top"><span class="notification-kind">${kind}</span><span class="notification-level">${escapeHtml(item.severity || 'notice')}</span></div>
        <h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.message)}</p>
        <div class="notification-card-foot"><span>${escapeHtml(date)} · ${escapeHtml(item.source_label || 'Source unavailable')}</span>
          <span class="notification-card-links">${source ? `<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ''}${item.is_read ? '<span>Read</span>' : `<button type="button" data-notification-read="${Number(item.id)}">Mark read</button>`}</span>
        </div></article>`;
    }).join('');
  }

  async function loadNotificationCenter() {
    try {
      const data = await fetchJson('/api/notifications');
      state.notifications = data.items || [];
      state.notificationUnread = data.unread_count || 0;
      applyNotificationPreferences(data.preferences || {});
      updateNotificationBadge();
      renderNotificationHistory();
      $('#notificationStatus').textContent = 'Preferences loaded. Live checks are performed while this page is open.';
    } catch (error) {
      $('#notificationStatus').textContent = error.message;
      if (error.message.toLowerCase().includes('sign in')) $('#notificationHistory').innerHTML = '<div class="empty-saved">Sign in to enable account notification history.</div>';
    }
  }

  function notifyBrowser(items) {
    if (!items?.length || !('Notification' in window) || Notification.permission !== 'granted') return;
    items.slice(0, 3).forEach((item) => {
      try {
        new Notification(`LIFEGRID · ${item.title || 'New notice'}`, {
          body: String(item.message || '').slice(0, 220),
          icon: '/static/lifegrid-mark.svg',
          tag: `lifegrid-${item.notification_type || 'notice'}-${Date.now()}`
        });
      } catch (_error) { /* In-site notification history remains available. */ }
    });
  }

  function hasNotificationOptIn() {
    return Boolean(state.notificationPrefs && (state.notificationPrefs.disaster_enabled || state.notificationPrefs.weather_enabled));
  }

  async function checkNotificationFeed(silent = false) {
    if (state.notificationCheckRunning || !$('#notificationsButton')) return;
    if (!hasNotificationOptIn()) {
      $('#notificationStatus').textContent = 'Enable disaster or weather notifications and save your preferences before checking.';
      if (!silent) showToast('Enable at least one notification category first.');
      return;
    }
    state.notificationCheckRunning = true;
    const button = $('#checkNotificationsNow');
    if (button && !silent) { button.disabled = true; button.textContent = 'Checking…'; }
    try {
      const data = await notificationRequest('/api/notifications/check', 'POST', {});
      state.notifications = data.items || state.notifications;
      state.notificationUnread = data.unread_count || 0;
      renderNotificationHistory(); updateNotificationBadge();
      const statuses = data.status || {};
      const statusText = [
        `Disasters: ${statuses.disasters || 'not checked'}`,
        `Weather: ${statuses.weather || 'not checked'}`
      ].join(' · ');
      $('#notificationStatus').textContent = `${statusText}. Checked ${new Date(data.checked_at || Date.now()).toLocaleTimeString()}.`;
      if (data.new_count > 0) {
        if (!silent) showToast(`${data.new_count} new LIFEGRID notification${data.new_count === 1 ? '' : 's'}.`);
        notifyBrowser(data.new_items || []);
      } else if (!silent) showToast('No new matching live notifications were found.');
    } catch (error) {
      $('#notificationStatus').textContent = error.message;
      if (!silent) showToast(error.message);
    } finally {
      state.notificationCheckRunning = false;
      if (button) { button.disabled = false; button.textContent = '↻ Check now'; }
    }
  }

  function startNotificationPolling() {
    if (!$('#notificationsButton') || state.notificationPollingStarted) return;
    state.notificationPollingStarted = true;
    window.setInterval(() => {
      if (document.visibilityState === 'visible') checkNotificationFeed(true);
    }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkNotificationFeed(true);
    });
  }

  async function saveNotificationPreferences() {
    const button = $('#saveNotificationPreferences');
    button.disabled = true;
    try {
      const payload = {
        disaster_enabled: $('#prefDisasters').checked,
        weather_enabled: $('#prefWeather').checked,
        global_disaster_enabled: $('#prefGlobal').checked,
        min_disaster_severity: $('#prefSeverity').value,
        location_city: $('#prefCity').value.trim(),
        location_country: $('#prefCountry').value.trim(),
        weather_rain_mm: Number($('#prefRain').value),
        weather_wind_kmh: Number($('#prefWind').value)
      };
      const data = await notificationRequest('/api/notifications/preferences', 'PUT', payload);
      applyNotificationPreferences(data.preferences || payload);
      $('#notificationStatus').textContent = data.message || 'Preferences saved.';
      showToast('Notification preferences saved.');
      if (hasNotificationOptIn()) {
        startNotificationPolling();
        checkNotificationFeed(true);
      } else {
        $('#notificationStatus').textContent = 'All notification categories are off. Your existing history is preserved.';
      }
    } catch (error) {
      $('#notificationStatus').textContent = error.message;
      showToast(error.message);
    } finally { button.disabled = false; }
  }

  async function enableBrowserNotifications() {
    const button = $('#enableBrowserNotifications');
    if (!('Notification' in window)) {
      $('#notificationStatus').textContent = 'This browser does not support desktop notifications.';
      return;
    }
    if (Notification.permission === 'denied') {
      $('#notificationStatus').textContent = 'Browser notifications are blocked in browser settings. In-site history will still work.';
      return;
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    button.textContent = permission === 'granted' ? 'Enabled in this browser' : 'Enable in this browser';
    $('#notificationStatus').textContent = permission === 'granted'
      ? 'Desktop notifications enabled. They appear only while LIFEGRID is open and checking.'
      : 'Permission was not granted. In-site notification history remains available.';
  }

  async function markNotificationRead(id) {
    try {
      await notificationRequest(`/api/notifications/${Number(id)}/read`, 'POST', {});
      await loadNotificationCenter();
    } catch (error) { showToast(error.message); }
  }

  async function markAllNotificationsRead() {
    try {
      await notificationRequest('/api/notifications/read-all', 'POST', {});
      await loadNotificationCenter();
      showToast('All notifications marked as read.');
    } catch (error) { showToast(error.message); }
  }

  async function updateAssistantStatus() {
    const status = $('#assistantStatus');
    if (!status) return;
    try {
      const data = await fetchJson('/api/assistant/status');
      status.textContent = data.message || 'Information guide available';
      status.classList.toggle('assistant-local-ai', data.available === true);
    } catch (_error) {
      status.textContent = 'Built-in guide available';
    }
  }

  function updateFeedStatus(data) {
    const live = data.mode === 'live';
    const stale = data.mode === 'stale';
    const unavailable = data.mode === 'unavailable';
    const count = Number(data.items?.length ?? state.alerts.length);
    setSourceStatus('gdacs', {
      state: unavailable ? 'unavailable' : (stale ? 'degraded' : (count === 0 ? 'empty' : 'available')),
      detail: unavailable ? 'GDACS could not be reached. No fictional alert records are used.' : (data.status_detail || (stale ? 'Showing a recent saved snapshot; this is not live data.' : (count === 0 ? 'GDACS responded successfully; no current event records matched.' : `GDACS returned ${count} live event record(s).`))),
      checked_at: data.fetched_at || new Date().toISOString(),
    });
    const statusDot = $('#worldStatusDot');
    statusDot.classList.toggle('feed-live', live);
    statusDot.classList.toggle('feed-offline', unavailable || stale);
    $('#worldStatusTitle').textContent = live ? 'GDACS FEED CONNECTED' : (stale ? 'SAVED SNAPSHOT · NOT LIVE' : 'FEED UNAVAILABLE');
    $('#worldStatusText').textContent = live ? 'Current global event records · GDACS' : (stale ? 'Showing last successful GDACS data; verify original sources' : 'No live alert data is available right now');
    $('#feedModeLabel').textContent = live ? 'LIVE GDACS' : (stale ? 'STALE SNAPSHOT' : 'GDACS OFFLINE');
    $('#alertFeedKicker').textContent = live ? 'GDACS LIVE FEED' : (stale ? 'LAST SUCCESSFUL SNAPSHOT · NOT LIVE' : 'GDACS UNAVAILABLE');
    $('#alertFootnote').innerHTML = live
      ? '<span>ⓘ</span> Source: Global Disaster Awareness and Coordination System (GDACS). Open original event records and follow local authorities.'
      : stale
        ? `<span>⚠</span> ${escapeHtml(data.status_detail || 'This is saved data, not a live feed.')} Open original event records and follow current local authority instructions. <a href="https://www.gdacs.org/" target="_blank" rel="noopener noreferrer">GDACS directly</a>.`
        : '<span>ⓘ</span> LIFEGRID could not retrieve GDACS. No sample or fictional alerts are shown. Try Refresh or visit <a href="https://www.gdacs.org/" target="_blank" rel="noopener noreferrer">GDACS directly</a>.';
    $('#worldMap').setAttribute('aria-label', live ? 'Interactive map of current GDACS global disaster events' : (stale ? 'Interactive map of saved GDACS event snapshot; data is not live' : 'World map base layer; no live event markers are available'));
    $('#alertCount').textContent = `${String(state.alerts.length).padStart(2, '0')} ITEMS`;
  }

  function getFilteredAlerts() {
    const query = state.globalQuery.trim().toLowerCase();
    const locationQuery = state.alertLocationQuery.trim().toLowerCase();
    const severityFilter = state.alertSeverityFilter;
    return state.alerts.filter((item) => {
      const category = String(item.category || 'Other').toLowerCase();
      const matchesCategory = state.mapFilter === 'all' || category === state.mapFilter.toLowerCase();
      const searchable = [item.title, item.region, item.category, item.summary, item.severity].join(' ').toLowerCase();
      const matchesGlobal = !query || searchable.includes(query);
      const matchesLocation = !locationQuery || [item.region, item.title, item.summary].join(' ').toLowerCase().includes(locationQuery);
      const severity = String(item.severity || '').toLowerCase();
      const matchesSeverity = severityFilter === 'all' || (severityFilter === 'other' ? !['red', 'orange', 'yellow', 'green'].includes(severity) : severity.includes(severityFilter));
      return matchesCategory && matchesGlobal && matchesLocation && matchesSeverity;
    });
  }

  function renderEmergencyIntel(items) {
    const total = $('#intelTotal');
    if (!total) return;
    const high = items.filter((item) => ['red', 'orange'].includes(String(item.severity || '').toLowerCase())).length;
    const regions = new Set(items.map((item) => String(item.region || '').trim()).filter(Boolean)).size;
    total.textContent = String(items.length).padStart(2, '0');
    $('#intelHigh').textContent = String(high).padStart(2, '0');
    $('#intelRegions').textContent = String(regions).padStart(2, '0');
  }

  function buildRegionalSituationBrief(rawQuery) {
    const output = $('#regionalBriefResult');
    if (!output) return;
    const query = String(rawQuery || '').trim().toLowerCase();
    if (!query) { output.textContent = 'Enter a country, city or region to build a brief.'; return; }
    const matches = state.alerts.filter((item) => [item.region, item.title, item.summary].join(' ').toLowerCase().includes(query));
    if (!matches.length) {
      output.innerHTML = `<strong>No matching GDACS records</strong><p>No currently loaded source records matched “${escapeHtml(String(rawQuery).trim())}”. This does not prove that the area has no hazard. Check official local warnings.</p>`;
      return;
    }
    const levels = ['red', 'orange', 'yellow', 'green'];
    const severityCounts = levels.map((level) => ({ level, count: matches.filter((item) => String(item.severity || '').toLowerCase().includes(level)).length })).filter((entry) => entry.count);
    const categories = [...new Set(matches.map((item) => String(item.category || 'Other').trim()).filter(Boolean))];
    const places = [...new Set(matches.map((item) => String(item.region || '').trim()).filter(Boolean))];
    const high = matches.filter((item) => ['red', 'orange'].includes(String(item.severity || '').toLowerCase())).length;
    const sourceLabel = state.alertMode === 'stale' ? 'Saved GDACS snapshot — NOT LIVE' : (state.alertMode === 'live' ? 'GDACS live feed at last check' : 'GDACS source unavailable');
    const levelText = severityCounts.length ? severityCounts.map((entry) => `${entry.level.toUpperCase()}: ${entry.count}`).join(' · ') : 'No recognised GDACS warning levels in matching records';
    const freshness = state.alertMode === 'stale' ? 'Verify every item against the current source before acting.' : 'This summary reflects only the records currently loaded in LIFEGRID.';
    output.innerHTML = `<div class="regional-brief-stats"><strong>${matches.length}</strong><span>matching records</span><strong>${high}</strong><span>Orange / Red</span></div><p><b>Recorded event types:</b> ${escapeHtml(categories.join(', ') || 'Not specified')}</p><p><b>Named areas:</b> ${escapeHtml(places.slice(0, 5).join('; ') || 'Not specified')}</p><p><b>Warning levels:</b> ${escapeHtml(levelText)}</p><p class="regional-brief-source"><b>${escapeHtml(sourceLabel)}.</b> ${escapeHtml(freshness)} This is not a prediction, proximity alert, or independent risk assessment.</p>`;
  }

  function renderAlerts() {
    const list = $('#alertList');
    const items = getFilteredAlerts();
    $('#alertCount').textContent = `${String(items.length).padStart(2, '0')} ITEMS`;
    renderEmergencyIntel(state.alerts);
    if (!items.length) {
      list.innerHTML = state.alertMode === 'unavailable'
        ? '<div class="loading-state">GDACS is not reachable right now. No sample alerts are being shown. Try Refresh or open the official GDACS website.</div>'
        : '<div class="loading-state">GDACS returned no event records for this category or search. This is an empty live result, not an error.</div>';
      return;
    }
    list.innerHTML = items.map((item) => {
      const modeLabel = state.alertMode === 'stale' ? 'SAVED SNAPSHOT · NOT LIVE' : 'GDACS LIVE';
      const url = safeUrl(item.source_url);
      return `<article class="alert-item">
        <div class="alert-symbol">${item.category === 'Earthquake' ? '⌁' : item.category === 'Cyclone' ? '◌' : item.category === 'Flood' ? '≈' : '✳'}</div>
        <div><h4>${escapeHtml(item.title)}</h4>
          <div class="alert-meta"><span>${escapeHtml(item.region)}</span><span>·</span><span>${escapeHtml(item.time)}</span></div>
          <span class="alert-tag">${escapeHtml(item.category)} · ${escapeHtml(item.severity)} · ${modeLabel}</span>
          <p>${escapeHtml(item.summary)}</p>
          <div class="alert-item-actions">${url ? `<a class="alert-source-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ''}${validPoint(item.lat, item.lng ?? item.lon) ? `<button class="locate-alert-button" type="button" data-focus-event="${escapeHtml(item.id || item.title)}">Locate on map ⌖</button><button class="locate-alert-button" type="button" data-find-help-event="${escapeHtml(item.id || item.title)}">Find help nearby</button>` : '<small class="official-no-coordinates">No source coordinates supplied</small>'}</div>
        </div></article>`;
    }).join('');
  }

  function haversineKm(from, to) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const dLat = radians(Number(to.lat) - Number(from.lat));
    const dLng = radians(Number(to.lng) - Number(from.lng));
    const lat1 = radians(Number(from.lat));
    const lat2 = radians(Number(to.lat));
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }


  // LIFEGRID uses public Overpass instances responsibly: one request at a time,
  // successful responses are cached for five minutes, and rate-limit responses
  // are respected instead of being retried against another provider.
  const OSM_GLOBAL_PROVIDER = {
    label: 'Private.coffee global Overpass',
    url: 'https://overpass.private.coffee/api/interpreter'
  };
  const OSM_FOSSGIS_PROVIDER = {
    label: 'FOSSGIS Overpass',
    url: 'https://overpass-api.de/api/interpreter'
  };

  function getRegionalOverpassProvider(point) {
    const lat = Number(point.lat);
    const lng = Number(point.lng);
    if (lng >= 110 && lat < -10) {
      return { label: 'Dresel Oceania regional Overpass', url: 'https://ovp.dresel.systems/api-oc/interpreter' };
    }
    if (lng < -30 && lat < -5) {
      return { label: 'Dresel South America regional Overpass', url: 'https://ovp.dresel.systems/api-sa/interpreter' };
    }
    if (lng < -50 && lat >= -5 && lat <= 15) {
      return { label: 'Dresel Central America regional Overpass', url: 'https://ovp.dresel.systems/api-ca/interpreter' };
    }
    if (lng < -30) {
      return { label: 'Dresel North America regional Overpass', url: 'https://ovp.dresel.systems/api-na/interpreter' };
    }
    if (lng >= 45 && lng <= 180) {
      return { label: 'Dresel Asia regional Overpass', url: 'https://ovp.dresel.systems/api-as/interpreter' };
    }
    if (lng >= -25 && lng < 55 && lat >= -40 && lat < 35) {
      return { label: 'Dresel Africa regional Overpass', url: 'https://ovp.dresel.systems/api-af/interpreter' };
    }
    if (lng >= -25 && lng < 45 && lat >= 35) {
      return { label: 'Dresel Europe regional Overpass', url: 'https://ovp.dresel.systems/api/interpreter' };
    }
    return null;
  }

  function getOverpassProviders(point) {
    const regional = getRegionalOverpassProvider(point);
    const providers = [regional, OSM_GLOBAL_PROVIDER, OSM_FOSSGIS_PROVIDER].filter(Boolean);
    return providers.filter((provider, index, all) => all.findIndex((item) => item.url === provider.url) === index);
  }

  async function requestOverpassProvider(provider, query, parentController) {
    const attemptController = new AbortController();
    const abortParent = () => attemptController.abort();
    parentController.signal.addEventListener('abort', abortParent, { once: true });
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, 18000);
    try {
      // POST avoids long query strings and follows the provider's documented preference.
      const response = await fetch(provider.url, {
        method: 'POST', mode: 'cors', credentials: 'omit',
        body: new URLSearchParams({ data: query }),
        signal: attemptController.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
        }
      });
      if (!response.ok) {
        const error = new Error(`${provider.label} returned HTTP ${response.status}.`);
        error.status = response.status;
        throw error;
      }
      const payload = await response.json();
      if (!payload || !Array.isArray(payload.elements)) {
        throw new Error(`${provider.label} returned an unreadable map-data response.`);
      }
      return { payload, provider };
    } catch (error) {
      if (parentController.signal.aborted) throw error;
      if (timedOut) {
        const timeoutError = new Error(`${provider.label} timed out.`);
        timeoutError.retryable = true;
        throw timeoutError;
      }
      if (error instanceof TypeError) error.retryable = true;
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
      parentController.signal.removeEventListener('abort', abortParent);
    }
  }
  const OSM_TAG_FILTERS = {
    all: [
      'nwr(around:{r},{lat},{lng})["amenity"~"^(hospital|clinic|doctors|dentist|pharmacy|food_bank|soup_kitchen|shelter|drinking_water|community_centre)$"];',
      'nwr(around:{r},{lat},{lng})["healthcare"~"^(hospital|clinic|doctor|centre|pharmacy)$"];',
      'nwr(around:{r},{lat},{lng})["social_facility"~"^(food_bank|soup_kitchen|homeless_shelter|shelter|community_centre|social_centre|outreach)$"];',
      'nwr(around:{r},{lat},{lng})["drinking_water"="yes"];',
      'nwr(around:{r},{lat},{lng})["office"="ngo"];'
    ],
    health: [
      'nwr(around:{r},{lat},{lng})["amenity"~"^(hospital|clinic|doctors|dentist|pharmacy)$"];',
      'nwr(around:{r},{lat},{lng})["healthcare"~"^(hospital|clinic|doctor|centre|pharmacy)$"];'
    ],
    food: [
      'nwr(around:{r},{lat},{lng})["amenity"~"^(food_bank|soup_kitchen)$"];',
      'nwr(around:{r},{lat},{lng})["social_facility"~"^(food_bank|soup_kitchen)$"];'
    ],
    shelter: [
      'nwr(around:{r},{lat},{lng})["amenity"="shelter"];',
      'nwr(around:{r},{lat},{lng})["social_facility"~"^(homeless_shelter|shelter)$"];'
    ],
    water: [
      'nwr(around:{r},{lat},{lng})["amenity"="drinking_water"];',
      'nwr(around:{r},{lat},{lng})["drinking_water"="yes"];'
    ],
    support: [
      'nwr(around:{r},{lat},{lng})["amenity"="community_centre"];',
      'nwr(around:{r},{lat},{lng})["social_facility"~"^(community_centre|social_centre|outreach)$"];',
      'nwr(around:{r},{lat},{lng})["office"="ngo"];'
    ]
  };

  function osmCategory(tags) {
    const amenity = String(tags.amenity || '').toLowerCase();
    const healthcare = String(tags.healthcare || '').toLowerCase();
    const social = String(tags.social_facility || '').toLowerCase();
    if (['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy'].includes(amenity) ||
        ['hospital', 'clinic', 'doctor', 'centre', 'pharmacy'].includes(healthcare)) return 'health';
    if (['food_bank', 'soup_kitchen'].includes(amenity) || ['food_bank', 'soup_kitchen'].includes(social)) return 'food';
    if (amenity === 'shelter' || ['homeless_shelter', 'shelter'].includes(social)) return 'shelter';
    if (amenity === 'drinking_water' || tags.drinking_water === 'yes') return 'water';
    return 'support';
  }

  function parseOsmServices(payload) {
    const unique = new Map();
    (Array.isArray(payload?.elements) ? payload.elements : []).forEach((element) => {
      const tags = element.tags || {};
      const category = osmCategory(tags);
      const lat = element.lat ?? element.center?.lat;
      const lng = element.lon ?? element.center?.lon;
      if (!validPoint(lat, lng)) return;
      const name = tags.name || tags.operator || tags.brand || `${categoryMeta[category]?.label || 'Service'} (name not mapped)`;
      const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || tags['addr:suburb'] || 'Area not specified';
      const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb']].filter(Boolean).join(' ');
      const typeLabel = tags.amenity || tags.healthcare || tags.social_facility || tags.office || 'community service';
      const descriptionParts = [`OpenStreetMap record: ${typeLabel.replaceAll('_', ' ')}.`];
      if (address) descriptionParts.push(`Mapped address: ${address}.`);
      descriptionParts.push('This is community mapping data, not confirmation that the service is open, staffed or available.');
      const osmType = String(element.type || 'node');
      const osmId = String(element.id || '');
      if (!osmId) return;
      const id = `osm-${osmType}-${osmId}`;
      const website = tags.website || tags['contact:website'] || '';
      const phone = tags.phone || tags['contact:phone'] || '';
      unique.set(id, {
        id, name: String(name).slice(0, 120), category, city,
        description: descriptionParts.join(' '),
        address: address || city,
        availability: tags.opening_hours ? `Mapped hours: ${tags.opening_hours}` : 'Opening hours not mapped',
        opening_hours_raw: String(tags.opening_hours || ''),
        wheelchair: String(tags.wheelchair || '').toLowerCase(),
        provider: tags.operator || tags.brand || 'Provider not mapped',
        phone: String(phone).slice(0, 80), website: safeUrl(website),
        lat: Number(lat), lng: Number(lng), verified: false, is_demo: false,
        is_osm: true, source: 'OpenStreetMap',
        // Keep the OSM element reference internal. Do not send visitors to the
        // public OSM node/way page: those debugging pages can be rate limited.
        osm_reference: `${osmType}/${osmId}`
      });
    });
    return [...unique.values()];
  }

  function cityResultLabel(result) {
    return [result.name, result.admin1, result.country].filter(Boolean).join(', ');
  }

  async function searchPlaceFallback(query) {
    // Open-Meteo only indexes cities and towns. States, districts and regions
    // (for example "Sikkim") are resolved through OpenStreetMap Nominatim.
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&limit=5&addressdetails=1&accept-language=en`;
      const response = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', headers: { Accept: 'application/json' } });
      if (!response.ok) return [];
      const rows = await response.json();
      if (!Array.isArray(rows)) return [];
      const seen = new Set();
      return rows.map((row) => {
        const address = row.address || {};
        const name = row.name || address.city || address.town || address.village || address.state || String(row.display_name || '').split(',')[0];
        return {
          name: name,
          admin1: address.state && address.state !== name ? address.state : '',
          country: address.country || '',
          latitude: Number(row.lat),
          longitude: Number(row.lon)
        };
      }).filter((item) => item.name && validPoint(item.latitude, item.longitude)).filter((item) => {
        const key = cityResultLabel(item).toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    } catch (error) {
      return [];
    }
  }

  async function searchServicesByCity() {
    const input = $('#serviceCity');
    const button = $('#searchServiceCity');
    const query = input.value.trim();
    if (query.length < 2) {
      updateLocationStatus('Enter at least two letters for a city search.', true);
      return;
    }
    button.disabled = true;
    button.textContent = 'Searching…';
    $('#serviceCityMatches').hidden = true;
    $('#useSelectedServiceCity').hidden = true;
    updateLocationStatus(`Finding the city “${query}”…`);
    setSourceStatus('open_meteo_geocoding', { state: 'checking', detail: `Looking up “${query}” with Open-Meteo Geocoding.` });
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
      const response = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`City lookup returned HTTP ${response.status}.`);
      const payload = await response.json();
      let results = (Array.isArray(payload.results) ? payload.results : []).filter((item) => validPoint(item.latitude, item.longitude));
      if (!results.length) {
        results = await searchPlaceFallback(query);
        if (results.length) {
          setSourceStatus('open_meteo_geocoding', { state: 'available', detail: `Open-Meteo had no match for “${query}”; OpenStreetMap place search returned ${results.length} result(s).` });
        }
      }
      if (!results.length) {
        setSourceStatus('open_meteo_geocoding', { state: 'empty', detail: `Open-Meteo responded, but no city match was found for “${query}”.` });
        state.citySearchMatches = [];
        updateLocationStatus(`No city match was returned for “${query}”. Try a nearby larger city or enter coordinates manually.`, true);
        return;
      }
      setSourceStatus('open_meteo_geocoding', { state: 'available', detail: `Open-Meteo returned ${results.length} matching city result(s).` });
      state.citySearchMatches = results;
      if (results.length === 1) {
        const result = results[0];
        applyUserLocation(result.latitude, result.longitude, `City area selected: ${cityResultLabel(result)}`);
        showToast(`Searching mapped services near ${result.name}.`);
        return;
      }
      const select = $('#serviceCityMatches');
      select.innerHTML = '<option value="">Choose the correct city…</option>' + results.map((item, index) => `<option value="${index}">${escapeHtml(cityResultLabel(item))}</option>`).join('');
      select.hidden = false;
      $('#useSelectedServiceCity').hidden = false;
      updateLocationStatus(`${results.length} city matches found. Choose the correct city, then click “Use selected city”.`);
    } catch (error) {
      setSourceStatus('open_meteo_geocoding', { state: 'unavailable', detail: error.message || 'City lookup request failed.' });
      updateLocationStatus(`City lookup unavailable: ${error.message}. You can still use GPS or enter coordinates manually.`, true);
    } finally {
      button.disabled = false;
      button.textContent = 'Search city';
    }
  }

  function applySelectedServiceCity() {
    const select = $('#serviceCityMatches');
    const index = Number(select.value);
    if (!Number.isInteger(index) || !state.citySearchMatches[index]) {
      updateLocationStatus('Choose a city from the results first.', true);
      return;
    }
    const result = state.citySearchMatches[index];
    select.hidden = true;
    $('#useSelectedServiceCity').hidden = true;
    applyUserLocation(result.latitude, result.longitude, `City area selected: ${cityResultLabel(result)}`);
    showToast(`Searching mapped services near ${result.name}.`);
  }

  const OSM_CACHE_TTL_MS = 10 * 60 * 1000;
  function osmCacheName(key, radius) { return `lifegrid-osm:${key}:${radius}`; }
  function readOsmCache(key, radius) {
    try {
      const raw = sessionStorage.getItem(osmCacheName(key, radius));
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.services) || Date.now() - Number(data.savedAt) > OSM_CACHE_TTL_MS) return null;
      return { services: data.services.filter((item) => validPoint(item.lat, item.lng)), provider: String(data.provider || 'OpenStreetMap Overpass'), savedAt: Number(data.savedAt) };
    } catch (_error) { return null; }
  }
  function writeOsmCache(key, radius, services, provider) {
    // Public map records only, held in this tab. The coordinates are rounded in the key.
    try {
      sessionStorage.setItem(osmCacheName(key, radius), JSON.stringify({ savedAt: Date.now(), provider, services: services.map(({ distance_km, ...item }) => item) }));
    } catch (_error) { /* storage full or unavailable: caching is optional */ }
  }

  async function loadNearbyOpenStreetMapServices() {
    if (!state.userLocation) return;
    const radius = Math.min(50, Math.max(1, Number(state.nearbyRadiusKm) || 25));
    // One request covers every category: the category chips filter the loaded
    // records in the browser, so switching chips or shrinking the radius is instant.
    const key = `${state.userLocation.lat.toFixed(3)}:${state.userLocation.lng.toFixed(3)}`;
    const fresh = Date.now() - state.osmLastFetchedAt < OSM_CACHE_TTL_MS;
    if (state.osmLastKey === key && state.osmFetchedRadius >= radius && fresh) {
      if (state.osmRawServices.length) {
        state.osmServices = state.osmRawServices
          .map((item) => ({ ...item, distance_km: haversineKm(state.userLocation, item) }))
          .filter((item) => item.distance_km <= radius)
          .sort((a, b) => a.distance_km - b.distance_km);
      }
      state.osmLastRadius = radius;
      renderServices();
      renderMapMarkers();
      loadServiceCheckins(state.osmServices);
      return;
    }
    const cached = readOsmCache(key, radius);
    if (cached) {
      if (state.osmController) state.osmController.abort();
      state.osmRequestId += 1;
      state.osmRawServices = cached.services;
      state.osmServices = cached.services.map((item) => ({ ...item, distance_km: haversineKm(state.userLocation, item) }))
        .filter((item) => item.distance_km <= radius).sort((a, b) => a.distance_km - b.distance_km);
      state.osmProvider = cached.provider;
      state.osmError = '';
      state.osmLoading = false;
      state.osmLastKey = key; state.osmLastRadius = radius; state.osmFetchedRadius = Math.max(state.osmFetchedRadius, radius); state.osmLastFetchedAt = cached.savedAt;
      setSourceStatus('osm_directory', { state: state.osmServices.length ? 'available' : 'empty', detail: `${state.osmServices.length} community-mapped record(s) reused from this session's cache (originally from ${cached.provider}).` });
      updateLocationStatus(`${state.osmServices.length} OpenStreetMap records within ${radius} km (saved a few minutes ago from ${cached.provider}). Community-mapped data is not independently verified. © OpenStreetMap contributors.`);
      renderServices();
      renderMapMarkers();
      loadServiceCheckins(state.osmServices);
      return;
    }
    const requestId = ++state.osmRequestId;
    if (state.osmController) state.osmController.abort();
    state.osmController = new AbortController();
    const parentController = state.osmController;
    state.osmLoading = true;
    state.osmError = '';
    state.osmProvider = '';
    state.osmServices = [];
    renderServices();
    updateLocationStatus('Searching mapped OpenStreetMap services. LIFEGRID will try an appropriate regional or alternate Overpass provider if one is unavailable. Your coordinates are sent directly to the map-data provider and are not stored by LIFEGRID.');
    setSourceStatus('osm_directory', { state: 'checking', detail: 'Searching the selected area using a regional or alternate Overpass endpoint.' });
    const queryTemplates = OSM_TAG_FILTERS.all;
    const fragments = queryTemplates.map((part) => part
      .replaceAll('{r}', String(Math.round(radius * 1000)))
      .replaceAll('{lat}', state.userLocation.lat.toFixed(6))
      .replaceAll('{lng}', state.userLocation.lng.toFixed(6)));
    const query = `[out:json][timeout:15];(${fragments.join('')});out center qt;`;
    const providers = getOverpassProviders(state.userLocation);
    const failures = [];
    let result = null;
    try {
      for (const provider of providers) {
        if (parentController.signal.aborted || requestId !== state.osmRequestId) return;
        try {
          result = await requestOverpassProvider(provider, query, parentController);
          break;
        } catch (error) {
          if (parentController.signal.aborted || requestId !== state.osmRequestId) return;
          // Respect rate limits. Do not switch hosts to evade an explicit limit.
          if (error.status === 429 || error.status === 406) {
            throw new Error(`The map-data provider asked LIFEGRID to slow down (HTTP ${error.status}). Please wait at least 30 seconds before trying again.`);
          }
          // A malformed query is not fixed by sending it to another provider.
          if (error.status === 400) throw new Error('The map-data query was rejected. Please update LIFEGRID or try another service category.');
          failures.push(error.message || `${provider.label} failed.`);
        }
      }
      if (!result) {
        const summary = failures.length ? failures.join(' · ') : 'No map-data provider responded.';
        throw new Error(`Nearby map search is temporarily unavailable. ${summary} No fictional listings are shown; please try again later.`);
      }
      if (requestId !== state.osmRequestId) return;
      const deduped = (window.LifegridGeo ? window.LifegridGeo.dedupeServices(parseOsmServices(result.payload), 40) : parseOsmServices(result.payload)).map((item) => ({
        ...item, distance_km: haversineKm(state.userLocation, item)
      })).filter((item) => item.distance_km <= radius).sort((a, b) => a.distance_km - b.distance_km);
      state.osmRawServices = deduped;
      state.osmServices = deduped;
      state.osmProvider = result.provider.label;
      setSourceStatus('osm_directory', {
        state: state.osmServices.length ? 'available' : 'empty',
        detail: state.osmServices.length ? `${state.osmServices.length} community-mapped record(s) returned by ${result.provider.label}.` : `${result.provider.label} responded successfully; no matching services were mapped in this search area.`,
      });
      state.osmLastKey = key;
      state.osmLastRadius = radius;
      state.osmFetchedRadius = radius;
      state.osmLastFetchedAt = Date.now();
      writeOsmCache(key, radius, state.osmServices, state.osmProvider);
      updateLocationStatus(`${state.osmServices.length} OpenStreetMap records found within ${radius} km. Source: ${state.osmProvider}. Community-mapped data is not independently verified. © OpenStreetMap contributors.`);
    } catch (error) {
      if (requestId !== state.osmRequestId) return;
      state.osmError = error.message || 'Nearby map search failed. No fictional listings are shown.';
      const rateLimited = /HTTP (429|406)/i.test(state.osmError);
      setSourceStatus('osm_directory', { state: rateLimited ? 'degraded' : 'unavailable', detail: state.osmError });
      // Do not cache failures: the user can retry after the provider recovers.
      state.osmLastKey = '';
      state.osmLastRadius = 0;
      state.osmFetchedRadius = 0;
      state.osmRawServices = [];
      state.osmLastFetchedAt = 0;
      updateLocationStatus(state.osmError, true);
    } finally {
      if (requestId === state.osmRequestId) {
        state.osmLoading = false;
        state.osmController = null;
        renderServices();
        renderMapMarkers();
        loadServiceCheckins(state.osmServices);
      }
    }
  }

  function validPoint(lat, lng) {
    if (lat === null || lat === undefined || lng === null || lng === undefined || String(lat).trim() === '' || String(lng).trim() === '') return false;
    return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Number(lat) >= -90 && Number(lat) <= 90 && Number(lng) >= -180 && Number(lng) <= 180;
  }

  function getFilteredServices() {
    const query = state.serviceQuery.trim().toLowerCase();
    let items = [...state.services, ...state.osmServices].filter((item) => {
      const matchesCategory = state.serviceCategory === 'all' || item.category === state.serviceCategory;
      const searchable = [item.name, item.category, item.city, item.description, item.provider].join(' ').toLowerCase();
      const is247 = /24\/7|24\s*hours/i.test(`${item.opening_hours_raw || ''} ${item.availability || ''}`);
      const isWheelchair = ['yes', 'designated', 'limited'].includes(String(item.wheelchair || '').toLowerCase());
      return matchesCategory && (!query || searchable.includes(query)) && (!state.filterOpen247 || is247) && (!state.filterWheelchair || isWheelchair);
    }).map((item) => {
      const distance = state.userLocation && validPoint(item.lat, item.lng)
        ? haversineKm(state.userLocation, { lat: item.lat, lng: item.lng }) : null;
      return { ...item, distance_km: distance };
    });

    if (state.userLocation) {
      items = items.filter((item) => item.distance_km !== null && item.distance_km <= state.nearbyRadiusKm);
      items.sort((a, b) => a.distance_km - b.distance_km);
    }
    return items;
  }

  function renderServices() {
    const grid = $('#serviceGrid');
    const items = getFilteredServices();
    const mapSummary = $('#nearbyMapSummary');
    if (mapSummary) {
      mapSummary.textContent = !state.userLocation
        ? 'Choose a city or your location'
        : state.osmLoading
          ? 'Searching mapped places…'
          : state.osmError
            ? 'Map data temporarily unavailable'
            : `${items.length} result${items.length === 1 ? '' : 's'} within ${state.nearbyRadiusKm} km`;
    }
    if (!items.length) {
      const message = state.osmLoading
        ? 'Searching OpenStreetMap for nearby services…'
        : state.osmError
          ? `${state.osmError} No fictional listings are shown. You can retry the search.`
          : state.userLocation
            ? `No mapped services were returned within ${state.nearbyRadiusKm} km. OpenStreetMap coverage varies by place. Try another category or a wider radius.`
            : 'No LIFEGRID-reviewed listings match this search. Select “Use my location” to search community-mapped nearby places.';
      grid.innerHTML = `<div class="loading-state">${escapeHtml(message)}</div>`;
      return;
    }
    grid.innerHTML = items.map((item) => {
      const meta = categoryMeta[item.category] || { label: item.category, icon: '◇' };
      const saved = state.savedIds.includes(item.id);
      const osmRecord = Boolean(item.is_osm || isOpenStreetMapElementUrl(item.source_url));
      const status = osmRecord ? 'OPENSTREETMAP DATA · NOT VERIFIED' : item.verified ? 'LIFEGRID REVIEWED' : 'NOT VERIFIED';
      // OSM's public element/debug pages are not a place-details API. Keep the
      // community record inside LIFEGRID and offer a directions link instead.
      const source = osmRecord ? '' : safeServiceSourceUrl(item.source_url);
      const directions = validPoint(item.lat, item.lng ?? item.lon)
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${Number(item.lat)},${Number(item.lng ?? item.lon)}`)}`
        : '';
      const heading = item.distance_km !== null && window.LifegridGeo && validPoint(item.lat, item.lng ?? item.lon) ? ` ${window.LifegridGeo.compass(window.LifegridGeo.bearing(state.userLocation, item))}` : '';
      const distance = item.distance_km === null ? '' : `<span class="distance-badge">~${item.distance_km.toFixed(1)} km${heading} · straight-line</span>`;
      const organisationBadge = item.provider_identity_verified
        ? '<span class="sample-badge organisation-verified-badge" title="The provider organisation identity evidence was reviewed by a LIFEGRID administrator">VERIFIED ORGANISATION</span>' : '';
      const is247 = /24\/7|24\s*hours/i.test(`${item.opening_hours_raw || ''} ${item.availability || ''}`);
      const isWheelchair = ['yes', 'designated', 'limited'].includes(String(item.wheelchair || '').toLowerCase());
      const tagBadges = [
        is247 ? '<span class="service-tag-pill">24×7 mapped</span>' : '',
        isWheelchair ? '<span class="service-tag-pill">♿ Wheelchair access</span>' : ''
      ].filter(Boolean).join('');
      const checkin = state.serviceCheckins[String(item.id)];
      const checkinHtml = checkin
        ? `<div class="service-checkin-pill status-${escapeHtml(checkin.status)}"><strong>${escapeHtml(checkin.status_label)}</strong><small>${escapeHtml(formatRelativeAge(checkin.created_at))} · Unverified citizen check-in${checkin.note ? ` — ${escapeHtml(checkin.note)}` : ''}</small></div>`
        : '';
      return `<article class="service-card">
        <div class="service-top"><span class="service-category"><span class="category-icon">${meta.icon}</span>${escapeHtml(meta.label)}</span><span class="sample-badge ${item.verified ? 'verified-badge' : ''}">${status}</span></div>
        <h3>${escapeHtml(item.name)}</h3><div class="service-city">⌖ ${escapeHtml(item.city)}</div>
        ${organisationBadge ? `<div class="service-identity-badge">${organisationBadge}</div>` : ''}
        ${tagBadges ? `<div class="service-tag-row">${tagBadges}</div>` : ''}
        ${distance}
        ${checkinHtml}
        <p>${escapeHtml(item.description)}</p>
        <div class="service-bottom"><span class="service-availability">◷ ${escapeHtml(item.availability || 'Not confirmed')}</span><div class="service-actions">${validPoint(item.lat, item.lng ?? item.lon) ? `<button class="show-on-map" type="button" data-show-map-service="${escapeHtml(item.id)}">⌖ Show on map</button>` : ''}${directions ? `<a class="service-directions" href="${directions}" target="_blank" rel="noopener noreferrer">Directions ↗</a>` : ''}<button class="save-service" data-checkin-open="${escapeHtml(item.id)}" data-checkin-name="${escapeHtml(item.name)}" type="button">Check-in</button><button class="save-service" data-save-id="${escapeHtml(item.id)}" aria-pressed="${saved}">${saved ? '✓ Saved' : '+ Save'}</button></div></div>
        <div class="service-card-foot"><span>${escapeHtml(osmRecord ? 'OpenStreetMap community data · © OpenStreetMap contributors' : (item.provider_display_name || item.provider || 'Provider not supplied'))}</span>${source ? `<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ''}</div>
      </article>`;
    }).join('');
  }

  function updateLocationStatus(message, isError = false) {
    const status = $('#locationStatus');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  }

  function applyUserLocation(latitude, longitude, label, accuracyMetres = null) {
    if (!validPoint(latitude, longitude)) {
      updateLocationStatus('The browser returned invalid coordinates. Location was not set.', true);
      return;
    }
    // accuracy (metres) is kept only for drawing the GPS-uncertainty circle; it is never sent anywhere.
    state.userLocation = { lat: Number(latitude), lng: Number(longitude), accuracy: Number.isFinite(Number(accuracyMetres)) && Number(accuracyMetres) > 0 ? Number(accuracyMetres) : null };
    state.userLocationLabel = String(label).startsWith('City area selected: ') ? String(label).slice(20) : 'Your current location (approximate)';
    updateLocationStatus(`${label} · coordinates stay in this browser and are sent directly to OpenStreetMap for the nearby search; LIFEGRID does not store them.`);
    $('#nearbyRadius').disabled = false;
    $('#clearMyLocation').hidden = false;
    renderServices();
    renderMapMarkers();
    if (state.nearbyMap && typeof state.nearbyMap.focusLocation === 'function') {
      state.nearbyMap.focusLocation(state.userLocation.lat, state.userLocation.lng, state.nearbyRadiusKm, state.userLocation.accuracy);
    }
    loadNearbyOpenStreetMapServices();
  }

  function requestBrowserLocation() {
    if (!('geolocation' in navigator)) {
      updateLocationStatus('This browser or page does not permit location access. Try localhost or HTTPS, or enter coordinates manually.', true);
      return;
    }
    const button = $('#useMyLocation');
    button.disabled = true;
    button.textContent = 'Finding location…';
    updateLocationStatus('Waiting for your permission. LIFEGRID will use the result only in this browser.');
    const onPosition = (position) => {
      const { latitude, longitude, accuracy } = position.coords;
      const metres = Math.max(1, Math.round(accuracy));
      const caution = metres > 5000 ? ' This is a coarse network-based fix, so nearby distances may be inaccurate. Use a city search or enter coordinates for better precision.' : '';
      applyUserLocation(latitude, longitude, `Location enabled (reported accuracy approximately ${metres} m).${caution}`, accuracy);
      button.disabled = false;
      button.textContent = '⌖ Update my location';
    };
    const onFailure = (error) => {
      const messages = {
        1: 'Location permission was denied. Enable it in your browser settings or continue without nearby sorting.',
        2: 'Your device could not determine a location. Try again or continue without nearby sorting.',
        3: 'The location request timed out. Try again when your device has a clearer location signal.'
      };
      updateLocationStatus(messages[error.code] || 'Could not get your location. You can continue using the directory.', true);
      button.disabled = false;
      button.textContent = '⌖ Try location again';
    };
    // Ask for a precise GPS fix first; if that times out or fails, fall back to a coarse fix quickly.
    navigator.geolocation.getCurrentPosition(onPosition, (error) => {
      if (error.code === 1) { onFailure(error); return; }
      navigator.geolocation.getCurrentPosition(onPosition, onFailure, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  }

  function applyManualLocation() {
    const latitude = $('#manualLat').value.trim();
    const longitude = $('#manualLng').value.trim();
    if (!latitude || !longitude || !validPoint(latitude, longitude)) {
      updateLocationStatus('Enter a valid latitude and longitude to use a manual location.', true);
      return;
    }
    applyUserLocation(latitude, longitude, 'Manual coordinates enabled');
  }

  function clearUserLocation() {
    state.userLocation = null;
    state.osmRequestId += 1;
    if (state.osmController) state.osmController.abort();
    state.osmController = null;
    state.osmServices = []; state.osmRawServices = []; state.osmError = ''; state.osmProvider = ''; state.osmLastKey = ''; state.osmLastRadius = 0; state.osmFetchedRadius = 0; state.osmLastFetchedAt = 0; state.osmLoading = false;
    $('#manualLat').value = '';
    $('#manualLng').value = '';
    $('#nearbyRadius').disabled = true;
    $('#clearMyLocation').hidden = true;
    $('#useMyLocation').disabled = false;
    $('#useMyLocation').textContent = '⌖ Use my location';
    updateLocationStatus("Location is off. Nearby search is not running.");
    renderServices();
    renderMapMarkers();
  }

  function renderCommunity() {
    const grid = $('#communityGrid');
    if (!state.community.length) {
      grid.innerHTML = '<div class="loading-state">No approved community updates yet. Share an update for moderator review.</div>';
      return;
    }
    const signedIn = document.body.dataset.authenticated === 'true';
    grid.innerHTML = state.community.map((item, index) => `
      <article class="community-card"><div class="community-icon">${index % 2 === 0 ? '↗' : '◎'}</div><div>
        <span class="community-type">${escapeHtml(item.type)}</span><h3>${escapeHtml(item.title)}</h3>
        <div class="community-org">${escapeHtml(item.verified_organization_name || item.organisation)} · ${escapeHtml(item.location)}</div>
        ${item.provider_identity_verified ? '<span class="sample-badge organisation-verified-badge">VERIFIED ORGANISATION</span>' : ''}
        <p>${escapeHtml(item.description)}</p>
        <div class="community-card-foot"><span>Moderator approved</span><span>Reviewed</span></div>
        ${item.type === 'Volunteer opportunity' && !item.is_demo ? `<div class="community-join-row"><span>${Number(item.volunteer_count || 0)} approved volunteer(s)</span>${!signedIn ? '<a class="community-join-button" href="/account">Sign in to join</a>' : ['pending','approved'].includes(item.viewer_signup_status) ? `<span class="community-request-state">${escapeHtml(item.viewer_signup_status)} registration</span>${item.viewer_signup_status === 'approved' && item.provider_identity_verified ? `<button type="button" class="community-text-button" data-message-opportunity="${escapeHtml(item.id)}">Message verified organisation</button>` : ''}<button type="button" class="community-text-button" data-withdraw-opportunity="${escapeHtml(item.id)}">Withdraw</button>` : `<button type="button" class="community-join-button" data-join-opportunity="${escapeHtml(item.id)}">Request to join</button>`}</div>` : ''}
      </div></article>`).join('');
  }

  function incidentStatusLabel(status) {
    return ({
      submitted: 'Received · awaiting review',
      reviewing: 'Under moderator review',
      coordination: 'Coordination note recorded',
      closed: 'Closed by moderator',
      rejected: 'Not accepted',
    })[status] || 'Status unavailable';
  }

  async function loadIncidentReports() {
    const host = $('#myIncidentReports');
    if (!host) return;
    try {
      const data = await fetchJson('/api/response/reports/mine');
      const reports = data.reports || [];
      host.innerHTML = reports.length ? reports.map(report => `
        <article class="community-mini-item incident-report-item">
          <strong>${escapeHtml(report.title)}</strong>
          <span>${escapeHtml(report.reference_code)} · ${escapeHtml(report.approximate_area)} · ${escapeHtml(report.created_at)}</span>
          <span class="incident-status-pill status-${escapeHtml(report.status)}">${escapeHtml(report.status_label || incidentStatusLabel(report.status))}</span>
          ${report.coordinator_note ? `<p><strong>Private moderator note:</strong> ${escapeHtml(report.coordinator_note)}</p>` : ''}
        </article>`).join('') : '<p class="community-empty">You have not submitted any incident reports.</p>';
    } catch (error) {
      host.innerHTML = `<p class="community-empty">${escapeHtml(error.message)}</p>`;
    }
  }

  async function loadCommunityHub() {
    const host = $('#communityHub');
    if (!host) return;
    try {
      const data = await fetchJson('/api/community/hub');
      state.communityHub = data;
      renderCommunityHub(data);
    } catch (error) {
      const groups = $('#communityGroups'); if (groups) groups.innerHTML = `<p class="community-empty">${escapeHtml(error.message)}</p>`;
    }
  }

  function renderCommunityHub(data) {
    const groups = $('#communityGroups');
    const resources = $('#resourceContributionGrid');
    if (groups) groups.innerHTML = (data.groups || []).length ? data.groups.map(group => {
      let action = '<a class="community-join-button" href="/account">Sign in to join</a>';
      if (document.body.dataset.authenticated === 'true') {
        if (group.is_creator) action = '<span class="community-request-state">Group you created</span>';
        else if (group.membership_status === 'pending' || group.membership_status === 'approved') action = `<span class="community-request-state">${escapeHtml(group.membership_status)} member request</span>${group.membership_status === 'approved' && group.coordinator_messaging ? `<button type="button" class="community-text-button" data-message-group="${escapeHtml(group.id)}">Message verified organisation</button>` : ''}<button type="button" class="community-text-button" data-leave-group="${escapeHtml(group.id)}">Withdraw</button>`;
        else action = `<button type="button" class="community-join-button" data-join-group="${escapeHtml(group.id)}">Request to join</button>`;
      }
      return `<article class="community-mini-item"><strong>${escapeHtml(group.name)}</strong>${group.verified_organization_name ? `<span class="organisation-mini-badge">Verified LIFEGRID organisation · ${escapeHtml(group.verified_organization_name)}</span>` : ''}<span>${escapeHtml(group.location)} · ${Number(group.member_count || 0)} member(s)</span><p>${escapeHtml(group.description)}</p>${action}</article>`;
    }).join('') : '<p class="community-empty">No approved groups yet. Start one after signing in.</p>';
    if (resources) resources.innerHTML = (data.resources || []).length ? data.resources.map(item => `<article class="community-mini-item"><strong>${escapeHtml(item.title)}</strong>${item.verified_organization_name ? `<span class="organisation-mini-badge">Verified LIFEGRID organisation · ${escapeHtml(item.verified_organization_name)}</span>` : ''}<span>${escapeHtml(item.contribution_type)} · ${escapeHtml(item.location)}</span><p>${escapeHtml(item.quantity)} · ${escapeHtml(item.details)}</p><small>Moderator approved offer · confirm availability directly</small></article>`).join('') : '<p class="community-empty">No reviewed resource offers are currently published.</p>';
    const me = data.me;
    if (!me) return;
    const volunteerProfileForm = $('#volunteerProfileForm');
    if (volunteerProfileForm && me.volunteer_profile) {
      volunteerProfileForm.elements.interests.value = me.volunteer_profile.interests || '';
      volunteerProfileForm.elements.availability.value = me.volunteer_profile.availability || 'flexible';
      volunteerProfileForm.elements.remote_ok.checked = Boolean(me.volunteer_profile.remote_ok);
    }
    const renderItems = (selector, items, renderer, empty) => { const node = $(selector); if (node) node.innerHTML = items.length ? items.map(renderer).join('') : `<p class="community-empty">${empty}</p>`; };
    renderItems('#myCreatedGroups', me.created_groups || [], item => `<article class="community-mini-item"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.location)} · ${escapeHtml(item.status)}</span></article>`, 'You have not submitted a group request yet.');
    renderItems('#myCommunityGroups', me.memberships || [], item => `<article class="community-mini-item"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.location)} · ${escapeHtml(item.status)}</span>${item.status === 'approved' && item.coordinator_messaging ? `<button type="button" class="community-text-button" data-message-group="${escapeHtml(item.group_id)}">Message verified organisation</button>` : ''}${['pending','approved'].includes(item.status) ? `<button type="button" class="community-text-button" data-leave-group="${escapeHtml(item.group_id)}">Withdraw</button>` : ''}</article>`, 'No group requests or memberships yet.');
    renderItems('#myVolunteerSignups', me.signups || [], item => `<article class="community-mini-item"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.location)} · ${escapeHtml(item.status)}</span>${item.status === 'approved' && item.coordinator_messaging ? `<button type="button" class="community-text-button" data-message-opportunity="${escapeHtml(item.community_id)}">Message verified organisation</button>` : ''}${['pending','approved'].includes(item.status) ? `<button type="button" class="community-text-button" data-withdraw-opportunity="${escapeHtml(item.community_id)}">Withdraw</button>` : ''}</article>`, 'No volunteer sign-ups yet.');
    renderItems('#myResourceContributions', me.contributions || [], item => `<article class="community-mini-item"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.contribution_type)} · ${escapeHtml(item.status)}</span></article>`, 'No resource offers submitted yet.');
    renderItems('#myCommunityActivity', me.activity || [], item => `<article class="community-mini-item"><strong>${escapeHtml(item.summary)}</strong><span>${escapeHtml(item.activity_type.replaceAll('_',' '))} · ${escapeHtml(item.created_at)}</span></article>`, 'Your community actions will appear here.');
  }

  async function communityAction(url, feedbackSelector = null, payload = {}) {
    try {
      const result = await fetchJson(url, { method: 'POST', headers: csrfHeaders(), body: JSON.stringify(payload) });
      if (feedbackSelector) setFeedback(feedbackSelector, result.message, false);
      showToast(result.message || 'Your request was saved.');
      await Promise.all([loadCommunityHub(), fetchJson('/api/community').then(data => { state.community = data.items || []; renderCommunity(); })]);
      return true;
    } catch (error) {
      if (feedbackSelector) setFeedback(feedbackSelector, error.message, true);
      else showToast(error.message);
      return false;
    }
  }

  async function loadCommunityMessages() {
    const host = $('#communityMessageThreads');
    if (!host) return;
    try {
      const data = await fetchJson('/api/community/messages');
      host.innerHTML = (data.threads || []).length ? data.threads.map(thread => `<button type="button" class="community-thread-item" data-open-message-thread="${escapeHtml(thread.id)}"><strong>${escapeHtml(thread.peer_name)}</strong><span>${escapeHtml(thread.context_title || thread.context_type)} · ${escapeHtml(thread.context_type)}</span><p>${escapeHtml(thread.last_message || 'No messages yet')}</p>${Number(thread.unread_count || 0) ? `<small>${Number(thread.unread_count)} unread</small>` : ''}</button>`).join('') : '<p class="community-empty">No private conversations yet. After approval, messaging is available only with a verified organisation coordinator.</p>';
    } catch (error) { host.innerHTML = `<p class="community-empty">${escapeHtml(error.message)}</p>`; }
  }

  async function openCommunityMessageThread(threadId) {
    try {
      const data = await fetchJson(`/api/community/messages/${encodeURIComponent(threadId)}`);
      const view = $('#communityMessageView');
      view.hidden = false;
      view.dataset.threadId = threadId;
      $('#communityMessagePeer').textContent = data.thread.peer_name;
      $('#communityMessageContext').textContent = `${data.thread.context_type} · ${data.thread.context_title}`;
      $('#communityMessageList').innerHTML = (data.messages || []).map(message => `<div class="community-message-bubble ${message.is_mine ? 'mine' : 'theirs'}"><p>${escapeHtml(message.body)}</p><small>${escapeHtml(message.created_at)}</small></div>`).join('') || '<p class="community-empty">Start the coordination conversation with a message.</p>';
      $('#communityMessageList').scrollTop = $('#communityMessageList').scrollHeight;
      await loadCommunityMessages();
    } catch (error) { showToast(error.message); }
  }

  async function startCommunityMessage(contextType, contextId) {
    try {
      const data = await fetchJson('/api/community/messages/start', { method: 'POST', headers: csrfHeaders(), body: JSON.stringify({ context_type: contextType, context_id: contextId }) });
      await loadCommunityMessages();
      await openCommunityMessageThread(data.thread_id);
    } catch (error) { showToast(error.message); }
  }

  async function sendCommunityMessage(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const threadId = $('#communityMessageView').dataset.threadId;
    if (!threadId) return;
    const sendButton = $('button[type="submit"]', form);
    sendButton.disabled = true;
    try {
      const data = await fetchJson(`/api/community/messages/${encodeURIComponent(threadId)}`, { method: 'POST', headers: csrfHeaders(), body: JSON.stringify({ body: form.elements.body.value }) });
      setFeedback('#communityMessageFeedback', data.message, false);
      form.reset();
      await openCommunityMessageThread(threadId);
    } catch (error) { setFeedback('#communityMessageFeedback', error.message, true); }
    finally { sendButton.disabled = false; }
  }

  function initMap() {
    if (!window.LifegridWorldMap) {
      ['#worldMap', '#nearbyMap'].forEach((selector) => {
        const node = $(selector);
        if (node) node.innerHTML = '<div class="loading-state">The interactive map component could not be loaded. Nearby results remain available in the list.</div>';
      });
      return;
    }
    const worldNode = $('#worldMap');
    const nearbyNode = $('#nearbyMap');
    if (worldNode && !state.map) {
      state.map = window.LifegridWorldMap.mount(worldNode, {
        imageSrc: '/static/img/world-map.svg', center: [10, 22], zoom: 1.8
      });
    }
    if (nearbyNode && !state.nearbyMap) {
      state.nearbyMap = window.LifegridWorldMap.mount(nearbyNode, {
        imageSrc: '/static/img/world-map.svg', center: [78.9629, 22.5937], zoom: 4.2, mode: 'local'
      });
    }
    renderMapMarkers();
  }

  function renderMapMarkers() {
    const eventItems = getFilteredAlerts();
    const serviceItems = getFilteredServices();
    const sightlines = computeLifelineSightlines();
    if (state.map && typeof state.map.render === 'function') {
      // The global situation map remains a world view; local searches live below in Find Help.
      state.map.render(eventItems, [], null, state.nearbyRadiusKm, {
        naturalEvents: state.nasaEonetItems,
        showNaturalEvents: state.showNasaOnMap
      });
    }
    if (state.nearbyMap && typeof state.nearbyMap.render === 'function') {
      state.nearbyMap.render([], serviceItems, state.userLocation, state.nearbyRadiusKm, { sightlines });
    }
    renderLifelineRadar();
    renderLocalHazardRadar();
  }

  function updateSavedCount() { $('#savedCount').textContent = String(state.savedIds.length); }

  function toggleSaved(id) {
    if (state.savedIds.includes(id)) {
      state.savedIds = state.savedIds.filter((savedId) => savedId !== id);
      showToast('Removed from your saved list.');
    } else {
      state.savedIds.push(id);
      showToast('Saved in this browser.');
    }
    persistSavedIds();
    renderServices();
    renderSavedModal();
  }

  function renderSavedModal() {
    const container = $('#savedItems');
    if (!container) return;
    const saved = [
      ...state.services, ...state.osmServices,
      ...state.officialDirectoryItems.map((item) => ({ ...item, city: item.location || item.district || 'Odisha', saved_kind: 'official', availability: 'Official source listing · current availability not confirmed' }))
    ].filter((item) => state.savedIds.includes(String(item.id)));
    if (!saved.length) {
      container.innerHTML = '<div class="empty-saved">You have not saved any directory entries yet.</div>';
      return;
    }
    container.innerHTML = saved.map((item) => `<div class="saved-row"><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.city)} · ${item.saved_kind === 'official' ? 'official source listing · availability not confirmed' : item.verified ? 'LIFEGRID-reviewed listing' : 'not independently verified'}</small></div><button data-remove-saved="${escapeHtml(item.id)}">Remove</button></div>`).join('');
  }

  function renderIntegrationEmpty(message) {
    return `<div class="integration-empty">${escapeHtml(message)}</div>`;
  }

  async function lookupAirQuality(latitude, longitude, place) {
    const host = $('#airQualityResult');
    if (!host) return;
    host.innerHTML = '<span class="weather-loading">Retrieving CAMS Global air-quality model values…</span>';
    setSourceStatus('open_meteo_air_quality', { state: 'checking', detail: `Requesting air-quality model data near ${place}.` });
    try {
      const data = await fetchJson(`/api/air-quality?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}&place=${encodeURIComponent(place)}`);
      setSourceStatus('open_meteo_air_quality', { state: 'available', detail: 'CAMS Global model values returned; not local monitor-station readings.' });
      const metric = (value, unit) => value === null || value === undefined ? 'Not supplied' : `${escapeHtml(value)} ${unit}`;
      host.innerHTML = `<div class="air-quality-top"><strong>Air quality model · ${escapeHtml(data.place)}</strong><small>${escapeHtml(data.time || 'Time not supplied')}</small></div>
        <div class="air-quality-metrics"><span>PM2.5 <b>${metric(data.pm2_5, 'µg/m³')}</b></span><span>PM10 <b>${metric(data.pm10, 'µg/m³')}</b></span><span>US AQI model index <b>${metric(data.us_aqi, '')}</b></span><span>NO₂ <b>${metric(data.nitrogen_dioxide, 'µg/m³')}</b></span><span>SO₂ <b>${metric(data.sulphur_dioxide, 'µg/m³')}</b></span><span>Ozone <b>${metric(data.ozone, 'µg/m³')}</b></span></div>
        <div class="air-quality-note">${escapeHtml(data.resolution_note)} Source: <a href="${escapeHtml(data.source_url)}" target="_blank" rel="noopener noreferrer">Open-Meteo Air Quality ↗</a></div>`;
    } catch (error) {
      setSourceStatus('open_meteo_air_quality', { state: 'unavailable', detail: error.message || 'Air-quality model lookup failed.' });
      host.innerHTML = renderIntegrationEmpty('Air-quality model data is currently unavailable. No sample values are shown.');
    }
  }

  async function lookupImdWarnings(district, station = '') {
    const host = $('#imdWarningsResult');
    if (!host) return;
    host.innerHTML = '<span class="weather-loading">Checking official IMD district warnings…</span>';
    const requestedStation = station.trim() || district;
    setSourceStatus('imd_district_warnings', { state: 'checking', detail: `Checking district warnings for ${district} and station nowcasts for ${requestedStation}.` });
    try {
      const data = await fetchJson(`/api/india/imd-warnings?district=${encodeURIComponent(district)}&station=${encodeURIComponent(requestedStation)}`);
      const warningRows = data.warnings || [];
      const nowcastRows = data.nowcasts || [];
      const hasItems = warningRows.length || nowcastRows.length;
      setSourceStatus('imd_district_warnings', { state: data.partial ? 'degraded' : (hasItems ? 'available' : 'empty'), detail: `IMD returned ${warningRows.length} district warning(s) for ${district} and ${nowcastRows.length} station nowcast(s) for ${requestedStation}.` });
      if (!hasItems) {
        host.innerHTML = renderIntegrationEmpty(`IMD returned successfully, but no matching records were found for district “${district}” or station “${requestedStation}”. Check both names. This is not a statement that no hazard exists.`);
        return;
      }
      const warningHtml = warningRows.map((row) => `<article class="integration-item"><strong>${escapeHtml(row.district)} · District outlook</strong><small>Issued: ${escapeHtml(row.issued)} ${escapeHtml(row.issued_utc || '')}</small>${(row.days || []).map((day) => `<p><b>${escapeHtml(day.label)} · ${escapeHtml(day.colour)}</b>: ${escapeHtml((day.warnings || []).join(', '))}</p>`).join('') || '<p>No warning code was listed in this district outlook. This does not replace local official updates.</p>'}<a href="${escapeHtml(row.source_url)}" target="_blank" rel="noopener noreferrer">IMD source ↗</a></article>`).join('');
      const nowcastHtml = nowcastRows.map((row) => `<article class="integration-item"><strong>${escapeHtml(row.station)} · Nowcast</strong><small>${escapeHtml(row.date || '')} · Valid until ${escapeHtml(row.valid_until || 'not supplied')} · ${escapeHtml(row.colour)}</small><p>${escapeHtml(row.message)}</p><a href="${escapeHtml(row.source_url)}" target="_blank" rel="noopener noreferrer">IMD source ↗</a></article>`).join('');
      host.innerHTML = `${warningHtml}${nowcastHtml}${data.partial ? '<div class="integration-note">One of the two IMD endpoints was unavailable; partial results are shown.</div>' : ''}<div class="integration-note">Follow the original IMD bulletin and local authority instructions. LIFEGRID is not an official alert issuer.</div>`;
    } catch (error) {
      const message = error.message || 'IMD lookup failed.';
      const needsSetup = /credential|configuration|provider-issued|API access/i.test(message);
      const needsAccess = /access|register|authori[sz]ation|HTTP 401|HTTP 403|rejected/i.test(message);
      const stateName = needsSetup ? 'needs_configuration' : (needsAccess ? 'needs_access' : 'unavailable');
      setSourceStatus('imd_district_warnings', { state: stateName, detail: message });
      host.innerHTML = `<div class="provider-access-note"><strong>IMD live API access is not enabled for this LIFEGRID installation.</strong><p>${escapeHtml(message)}</p><p><b>What to do:</b> Open the IMD API portal, create an account and verify it. Then contact IMD API support to confirm that API access is enabled and ask for the exact authentication header name and value for the district-warning and nowcast endpoints. Do not paste your password or API token into this page.</p><div class="provider-access-actions"><a href="https://api.imd.gov.in/public/register.php" target="_blank" rel="noopener noreferrer">Create IMD API account ↗</a><a href="https://api.imd.gov.in/public/login.php" target="_blank" rel="noopener noreferrer">IMD API login ↗</a><a href="https://api.imd.gov.in/public/contact.php" target="_blank" rel="noopener noreferrer">IMD API support ↗</a><a href="https://api.imd.gov.in/public/api_reference.html" target="_blank" rel="noopener noreferrer">API reference ↗</a></div><p class="integration-note">You can still view official public warning maps:</p><div class="provider-access-actions"><a href="https://mausam.imd.gov.in/responsive/districtWiseWarningGIS.php" target="_blank" rel="noopener noreferrer">District-wise warning map ↗</a><a href="https://mausam.imd.gov.in/responsive/stationWiseNowcastGIS.php" target="_blank" rel="noopener noreferrer">Station nowcast map ↗</a></div></div>`;
    }
  }

  async function lookupSachetAlerts() {
    const host = $('#sachetAlertsResult');
    const button = $('#loadSachetAlerts');
    if (!host || !button) return;
    button.disabled = true;
    host.innerHTML = '<span class="weather-loading">Checking the NDMA SACHET CAP feed…</span>';
    setSourceStatus('sachet_cap', { state: 'checking', detail: 'Requesting official SACHET CAP alerts.' });
    try {
      const data = await fetchJson('/api/india/sachet-alerts');
      const alerts = data.alerts || [];
      setSourceStatus('sachet_cap', { state: alerts.length ? 'available' : 'empty', detail: `${alerts.length} current public CAP alert(s) returned.` });
      host.innerHTML = alerts.length ? alerts.map((item) => `<article class="integration-item"><strong>${escapeHtml(item.headline)}</strong><small>${escapeHtml(item.sender)} · ${escapeHtml(item.sent)} · ${escapeHtml(item.severity)} · ${escapeHtml(item.urgency)}</small><p>${escapeHtml(item.description || item.event)}</p>${item.areas?.length ? `<small>Affected area: ${escapeHtml(item.areas.join('; '))}</small>` : ''}${item.instruction ? `<p><b>Official instruction:</b> ${escapeHtml(item.instruction)}</p>` : ''}<small>Expires: ${escapeHtml(item.expires || 'Not supplied')}</small><a href="${escapeHtml(item.source_url)}" target="_blank" rel="noopener noreferrer">NDMA SACHET source ↗</a></article>`).join('') : renderIntegrationEmpty('SACHET connected, but no current public, actual, unexpired CAP alerts were returned.');
    } catch (error) {
      const message = error.message || 'SACHET feed failed.';
      const needsAccess = /access|HTTP 401|HTTP 403/i.test(message);
      const needsSetup = /identifier|configured|authorised/i.test(message);
      setSourceStatus('sachet_cap', { state: needsAccess ? 'needs_access' : (needsSetup ? 'needs_configuration' : 'unavailable'), detail: message });
      host.innerHTML = `<div class="provider-access-note"><strong>${needsSetup ? 'The direct CAP feed needs an NDMA-issued identifier.' : (needsAccess ? 'NDMA did not authorise this CAP feed request.' : 'The SACHET CAP feed could not be retrieved.')}</strong><p>${escapeHtml(message)} No example alerts are displayed. You can still view the public alerts and RSS subscription options on the NDMA portal.</p><div class="provider-access-actions"><a href="https://sachet.ndma.gov.in/" target="_blank" rel="noopener noreferrer">View current NDMA alerts ↗</a><a href="https://sachet.ndma.gov.in/CapFeed" target="_blank" rel="noopener noreferrer">Choose State/UT RSS feed ↗</a><a href="https://sachet.ndma.gov.in/docs/Integration_Guide_For_Agencies.pdf" target="_blank" rel="noopener noreferrer">CAP XML integration guide ↗</a></div></div>`;
    } finally {
      button.disabled = false;
    }
  }

  async function lookupReliefWeb(country = '') {
    const host = $('#reliefWebResult');
    const button = $('#reliefWebForm button[type="submit"]');
    if (!host) return;
    if (button) button.disabled = true;
    host.innerHTML = '<span class="weather-loading">Retrieving humanitarian reports…</span>';
    setSourceStatus('reliefweb', { state: 'checking', detail: 'Requesting the ReliefWeb reports API.' });
    try {
      const data = await fetchJson(`/api/humanitarian/reports?country=${encodeURIComponent(country)}`);
      if (data.api_enabled === false) {
        setSourceStatus('reliefweb', { state: 'needs_configuration', detail: data.message || 'Automated API requests need an approved appname.' });
        const countryLine = country ? `On the ReliefWeb page, search or filter for “${escapeHtml(country)}”.` : 'Use the country and topic filters on the ReliefWeb page.';
        host.innerHTML = `<div class="provider-access-note"><strong>Automated ReliefWeb results need an approved appname.</strong><p>${escapeHtml(data.message || 'The API has not been enabled for this installation.')}</p><p>${countryLine}</p><div class="provider-access-actions"><a href="${escapeHtml(data.public_search_url || 'https://reliefweb.int/updates')}" target="_blank" rel="noopener noreferrer">Browse public ReliefWeb updates ↗</a><a href="${escapeHtml(data.api_docs_url || 'https://apidoc.reliefweb.int/')}" target="_blank" rel="noopener noreferrer">API documentation ↗</a><a href="${escapeHtml(data.appname_request_url || 'https://apidoc.reliefweb.int/')}" target="_blank" rel="noopener noreferrer">Request an appname ↗</a></div><p class="integration-note">ReliefWeb’s request form says it accepts official organisation email addresses, not personal Gmail/Yahoo/Hotmail accounts. If this is an organisation project, ask the adult project owner or organisation administrator to submit it. Do not invent an organisation email.</p></div>`;
        return;
      }
      const reports = data.reports || [];
      setSourceStatus('reliefweb', { state: reports.length ? 'available' : 'empty', detail: `${reports.length} humanitarian report(s) returned.` });
      host.innerHTML = reports.length ? reports.map((item) => `<article class="integration-item"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.country)} · ${escapeHtml(item.source_name)} · ${escapeHtml(item.created)}</small>${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ''}<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Read original report ↗</a></article>`).join('') : renderIntegrationEmpty('ReliefWeb connected, but no matching reports were returned.');
    } catch (error) {
      const message = error.message || 'ReliefWeb request failed.';
      const needsAccess = /access|HTTP 401|HTTP 403|did not accept this appname/i.test(message);
      const needsSetup = /appname|approved/i.test(message);
      setSourceStatus('reliefweb', { state: needsAccess ? 'needs_access' : (needsSetup ? 'needs_configuration' : 'unavailable'), detail: message });
      host.innerHTML = `<div class="provider-access-note"><strong>ReliefWeb API did not accept this appname.</strong><p>${escapeHtml(message)}</p><div class="provider-access-actions"><a href="https://reliefweb.int/updates" target="_blank" rel="noopener noreferrer">Browse public reports ↗</a><a href="https://docs.google.com/forms/d/e/1FAIpQLScR5EE_SBhweLLg_2xMCnXNbT6md4zxqIB00OL0yZWyrqX_Nw/viewform" target="_blank" rel="noopener noreferrer">Request or review appname ↗</a></div><p class="integration-note">Use only a provider-approved appname. ReliefWeb says the request needs an official organisation email; personal email providers are not accepted.</p></div>`;
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function loadDisasterHistory() {
    const host = $('#disasterHistoryResult');
    if (!host) return;
    const days = $('#disasterHistoryDays')?.value || '30';
    host.innerHTML = '<span class="weather-loading">Loading LIFEGRID-collected event history…</span>';
    try {
      const data = await fetchJson(`/api/history/disasters?days=${encodeURIComponent(days)}`);
      const categories = data.categories || [];
      setSourceStatus('gdacs_archive', { state: data.total_tracked ? 'available' : 'empty', detail: `${data.total_tracked} unique GDACS event(s) have been recorded by this installation.` });
      if (!data.total_tracked) {
        host.innerHTML = renderIntegrationEmpty('No live GDACS events have been archived by this LIFEGRID installation yet. Use Refresh in World Situation when the live feed is available. This history is not a complete historical global archive.');
        return;
      }
      const maxValue = Math.max(1, ...categories.map((item) => Number(item.total) || 0));
      const bars = categories.map((item) => `<div class="history-category"><span>${escapeHtml(item.category)}</span><div><i style="width:${Math.max(2, (Number(item.total) / maxValue) * 100)}%"></i></div><b>${Number(item.total) || 0}</b></div>`).join('');
      const events = (data.events || []).slice(0, 8).map((item) => `<li><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.category)} · ${escapeHtml(item.region)} · ${escapeHtml(item.severity)}</span><small>First seen by LIFEGRID: ${escapeHtml(item.first_seen_at)} · Seen ${Number(item.observed_count) || 1} time(s)</small></li>`).join('');
      host.innerHTML = `<div class="history-stats"><strong>${Number(data.total_tracked) || 0}</strong><span>unique events tracked overall</span><strong>${Number(data.observed_in_period) || 0}</strong><span>first observed in selected period</span></div>${bars || renderIntegrationEmpty('No events were first observed in the selected period.')}<p class="integration-note">Archive began: ${escapeHtml(data.oldest_observation || 'Not yet started')}. ${escapeHtml(data.note)}</p><ul class="history-events">${events}</ul>`;
    } catch (error) {
      setSourceStatus('gdacs_archive', { state: 'unavailable', detail: error.message || 'Local disaster history failed.' });
      host.innerHTML = renderIntegrationEmpty('The local disaster history could not be loaded.');
    }
  }

  async function lookupWeather(city) {
    const result = $('#weatherResult');
    result.innerHTML = '<span class="weather-loading">Retrieving current weather…</span>';
    setSourceStatus('open_meteo_geocoding', { state: 'checking', detail: `Resolving ${city} through Open-Meteo.` });
    setSourceStatus('open_meteo_weather', { state: 'checking', detail: `Retrieving current model data for ${city}.` });
    try {
      const data = await fetchJson(`/api/weather?city=${encodeURIComponent(city)}`);
      const weatherIsStale = data.stale === true;
      setSourceStatus('open_meteo_geocoding', { state: 'available', detail: `Open-Meteo resolved ${data.place}.` });
      setSourceStatus('open_meteo_weather', {
        state: weatherIsStale ? 'degraded' : 'available',
        detail: weatherIsStale ? (data.cache_note || 'Showing a recent saved weather observation; this is not live.') : `Current model conditions retrieved for ${data.place}.`
      });
      const freshnessNotice = weatherIsStale
        ? `<div class="weather-source"><strong>Saved observation — NOT LIVE.</strong> ${escapeHtml(data.cache_note || 'The provider is temporarily rate-limiting refresh requests.')}</div>`
        : '';
      result.innerHTML = `<div class="weather-current"><div><span class="weather-place">${escapeHtml(data.place)}</span><strong>${escapeHtml(data.temperature)}°C</strong><span>${escapeHtml(data.description)}</span></div>
        <div class="weather-metrics"><span>Feels like <b>${escapeHtml(data.feels_like)}°C</b></span><span>Humidity <b>${escapeHtml(data.humidity)}%</b></span><span>Wind <b>${escapeHtml(data.wind_speed)} km/h</b></span><span>Precipitation <b>${escapeHtml(data.precipitation)} mm</b></span></div></div>
        ${freshnessNotice}
        <div class="weather-source">Updated ${escapeHtml(data.updated_at)} · Source: <a href="${escapeHtml(data.source_url)}" target="_blank" rel="noopener noreferrer">Open-Meteo ↗</a>. Model data is not an official warning.</div>`;
      if (Number.isFinite(Number(data.latitude)) && Number.isFinite(Number(data.longitude))) {
        await lookupAirQuality(data.latitude, data.longitude, data.place);
      }
    } catch (error) {
      const noMatch = /no matching place/i.test(error.message || '');
      if (noMatch) {
        setSourceStatus('open_meteo_geocoding', { state: 'empty', detail: 'Open-Meteo responded, but no matching city was found.' });
      } else {
        setSourceStatus('open_meteo_weather', { state: 'unavailable', detail: error.message || 'Weather lookup failed.' });
        await loadSourceStatuses();
      }
      result.innerHTML = `<span class="weather-error">${escapeHtml(error.message)}</span>`;
    }
  }

  function appendMessage(text, type, related = [], mode = 'rules-based-guide', sources = [], languageNote = null) {
    const messages = $('#chatMessages');
    const article = document.createElement('div');
    article.className = `message ${type === 'user' ? 'user-message' : 'assistant-message'}`;
    if (type !== 'user') {
      const avatar = document.createElement('span'); avatar.className = 'message-avatar'; avatar.textContent = '✳'; article.appendChild(avatar);
    }
    const bubble = document.createElement('div'); bubble.className = 'message-bubble';
    const paragraph = document.createElement('p'); paragraph.textContent = text; bubble.appendChild(paragraph);
    if (type !== 'user') {
      const small = document.createElement('small');
      small.textContent = mode === 'ollama-grounded'
        ? 'Local AI · grounded with retrieved LIFEGRID data · verify important information at the source'
        : mode === 'safety-response'
          ? 'Safety guidance · use official emergency services'
          : mode === 'rules-grounded-fallback'
            ? 'Built-in guide · live data retrieved where available · local AI unavailable'
            : 'Built-in information guide · verify important information at the source';
      bubble.appendChild(small);
      if (languageNote) {
        const note = document.createElement('small'); note.className = 'assistant-language-warning';
        note.textContent = languageNote; bubble.appendChild(note);
      }
      if (related.length) {
        const list = document.createElement('ul'); list.className = 'assistant-results';
        related.forEach((item) => {
          const li = document.createElement('li');
          const label = item.verified ? 'moderator reviewed; availability not guaranteed' : 'unverified';
          li.textContent = `${item.name} — ${item.city} (${label})`;
          list.appendChild(li);
        });
        bubble.appendChild(list);
      }
      if (sources.length) {
        const sourceWrap = document.createElement('div'); sourceWrap.className = 'assistant-source-list';
        const heading = document.createElement('strong'); heading.textContent = 'Sources'; sourceWrap.appendChild(heading);
        sources.forEach((item) => {
          const href = String(item.url || '');
          const internalHref = /^\/#(?:help|community)$/.test(href) ? href : '';
          const externalHref = safeUrl(href);
          if (!internalHref && !externalHref) return;
          const link = document.createElement('a');
          link.href = internalHref || externalHref;
          link.textContent = item.label || 'Open source';
          if (item.updated_at) link.title = `Source time: ${item.updated_at}`;
          if (externalHref) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
          sourceWrap.appendChild(link);
        });
        if (sourceWrap.querySelector('a')) bubble.appendChild(sourceWrap);
      }
    }
    article.appendChild(bubble); messages.appendChild(article); messages.scrollTop = messages.scrollHeight;
  }

  async function submitChat(value) {
    const question = value.trim();
    if (!question) return;
    appendMessage(question, 'user');
    $('#chatInput').value = '';
    const language = $('#assistantLanguage')?.value || 'en';
    const city = $('#assistantCity')?.value.trim() || '';
    const history = state.assistantHistory.slice(-6);
    state.assistantHistory.push({ role: 'user', content: question });
    const sendButton = $('#chatForm button[type="submit"]');
    if (sendButton) sendButton.disabled = true;
    try {
      const data = await postJson('/api/assistant', { message: question, language, city, history });
      appendMessage(data.reply, 'assistant', data.related || [], data.mode || 'rules-based-guide', data.sources || [], data.language_note || null);
      state.assistantHistory.push({ role: 'assistant', content: data.reply });
    } catch (error) {
      appendMessage(error.message, 'assistant');
      state.assistantHistory.pop();
    }
    finally { if (sendButton) sendButton.disabled = false; }
  }

  async function submitForm(form, endpoint, feedbackSelector) {
    const feedback = $(feedbackSelector);
    const submitButton = $('button[type="submit"]', form);
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const result = await postJson(endpoint, payload);
      setFeedback(feedbackSelector, result.message, false);
      form.reset();
      showToast('Submission saved for moderator review.');
    } catch (error) {
      setFeedback(feedbackSelector, error.message, true);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = endpoint === '/api/services' ? 'Submit for review ↗' : 'Submit for moderation ↗';
    }
  }

  function setupEvents() {
    const assistantLanguage = $('#assistantLanguage');
    if (assistantLanguage && !assistantLanguage.dataset.profileLanguage) {
      const browserLanguage = (navigator.language || 'en').split('-')[0].toLowerCase();
      if ([...assistantLanguage.options].some((option) => option.value === browserLanguage)) {
        assistantLanguage.value = browserLanguage;
      }
    }
    $('#serviceFilters').addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.serviceCategory = button.dataset.category;
      $$('#serviceFilters .filter-chip').forEach((chip) => chip.classList.toggle('selected', chip === button));
      renderServices();
      renderMapMarkers();
    });
    $('#filterOpen247')?.addEventListener('click', (event) => {
      state.filterOpen247 = !state.filterOpen247;
      event.currentTarget.setAttribute('aria-pressed', String(state.filterOpen247));
      event.currentTarget.classList.toggle('selected', state.filterOpen247);
      renderServices();
      renderMapMarkers();
    });
    $('#filterWheelchair')?.addEventListener('click', (event) => {
      state.filterWheelchair = !state.filterWheelchair;
      event.currentTarget.setAttribute('aria-pressed', String(state.filterWheelchair));
      event.currentTarget.classList.toggle('selected', state.filterWheelchair);
      renderServices();
      renderMapMarkers();
    });
    $('#heroQuickCities')?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-quick-city]');
      if (!btn) return;
      const lat = Number(btn.dataset.lat), lng = Number(btn.dataset.lng), name = btn.dataset.quickCity;
      if (!validPoint(lat, lng)) return;
      if ($('#serviceCity')) $('#serviceCity').value = name;
      applyUserLocation(lat, lng, `City area selected: ${name}`);
      $('#help')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Showing mapped services near ${name}.`);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const tag = String(document.activeElement?.tagName || '').toLowerCase();
        if (!['input', 'textarea', 'select'].includes(tag)) {
          event.preventDefault();
          $('#globalSearch')?.focus();
        }
      }
    });
    let serviceSearchTimer = 0;
    $('#serviceSearch').addEventListener('input', (event) => {
      state.serviceQuery = event.target.value;
      window.clearTimeout(serviceSearchTimer);
      serviceSearchTimer = window.setTimeout(() => { renderServices(); renderMapMarkers(); }, 150);
    });
    $('#useMyLocation').addEventListener('click', requestBrowserLocation);
    $('#searchServiceCity').addEventListener('click', searchServicesByCity);
    $('#serviceCity').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); searchServicesByCity(); } });
    $('#useSelectedServiceCity').addEventListener('click', applySelectedServiceCity);
    $('#applyManualLocation').addEventListener('click', applyManualLocation);
    $('#nearbyRadius').addEventListener('change', (event) => {
      const radius = Number(event.target.value);
      if (Number.isFinite(radius) && radius > 0 && radius <= 1000) {
        state.nearbyRadiusKm = radius;
        if (state.userLocation) loadNearbyOpenStreetMapServices(); else renderServices();
        showToast(`Searching OpenStreetMap within ${radius} km.`);
      }
    });
    $('#clearMyLocation').addEventListener('click', clearUserLocation);
    $('#alertList')?.addEventListener('click', (event) => {
      const helpButton = event.target.closest('[data-find-help-event]');
      if (helpButton) {
        const item = state.alerts.find((candidate) => String(candidate.id || candidate.title) === String(helpButton.dataset.findHelpEvent));
        if (item && validPoint(item.lat, item.lng ?? item.lon)) {
          jumpToFindHelpAt(Number(item.lat), Number(item.lng ?? item.lon), item.region || item.title);
        } else showToast('This GDACS record does not include usable map coordinates.');
        return;
      }
      const button = event.target.closest('[data-focus-event]');
      if (!button) return;
      const item = state.alerts.find((candidate) => String(candidate.id || candidate.title) === String(button.dataset.focusEvent));
      if (item && state.map?.focusEvent?.(item)) {
        $('#world')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast(`Showing ${item.title} on the global map.`);
      } else showToast('This GDACS record does not include usable map coordinates.');
    });
    $('#fitWorldEvents')?.addEventListener('click', () => {
      if (state.map?.fitAll?.()) showToast('Fitted all visible source events on the map.');
      else showToast('No source coordinates are available to fit on the map.');
    });
    $('#officialDirectoryGrid')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-save-official-id]');
      if (!button) return;
      toggleSaved(String(button.dataset.saveOfficialId));
      renderOfficialDirectory();
    });
    $('#serviceGrid').addEventListener('click', (event) => {
      const mapButton = event.target.closest('[data-show-map-service]');
      if (mapButton) {
        const service = getFilteredServices().find((item) => String(item.id) === String(mapButton.dataset.showMapService));
        if (service && state.nearbyMap?.focusPoint?.(service)) {
          $('#nearbyMap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          showToast(`Showing ${service.name} on the nearby map.`);
        } else {
          showToast('This listing does not contain map coordinates.');
        }
        return;
      }
      const checkinButton = event.target.closest('[data-checkin-open]');
      if (checkinButton) {
        promptServiceCheckin(checkinButton.dataset.checkinOpen, checkinButton.dataset.checkinName);
        return;
      }
      const button = event.target.closest('[data-save-id]');
      if (button) toggleSaved(button.dataset.saveId);
    });
    $$('.map-control[data-map-filter]').forEach((button) => button.addEventListener('click', () => {
      state.mapFilter = button.dataset.mapFilter;
      $$('.map-control[data-map-filter]').forEach((control) => control.classList.toggle('active', control === button));
      renderMapMarkers(); renderAlerts();
    }));
    $$('[data-region-jump]').forEach((button) => button.addEventListener('click', () => {
      const presets = {
        global: [[10, 22], 1.8],
        india: [[78.96, 21.5], 4.2],
        asia_pacific: [[118, 12], 2.7],
        europe: [[14, 50], 3.5],
        americas: [[-78, 15], 2.3],
        africa: [[20, 4], 2.9]
      };
      const target = presets[button.dataset.regionJump];
      if (target && state.map?.flyToRegion?.(target[0], target[1])) {
        $$('[data-region-jump]').forEach((el) => el.classList.toggle('active', el === button));
      }
    }));
    $('#toggleNasaOnMap')?.addEventListener('click', (event) => {
      state.showNasaOnMap = !state.showNasaOnMap;
      event.currentTarget.setAttribute('aria-pressed', String(state.showNasaOnMap));
      event.currentTarget.textContent = state.showNasaOnMap ? 'Hide NASA EONET layer' : 'Show NASA EONET layer';
      renderMapMarkers();
      if (state.showNasaOnMap && !state.nasaEonetItems.length) loadNasaEonetEvents(false);
    });
    $('#toggleSightlines')?.addEventListener('click', () => {
      state.showSightlines = !state.showSightlines;
      const btn = $('#toggleSightlines');
      if (btn) {
        btn.setAttribute('aria-pressed', String(state.showSightlines));
        btn.textContent = state.showSightlines ? 'Hide map sightlines' : 'Show map sightlines';
      }
      state.nearbyMap?.setSightlines?.(computeLifelineSightlines());
    });
    $('#copyAreaSummary')?.addEventListener('click', copyAreaSummary);
    $('#lifelineCards')?.addEventListener('click', (event) => {
      const card = event.target.closest('[data-lifeline-id]');
      if (!card) return;
      const all = [...state.services, ...state.osmServices];
      const match = all.find((item) => String(item.id) === String(card.dataset.lifelineId));
      if (match && state.nearbyMap?.focusPoint?.(match)) {
        $('#nearbyMap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    $('#fieldModeToggle')?.addEventListener('click', () => setFieldMode(!state.fieldMode));
    window.addEventListener('lifegrid-find-help-at', (event) => {
      const detail = event.detail || {};
      if (validPoint(detail.lat, detail.lng)) jumpToFindHelpAt(Number(detail.lat), Number(detail.lng), detail.label || 'Selected event area');
    });
    window.addEventListener('lifegrid-map-pick-location', (event) => {
      const detail = event.detail || {};
      if (!validPoint(detail.lat, detail.lng)) return;
      applyUserLocation(Number(detail.lat), Number(detail.lng), `Map pin selected (${Number(detail.lat).toFixed(3)}, ${Number(detail.lng).toFixed(3)})`);
      showToast('Search centre moved to your map pin.');
    });
    $('#saveWatchZoneBtn')?.addEventListener('click', saveCurrentWatchZone);
    $('#watchZonesList')?.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('[data-remove-watch-zone]');
      if (removeBtn) {
        const idx = Number(removeBtn.dataset.removeWatchZone);
        state.watchZones.splice(idx, 1);
        persistWatchZones();
        renderWatchZones();
        return;
      }
      const jumpBtn = event.target.closest('[data-jump-watch-zone]');
      if (jumpBtn) {
        const zone = state.watchZones[Number(jumpBtn.dataset.jumpWatchZone)];
        if (zone) applyUserLocation(zone.lat, zone.lng, `City area selected: ${zone.label}`);
      }
    });
    $('#refreshFactChecks')?.addEventListener('click', loadFactChecks);
    $('#factCheckForm')?.addEventListener('submit', submitFactCheckForm);
    $('#safeCheckinLookupForm')?.addEventListener('submit', lookupSafeCheckin);
    $('#safeCheckinCreateForm')?.addEventListener('submit', createSafeCheckin);
    $('#mySafeCheckins')?.addEventListener('click', (event) => {
      const copyBtn = event.target.closest('[data-copy-safe-code]');
      if (copyBtn) {
        navigator.clipboard?.writeText(copyBtn.dataset.copySafeCode).then(() => showToast('Check-in code copied.')).catch(() => {});
        return;
      }
      const delBtn = event.target.closest('[data-delete-safe-code]');
      if (delBtn) deleteSafeCheckin(delBtn.dataset.deleteSafeCode);
    });
    initUiLanguage();
    renderWatchZones();
    initSosQuickCard();
    initFieldMode();
    $('#alertLocationFilter')?.addEventListener('input', (event) => {
      state.alertLocationQuery = event.target.value || '';
      renderAlerts(); renderMapMarkers();
    });
    $('#alertSeverityFilter')?.addEventListener('change', (event) => {
      state.alertSeverityFilter = event.target.value || 'all';
      renderAlerts(); renderMapMarkers();
    });
    $('#regionalBriefForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      buildRegionalSituationBrief($('#regionalBriefQuery')?.value || '');
    });
    $('#refreshSourceStatus')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Refreshing…';
      try {
        await loadSourceStatuses();
        renderSourceStatuses();
        showToast('Showing the latest recorded source status. Use each feature to run a new source check.');
      } finally {
        button.disabled = false;
        button.textContent = 'Refresh status ↻';
      }
    });
    $('#refreshFeed').addEventListener('click', async () => {
      const button = $('#refreshFeed');
      button.disabled = true; button.textContent = 'Refreshing…';
      try {
        const data = await fetchJson('/api/alerts?refresh=1');
        state.alerts = data.items || []; state.alertMode = data.mode || 'unavailable';
        state.globalQuery = ''; $('#globalSearch').value = '';
        updateFeedStatus(data); renderAlerts(); renderMapMarkers();
        showToast(data.mode === 'live' ? 'GDACS live feed refreshed.' : (data.mode === 'stale' ? 'GDACS is unavailable; showing a clearly labelled recent snapshot.' : 'GDACS is unavailable. No sample alerts are shown.'));
      } catch (error) { showToast(error.message); }
      finally { button.disabled = false; button.textContent = '↻ Refresh'; }
    });
    $('#globalSearchForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const query = $('#globalSearch').value.trim();
      state.serviceQuery = query; state.globalQuery = query; state.serviceCategory = 'all'; state.mapFilter = 'all';
      $('#serviceSearch').value = query;
      $$('#serviceFilters .filter-chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.category === 'all'));
      $$('.map-control[data-map-filter]').forEach((control) => control.classList.toggle('active', control.dataset.mapFilter === 'all'));
      renderServices(); renderAlerts(); renderMapMarkers();
      const serviceMatches = getFilteredServices().length; const alertMatches = getFilteredAlerts().length;
      (serviceMatches ? $('#help') : $('#world')).scrollIntoView({ behavior: 'smooth' });
      if (query) showToast(`${serviceMatches} service and ${alertMatches} event matches for “${query}”.`);
    });
    $('#weatherForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const city = $('#weatherCity').value.trim();
      if (city) lookupWeather(city);
    });
    $('#imdWarningForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const district = $('#imdDistrict')?.value.trim();
      const station = $('#imdStation')?.value.trim() || '';
      if (district) lookupImdWarnings(district, station);
    });
    $('#loadSachetAlerts')?.addEventListener('click', lookupSachetAlerts);
    $('#reliefWebForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      lookupReliefWeb($('#reliefWebCountry')?.value.trim() || '');
    });
    $('#refreshDisasterHistory')?.addEventListener('click', loadDisasterHistory);
    $('#disasterHistoryDays')?.addEventListener('change', loadDisasterHistory);
    $('#serviceSubmitForm').addEventListener('submit', (event) => {
      event.preventDefault(); submitForm(event.currentTarget, '/api/services', '#serviceFormFeedback');
    });
    $('#communitySubmitForm').addEventListener('submit', (event) => {
      event.preventDefault(); submitForm(event.currentTarget, '/api/community', '#communityFormFeedback');
    });
    $('#incidentReportForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const payload = Object.fromEntries(new FormData(form).entries());
      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = true;
      try {
        const result = await fetchJson('/api/response/reports', {
          method: 'POST', headers: csrfHeaders(), body: JSON.stringify(payload),
        });
        setFeedback('#incidentReportFeedback', `${result.message} Reference: ${result.reference_code}`, false);
        form.reset();
        await loadIncidentReports();
      } catch (error) {
        setFeedback('#incidentReportFeedback', error.message, true);
      } finally {
        if (button) button.disabled = false;
      }
    });
    $('#refreshIncidentReports')?.addEventListener('click', loadIncidentReports);
    $('#volunteerProfileForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      communityAction('/api/volunteer/profile', '#volunteerProfileFeedback', {
        interests: form.elements.interests.value,
        availability: form.elements.availability.value,
        remote_ok: form.elements.remote_ok.checked,
      });
    });
    $('#communityGroupForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      communityAction('/api/community/groups', '#communityGroupFeedback', Object.fromEntries(new FormData(form).entries())).then((ok) => { if (ok) form.reset(); });
    });
    $('#resourceContributionForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      communityAction('/api/community/resources', '#resourceContributionFeedback', Object.fromEntries(new FormData(form).entries())).then((ok) => { if (ok) form.reset(); });
    });
    $('#refreshCommunityActivity')?.addEventListener('click', loadCommunityHub);
    $('#refreshCommunityMessages')?.addEventListener('click', loadCommunityMessages);
    $('#closeCommunityMessage')?.addEventListener('click', () => { $('#communityMessageView').hidden = true; });
    $('#communityMessageThreads')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-open-message-thread]');
      if (button) openCommunityMessageThread(button.dataset.openMessageThread);
    });
    $('#communityMessageForm')?.addEventListener('submit', sendCommunityMessage);
    $('#communityHub')?.addEventListener('click', (event) => {
      const groupMessage = event.target.closest('[data-message-group]');
      const opportunityMessage = event.target.closest('[data-message-opportunity]');
      if (groupMessage) { startCommunityMessage('group', groupMessage.dataset.messageGroup); return; }
      if (opportunityMessage) { startCommunityMessage('opportunity', opportunityMessage.dataset.messageOpportunity); return; }
      const opportunity = event.target.closest('[data-join-opportunity]');
      const groupJoin = event.target.closest('[data-join-group]');
      const groupLeave = event.target.closest('[data-leave-group]');
      const opportunityLeave = event.target.closest('[data-withdraw-opportunity]');
      if (opportunity) communityAction(`/api/community/opportunities/${encodeURIComponent(opportunity.dataset.joinOpportunity)}/join`);
      else if (groupJoin) communityAction(`/api/community/groups/${encodeURIComponent(groupJoin.dataset.joinGroup)}/join`);
      else if (groupLeave) communityAction(`/api/community/groups/${encodeURIComponent(groupLeave.dataset.leaveGroup)}/leave`);
      else if (opportunityLeave) communityAction(`/api/community/opportunities/${encodeURIComponent(opportunityLeave.dataset.withdrawOpportunity)}/withdraw`);
    });
    $('#communityGrid')?.addEventListener('click', (event) => {
      const joinButton = event.target.closest('[data-join-opportunity]');
      const withdrawButton = event.target.closest('[data-withdraw-opportunity]');
      const messageButton = event.target.closest('[data-message-opportunity]');
      if (joinButton) communityAction(`/api/community/opportunities/${encodeURIComponent(joinButton.dataset.joinOpportunity)}/join`);
      else if (withdrawButton) communityAction(`/api/community/opportunities/${encodeURIComponent(withdrawButton.dataset.withdrawOpportunity)}/withdraw`);
      else if (messageButton) startCommunityMessage('opportunity', messageButton.dataset.messageOpportunity);
    });
    $('#chatForm').addEventListener('submit', (event) => { event.preventDefault(); submitChat($('#chatInput').value); });
    $$('.suggested-prompts button').forEach((button) => button.addEventListener('click', () => submitChat(button.dataset.prompt)));
    $('#clearChat').addEventListener('click', () => {
      state.assistantHistory = [];
      $('#chatMessages').innerHTML = '<div class="chat-date">NEW CONVERSATION</div><div class="message assistant-message"><span class="message-avatar">✳</span><div class="message-bubble"><p>Conversation cleared. Ask about the directory, source labels, alerts or weather lookup.</p><small>Local AI when available · otherwise built-in guide</small></div></div>';
      showToast('Conversation cleared.');
    });

    $('#savedButton').addEventListener('click', () => {
      renderSavedModal(); $('#savedModal').classList.add('open'); $('#savedModal').setAttribute('aria-hidden', 'false');
    });
    const closeModal = () => { $('#savedModal').classList.remove('open'); $('#savedModal').setAttribute('aria-hidden', 'true'); };
    $('#closeSaved').addEventListener('click', closeModal);
    $('#savedModal').addEventListener('click', (event) => { if (event.target === $('#savedModal')) closeModal(); });
    $('#savedItems').addEventListener('click', (event) => {
      const button = event.target.closest('[data-remove-saved]'); if (button) toggleSaved(button.dataset.removeSaved);
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeModal(); });

    if ($('#notificationsButton')) {
      const openNotifications = () => {
        $('#notificationsModal').classList.add('open');
        $('#notificationsModal').setAttribute('aria-hidden', 'false');
        loadNotificationCenter();
      };
      const closeNotifications = () => {
        $('#notificationsModal').classList.remove('open');
        $('#notificationsModal').setAttribute('aria-hidden', 'true');
      };
      $('#notificationsButton').addEventListener('click', openNotifications);
      $('#closeNotifications').addEventListener('click', closeNotifications);
      $('#notificationsModal').addEventListener('click', (event) => { if (event.target === $('#notificationsModal')) closeNotifications(); });
      $('#checkNotificationsNow').addEventListener('click', () => checkNotificationFeed(false));
      $('#saveNotificationPreferences').addEventListener('click', saveNotificationPreferences);
      $('#enableBrowserNotifications').addEventListener('click', enableBrowserNotifications);
      $('#markAllNotificationsRead').addEventListener('click', markAllNotificationsRead);
      $('#notificationHistory').addEventListener('click', (event) => {
        const button = event.target.closest('[data-notification-read]');
        if (button) markNotificationRead(button.dataset.notificationRead);
      });
      document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeNotifications(); });
    }

    const menuToggle = $('#menuToggle');
    menuToggle.addEventListener('click', () => {
      const open = $('#mainNav').classList.toggle('open'); menuToggle.setAttribute('aria-expanded', String(open));
    });
    $$('#mainNav a').forEach((link) => link.addEventListener('click', () => {
      $('#mainNav').classList.remove('open'); menuToggle.setAttribute('aria-expanded', 'false');
    }));
    const sections = ['home', 'world', 'help', 'assistant', 'community'].map((id) => document.getElementById(id)).filter(Boolean);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
        if (entry.isIntersecting) $$('.nav-link').forEach((link) => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
      }), { rootMargin: '-25% 0px -65% 0px' });
      sections.forEach((section) => observer.observe(section));
    }
  }

  /* ---------- Unique LIFEGRID features: Lifelines, Hazard Cross-Check, Multilingual SOS, Field Mode ---------- */
  function computeLifelineSightlines() {
    if (!state.userLocation || !state.showSightlines || !window.LifegridGeo) return [];
    const radius = Math.max(0.5, Number(state.nearbyRadiusKm) || 25);
    const pool = [...state.services, ...state.osmServices].filter((item) => validPoint(item.lat, item.lng ?? item.lon))
      .filter((item) => window.LifegridGeo.distanceKm(state.userLocation, item) <= radius);
    const nearest = window.LifegridGeo.nearestByCategory(state.userLocation, pool, ['health', 'water', 'food', 'shelter', 'support']);
    return Object.entries(nearest).map(([category, info]) => ({ category, to: info.item }));
  }

  function renderLifelineRadar() {
    const panel = $('#lifelineRadar');
    const cardsHost = $('#lifelineCards');
    if (!panel || !cardsHost) return;
    if (!state.userLocation || !window.LifegridGeo) {
      panel.hidden = true;
      return;
    }
    const radius = Math.max(0.5, Number(state.nearbyRadiusKm) || 25);
    const pool = [...state.services, ...state.osmServices].filter((item) => validPoint(item.lat, item.lng ?? item.lon))
      .filter((item) => window.LifegridGeo.distanceKm(state.userLocation, item) <= radius);
    const nearest = window.LifegridGeo.nearestByCategory(state.userLocation, pool, ['health', 'water', 'food', 'shelter', 'support']);
    const entries = Object.entries(nearest);
    if (!entries.length) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    cardsHost.innerHTML = entries.map(([category, info]) => {
      const meta = categoryMeta[category] || { label: category, icon: '◇' };
      return `<button type="button" class="lifeline-card lifeline-${escapeHtml(category)}" data-lifeline-id="${escapeHtml(info.item.id)}">
        <span class="lifeline-pill">${meta.icon} ${escapeHtml(meta.label)}</span>
        <strong>${escapeHtml(info.item.name)}</strong>
        <small>${escapeHtml(info.offsetText)} · straight-line</small>
      </button>`;
    }).join('');
  }

  function renderLocalHazardRadar() {
    const host = $('#localHazardRadar');
    if (!host) return;
    if (!state.userLocation || !window.LifegridGeo) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    const origin = state.userLocation;
    const withinRange = [];
    state.alerts.filter((item) => validPoint(item.lat, item.lng ?? item.lon)).forEach((item) => {
      const km = window.LifegridGeo.distanceKm(origin, item);
      if (km <= 500) withinRange.push({ source: 'GDACS', item, km, offset: window.LifegridGeo.describeOffset(origin, item) });
    });
    state.nasaEonetItems.filter((item) => validPoint(item.lat, item.lng ?? item.lon)).forEach((item) => {
      const km = window.LifegridGeo.distanceKm(origin, item);
      if (km <= 500) withinRange.push({ source: 'NASA EONET', item, km, offset: window.LifegridGeo.describeOffset(origin, item) });
    });
    withinRange.sort((a, b) => a.km - b.km);
    host.hidden = false;
    if (!withinRange.length) {
      host.className = 'local-hazard-radar is-clear';
      host.innerHTML = '<strong>Hazard cross-check (500 km):</strong> No currently loaded GDACS or NASA EONET records fall within 500 km of this search centre. This reflects only loaded feeds, not a guarantee of zero risk.';
      return;
    }
    host.className = 'local-hazard-radar has-events';
    const top = withinRange.slice(0, 3).map((entry) => {
      const sev = entry.source === 'GDACS' && entry.item.severity ? ` · ${escapeHtml(entry.item.severity)}` : ' · unrated';
      const url = safeUrl(entry.item.source_url);
      return `<li><span><b>${escapeHtml(entry.source)}</b>${sev}: ${escapeHtml(entry.item.title)} (${escapeHtml(entry.offset)})</span>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ''}</li>`;
    }).join('');
    host.innerHTML = `<strong>Active source events within 500 km (${withinRange.length}):</strong><ul>${top}</ul>`;
  }

  function jumpToFindHelpAt(lat, lng, label) {
    if (!validPoint(lat, lng)) return;
    const cleanLabel = String(label || 'Selected event area').slice(0, 80);
    state.serviceCategory = 'all';
    state.serviceQuery = '';
    if ($('#serviceSearch')) $('#serviceSearch').value = '';
    $$('#serviceFilters .filter-chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.category === 'all'));
    $('#manualLat').value = Number(lat).toFixed(4);
    $('#manualLng').value = Number(lng).toFixed(4);
    applyUserLocation(Number(lat), Number(lng), `Event area selected: ${cleanLabel}`);
    $('#help')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Searching essential services near ${cleanLabel}.`);
  }

  async function copyAreaSummary() {
    if (!state.userLocation || !window.LifegridGeo) {
      showToast('Select a city or location first.');
      return;
    }
    const rounded = window.LifegridGeo.roundCoords(state.userLocation, 2);
    const radius = Math.max(0.5, Number(state.nearbyRadiusKm) || 25);
    const pool = [...state.services, ...state.osmServices].filter((item) => validPoint(item.lat, item.lng ?? item.lon))
      .filter((item) => window.LifegridGeo.distanceKm(state.userLocation, item) <= radius);
    const nearest = window.LifegridGeo.nearestByCategory(state.userLocation, pool, ['health', 'water', 'food', 'shelter', 'support']);
    const lines = [
      `LIFEGRID Area Brief (~1 km privacy-rounded centre: ${rounded.lat}, ${rounded.lng})`,
      `Area label: ${state.userLocationLabel || 'Selected area'} (within ${radius} km)`
    ];
    Object.entries(nearest).forEach(([cat, info]) => {
      lines.push(`- ${categoryMeta[cat]?.label || cat}: ${info.item.name} (${info.offsetText} straight-line)`);
    });
    const regionCode = $('#sosRegionSelect')?.value || 'IN';
    const emergencyEntry = window.LifegridHelpPack?.EMERGENCY_NUMBERS?.[regionCode];
    if (emergencyEntry) {
      lines.push(`Emergency numbers (${emergencyEntry.name}): ${emergencyEntry.numbers.map((n) => `${n.label} ${n.number}`).join(', ')}`);
    }
    lines.push('Note: OSM community data is not independently verified. Confirm availability directly.');
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Privacy-safe ~1 km area brief copied.');
    } catch (_error) {
      showToast('Clipboard unavailable in this browser.');
    }
  }

  const SOS_PHRASES = {
    en: [
      { key: 'medical', text: 'I need urgent medical help. Where is the nearest clinic or hospital?' },
      { key: 'water', text: 'Where can we find safe drinking water and food?' },
      { key: 'shelter', text: 'Where is the nearest safe public shelter?' },
      { key: 'hazard', text: 'There is an emergency nearby. Please help or contact authorities.' }
    ],
    hi: [
      { key: 'medical', text: 'मुझे तुरंत चिकित्सा सहायता चाहिए। पास का अस्पताल या क्लिनिक कहाँ है?' },
      { key: 'water', text: 'यहाँ पीने का साफ पानी और भोजन कहाँ मिल सकता है?' },
      { key: 'shelter', text: 'सबसे नजदीकी सुरक्षित आश्रय (शेल्टर) कहाँ है?' },
      { key: 'hazard', text: 'पास में आपात स्थिति है। कृपया मदद करें या अधिकारियों को सूचित करें।' }
    ],
    or: [
      { key: 'medical', text: 'ମୋତେ ଜରୁରୀ ଚିକିତ୍ସା ସହାୟତା ଦରକାର। ନିକଟତମ ଡାକ୍ତରଖାନା କେଉଁଠି ଅଛି?' },
      { key: 'water', text: 'ଆମେ ସଫା ପିଇବା ପାଣି ଏବଂ ଖାଦ୍ୟ କେଉଁଠି ପାଇପାରିବୁ?' },
      { key: 'shelter', text: 'ନିକଟତମ ସୁରକ୍ଷିତ ଆଶ୍ରୟସ୍ଥଳୀ କେଉଁଠି ଅଛି?' },
      { key: 'hazard', text: 'ନିକଟରେ ଜରୁରୀ ପରିସ୍ଥିତି ଅଛି। ଦୟାକରି ସାହାଯ୍ୟ କରନ୍ତୁ କିମ୍ବା ପ୍ରଶାସନକୁ ଜଣାନ୍ତୁ।' }
    ],
    bn: [
      { key: 'medical', text: 'আমার জরুরি চিকিৎসা সাহায্য দরকার। কাছের হাসপাতাল বা ক্লিনিক কোথায়?' },
      { key: 'water', text: 'আমরা নিরাপদ পানীয় জল এবং খাবার কোথায় পেতে পারি?' },
      { key: 'shelter', text: 'সবচেয়ে কাছের নিরাপদ আশ্রয়কেন্দ্র কোথায়?' },
      { key: 'hazard', text: 'কাছেই একটি জরুরি পরিস্থিতি তৈরি হয়েছে। অনুগ্রহ করে সাহায্য করুন।' }
    ],
    ta: [
      { key: 'medical', text: 'எனக்கு அவசர மருத்துவ உதவி தேவை. அருகிலுள்ள மருத்துவமனை எங்கே?' },
      { key: 'water', text: 'சுத்தமான குடிநீர் மற்றும் உணவு எங்கே கிடைக்கும்?' },
      { key: 'shelter', text: 'அருகிலுள்ள பாதுகாப்பான தங்குமிடம் எங்கே உள்ளது?' },
      { key: 'hazard', text: 'அருகில் அவசர நிலை உள்ளது. தயவுசெய்து உதவுங்கள்.' }
    ],
    te: [
      { key: 'medical', text: 'నాకు అత్యవసర వైద్య సహాయం కావాలి. సమీప ఆసుపత్రి ఎక్కడ ఉంది?' },
      { key: 'water', text: 'మంచి తాగునీరు మరియు ఆహారం ఎక్కడ దొరుకుతాయి?' },
      { key: 'shelter', text: 'సమీపంలోని సురక్షిత ఆశ్రయం ఎక్కడ ఉంది?' },
      { key: 'hazard', text: 'సమీపంలో అత్యవసర పరిస్థితి ఉంది. దయచేసి సహాయం చేయండి.' }
    ],
    es: [
      { key: 'medical', text: 'Necesito ayuda médica urgente. ¿Dónde está el hospital más cercano?' },
      { key: 'water', text: '¿Dónde podemos encontrar agua potable y alimentos?' },
      { key: 'shelter', text: '¿Dónde está el refugio seguro más cercano?' },
      { key: 'hazard', text: 'Hay una emergencia cerca. Por favor ayude o llame a las autoridades.' }
    ],
    fr: [
      { key: 'medical', text: 'J’ai besoin d’une aide médicale urgente. Où est l’hôpital le plus proche ?' },
      { key: 'water', text: 'Où pouvons-nous trouver de l’eau potable et de la nourriture ?' },
      { key: 'shelter', text: 'Où se trouve l’abri sûr le plus proche ?' },
      { key: 'hazard', text: 'Il y a une urgence à proximité. Merci d’aider ou d’alerter les secours.' }
    ],
    ar: [
      { key: 'medical', text: 'أحتاج إلى مساعدة طبية عاجلة. أين أقرب مستشفى أو عيادة؟' },
      { key: 'water', text: 'أين يمكننا العثور على مياه شرب نظيفة وطعام؟' },
      { key: 'shelter', text: 'أين أقرب مأوى آمن؟' },
      { key: 'hazard', text: 'توجد حالة طوارئ بالقرب من هنا. يرجى المساعدة أو الاتصال بالسلطات.' }
    ]
  };

  function initSosQuickCard() {
    const regionSelect = $('#sosRegionSelect');
    const langSelect = $('#sosPhraseLang');
    const numbersRow = $('#sosNumbersRow');
    const phrasesGrid = $('#sosPhrasesGrid');
    const pack = window.LifegridHelpPack;
    if (!regionSelect || !langSelect || !numbersRow || !phrasesGrid || !pack) return;
    regionSelect.innerHTML = Object.entries(pack.EMERGENCY_NUMBERS)
      .map(([code, entry]) => `<option value="${escapeHtml(code)}">${escapeHtml(entry.name)}</option>`).join('');
    const browserTag = String(navigator.language || '').split('-')[1]?.toUpperCase();
    regionSelect.value = pack.EMERGENCY_NUMBERS[browserTag] ? browserTag : 'IN';
    const browserLang = String(navigator.language || 'en').split('-')[0].toLowerCase();
    if (SOS_PHRASES[browserLang]) langSelect.value = browserLang;

    const renderNumbers = () => {
      const entry = pack.EMERGENCY_NUMBERS[regionSelect.value] || pack.EMERGENCY_NUMBERS.OTHER;
      numbersRow.innerHTML = entry.numbers.map((item) => `<span class="sos-number-pill"><b>${escapeHtml(item.number)}</b><small>${escapeHtml(item.label)}</small></span>`).join('')
        + `<small class="sos-number-note">${escapeHtml(entry.note)}</small>`;
    };
    const renderPhrases = () => {
      const lang = langSelect.value;
      const list = SOS_PHRASES[lang] || SOS_PHRASES.en;
      const english = SOS_PHRASES.en;
      phrasesGrid.innerHTML = list.map((phrase, idx) => `<div class="sos-phrase-item">
        <p lang="${escapeHtml(lang)}">${escapeHtml(phrase.text)}</p>
        ${lang !== 'en' ? `<small>${escapeHtml(english[idx]?.text || '')}</small>` : ''}
        <div class="sos-phrase-actions"><button type="button" data-copy-phrase="${escapeHtml(phrase.text)}">Copy</button>${'speechSynthesis' in window ? `<button type="button" data-speak-phrase="${escapeHtml(phrase.text)}" data-speak-lang="${escapeHtml(lang)}">Speak</button>` : ''}</div>
      </div>`).join('');
    };
    regionSelect.addEventListener('change', renderNumbers);
    langSelect.addEventListener('change', renderPhrases);
    phrasesGrid.addEventListener('click', async (event) => {
      const copyBtn = event.target.closest('[data-copy-phrase]');
      if (copyBtn) {
        try { await navigator.clipboard.writeText(copyBtn.dataset.copyPhrase); showToast('Phrase copied.'); }
        catch (_error) { showToast('Clipboard unavailable.'); }
        return;
      }
      const speakBtn = event.target.closest('[data-speak-phrase]');
      if (speakBtn && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(speakBtn.dataset.speakPhrase);
          utter.lang = speakBtn.dataset.speakLang || 'en';
          window.speechSynthesis.speak(utter);
        } catch (_error) { showToast('Speech playback unavailable.'); }
      }
    });
    renderNumbers();
    renderPhrases();
  }

  function setFieldMode(enabled) {
    state.fieldMode = Boolean(enabled);
    document.body.classList.toggle('field-mode', state.fieldMode);
    const btn = $('#fieldModeToggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(state.fieldMode));
      btn.textContent = state.fieldMode ? 'Field mode: ON' : 'Field mode';
    }
    state.map?.setLowBandwidth?.(state.fieldMode);
    state.nearbyMap?.setLowBandwidth?.(state.fieldMode);
    try { localStorage.setItem('lifegrid-field-mode', state.fieldMode ? '1' : '0'); } catch (_error) { /* optional */ }
    if (state.fieldMode) showToast('Low-bandwidth Field Mode enabled: high contrast, reduced motion & light map.');
  }

  function initFieldMode() {
    try {
      if (localStorage.getItem('lifegrid-field-mode') === '1') setFieldMode(true);
    } catch (_error) { /* optional */ }
  }

  function formatRelativeAge(isoString) {
    const t = new Date(isoString).getTime();
    if (!Number.isFinite(t)) return 'recently';
    const mins = Math.max(1, Math.round((Date.now() - t) / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 48) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
  }

  async function loadServiceCheckins(items) {
    const keys = (Array.isArray(items) ? items : []).map((item) => String(item.id || '')).filter(Boolean).slice(0, 30);
    if (!keys.length) return;
    try {
      const data = await fetchJson(`/api/services/checkins?keys=${encodeURIComponent(keys.join(','))}`);
      state.serviceCheckins = { ...state.serviceCheckins, ...(data.items || {}) };
      renderServices();
    } catch (_error) { /* optional enrichment */ }
  }

  function promptServiceCheckin(serviceKey, serviceName) {
    if (document.body.dataset.authenticated !== 'true') {
      showToast('Sign in to report a facility status observation.');
      return;
    }
    const existing = document.querySelector(`.service-checkin-drawer[data-key="${CSS.escape(String(serviceKey))}"]`);
    if (existing) { existing.remove(); return; }
    const trigger = document.querySelector(`[data-checkin-open="${CSS.escape(String(serviceKey))}"]`);
    const card = trigger?.closest('.service-card');
    if (!card) return;
    const drawer = document.createElement('form');
    drawer.className = 'service-checkin-drawer';
    drawer.dataset.key = String(serviceKey);
    drawer.innerHTML = `<label>Report current status (unverified)
      <select name="status" required><option value="open">Open / operating</option><option value="busy">Open · crowded / queue</option><option value="water_ok">Water / supplies available</option><option value="closed">Closed / unavailable</option></select></label>
      <input name="note" type="text" maxlength="160" placeholder="Optional short note (no phone numbers or links)">
      <div class="service-checkin-actions"><button type="submit" class="button button-dark button-small">Submit</button><button type="button" class="text-button" data-cancel-checkin>Cancel</button></div>`;
    drawer.querySelector('[data-cancel-checkin]').addEventListener('click', () => drawer.remove());
    drawer.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const result = await fetchJson('/api/services/checkins', {
          method: 'POST', headers: csrfHeaders(),
          body: JSON.stringify({
            service_key: serviceKey,
            service_name: serviceName || 'Mapped service',
            status: drawer.elements.status.value,
            note: drawer.elements.note.value.trim()
          })
        });
        if (result.checkin) state.serviceCheckins[String(serviceKey)] = result.checkin;
        showToast(result.message || 'Status observation saved.');
        renderServices();
      } catch (error) {
        showToast(error.message);
      }
    });
    card.appendChild(drawer);
  }

  function initUiLanguage() {
    const select = $('#uiLanguageSelect');
    const i18n = window.LifegridI18n;
    if (!select || !i18n) return;
    let saved = 'en';
    try {
      const stored = localStorage.getItem(i18n.STORAGE_KEY);
      if (stored && i18n.supportedLanguages().includes(stored)) saved = stored;
    } catch (_error) { /* optional */ }
    select.value = saved;
    state.uiLanguage = i18n.applyTranslations(document, saved);
    select.addEventListener('change', () => {
      const chosen = i18n.applyTranslations(document, select.value);
      state.uiLanguage = chosen;
      try { localStorage.setItem(i18n.STORAGE_KEY, chosen); } catch (_error) { /* optional */ }
      if ($('#assistantLanguage')) $('#assistantLanguage').value = chosen;
      const sosLang = $('#sosPhraseLang');
      if (sosLang && [...sosLang.options].some((o) => o.value === chosen)) {
        sosLang.value = chosen;
        sosLang.dispatchEvent(new Event('change'));
      }
    });
  }

  function renderWatchZones() {
    const host = $('#watchZonesList');
    if (!host) return;
    if (!state.watchZones.length) {
      host.innerHTML = '<small class="watch-zones-empty">Choose a city or location, then save up to 3 watch zones in this browser to switch quickly.</small>';
      return;
    }
    host.innerHTML = state.watchZones.map((zone, idx) => {
      let alertCount = 0;
      if (window.LifegridGeo) {
        alertCount = state.alerts.filter((a) => validPoint(a.lat, a.lng ?? a.lon) && window.LifegridGeo.distanceKm(zone, a) <= 500).length;
      }
      return `<div class="watch-zone-chip">
        <button type="button" class="watch-zone-jump" data-jump-watch-zone="${idx}"><strong>${escapeHtml(zone.label)}</strong><small>${escapeHtml(zone.lat.toFixed(2))}, ${escapeHtml(zone.lng.toFixed(2))}${alertCount ? ` · ${alertCount} alert(s) <500 km` : ''}</small></button>
        <button type="button" class="watch-zone-remove" data-remove-watch-zone="${idx}" aria-label="Remove ${escapeHtml(zone.label)}">×</button>
      </div>`;
    }).join('');
  }

  function saveCurrentWatchZone() {
    if (!state.userLocation || !window.LifegridGeo) {
      showToast('Select a city or location first.');
      return;
    }
    const rounded = window.LifegridGeo.roundCoords(state.userLocation, 2);
    const label = (state.userLocationLabel || `${rounded.lat}, ${rounded.lng}`).slice(0, 60);
    if (state.watchZones.some((z) => Math.abs(z.lat - rounded.lat) < 0.01 && Math.abs(z.lng - rounded.lng) < 0.01)) {
      showToast('This ~1 km watch zone is already saved.');
      return;
    }
    state.watchZones = [{ label, lat: rounded.lat, lng: rounded.lng }, ...state.watchZones].slice(0, 3);
    persistWatchZones();
    renderWatchZones();
    showToast(`Saved watch zone: ${label} (~1 km rounded).`);
  }

  async function loadFactChecks() {
    const host = $('#factCheckList');
    if (!host) return;
    try {
      const data = await fetchJson('/api/trust/fact-checks');
      state.factChecks = data.items || [];
      if (!state.factChecks.length) {
        host.innerHTML = '<div class="integration-empty">No moderator-published fact-checks yet. Sign in below to submit a viral claim for review against official sources.</div>';
        return;
      }
      host.innerHTML = state.factChecks.map((item) => {
        const url = safeUrl(item.source_url);
        return `<article class="fact-check-card verdict-${escapeHtml(item.verdict)}">
          <div class="fact-check-top"><span class="verdict-pill verdict-${escapeHtml(item.verdict)}">${escapeHtml(item.verdict_label || item.verdict)}</span><small>${escapeHtml(item.region || 'General')}</small></div>
          <h4>${escapeHtml(item.claim_text)}</h4>
          <p>${escapeHtml(item.summary)}</p>
          <div class="fact-check-foot"><span>Source: ${escapeHtml(item.source_label || 'Official source')}</span>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ''}</div>
        </article>`;
      }).join('');
    } catch (_error) {
      host.innerHTML = '<div class="integration-empty">Fact-checks could not be loaded right now.</div>';
    }
  }

  async function submitFactCheckForm(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const btn = $('button[type="submit"]', form);
    if (btn) btn.disabled = true;
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const result = await fetchJson('/api/trust/fact-checks', { method: 'POST', headers: csrfHeaders(), body: JSON.stringify(payload) });
      setFeedback('#factCheckFeedback', result.message, false);
      form.reset();
      showToast('Claim submitted for verification.');
    } catch (error) {
      setFeedback('#factCheckFeedback', error.message, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function lookupSafeCheckin(event) {
    event.preventDefault();
    const code = ($('#safeCheckinCodeInput')?.value || '').trim().toUpperCase();
    const host = $('#safeCheckinLookupResult');
    if (!code || !host) return;
    host.innerHTML = '<span class="weather-loading">Checking code…</span>';
    try {
      const data = await fetchJson(`/api/safety/checkin/${encodeURIComponent(code)}`);
      const c = data.checkin;
      host.innerHTML = `<article class="integration-item safe-checkin-result">
        <strong>${escapeHtml(c.display_label)} · ${escapeHtml(c.lookup_code)}</strong>
        <small>Approximate area: ${escapeHtml(c.approximate_area)} · Posted ${escapeHtml(formatRelativeAge(c.created_at))}</small>
        <p>${escapeHtml(c.status_note)}</p>
        <small>Expires: ${escapeHtml(new Date(c.expires_at).toLocaleString())}</small>
      </article>`;
    } catch (error) {
      host.innerHTML = renderIntegrationEmpty(error.message || 'Check-in code not found.');
    }
  }

  async function loadMySafeCheckins() {
    const host = $('#mySafeCheckins');
    if (!host) return;
    try {
      const data = await fetchJson('/api/safety/checkin/mine');
      const items = data.items || [];
      host.innerHTML = items.length ? items.map((item) => `<article class="community-mini-item">
        <strong>${escapeHtml(item.lookup_code)} · ${escapeHtml(item.display_label)}</strong>
        <span>${escapeHtml(item.approximate_area)} · expires ${escapeHtml(new Date(item.expires_at).toLocaleString())}</span>
        <p>${escapeHtml(item.status_note)}</p>
        <div class="safe-checkin-actions"><button type="button" class="community-text-button" data-copy-safe-code="${escapeHtml(item.lookup_code)}">Copy code</button><button type="button" class="community-text-button" data-delete-safe-code="${escapeHtml(item.lookup_code)}">Delete</button></div>
      </article>`).join('') : '<p class="community-empty">No active check-in codes.</p>';
    } catch (_error) { /* optional */ }
  }

  async function createSafeCheckin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const btn = $('button[type="submit"]', form);
    if (btn) btn.disabled = true;
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const result = await fetchJson('/api/safety/checkin', { method: 'POST', headers: csrfHeaders(), body: JSON.stringify(payload) });
      setFeedback('#safeCheckinCreateFeedback', result.message, false);
      form.reset();
      await loadMySafeCheckins();
      showToast(`Created code ${result.checkin.lookup_code}`);
    } catch (error) {
      setFeedback('#safeCheckinCreateFeedback', error.message, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function deleteSafeCheckin(code) {
    try {
      const result = await fetchJson(`/api/safety/checkin/${encodeURIComponent(code)}/delete`, { method: 'POST', headers: csrfHeaders(), body: '{}' });
      showToast(result.message || 'Check-in removed.');
      await loadMySafeCheckins();
    } catch (error) { showToast(error.message); }
  }

  /* ---------- Safety Pack: private household plan + offline file ---------- */
  function initSafetyPack() {
    const pack = window.LifegridHelpPack;
    const form = $('#packForm');
    if (!pack || !form) return;
    const STORAGE_KEY = 'lifegrid-safety-plan';
    const preview = $('#packPreview');
    const status = $('#packStatus');
    const EU_CODES = ['DE', 'FR', 'ES', 'IT', 'NL', 'IE', 'PT', 'BE', 'AT', 'SE', 'FI', 'DK', 'PL', 'GR', 'CZ', 'HU', 'RO'];

    function guessRegion() {
      const tag = String(navigator.language || '').split('-')[1]?.toUpperCase();
      if (pack.EMERGENCY_NUMBERS[tag] && tag !== 'OTHER') return tag;
      return EU_CODES.includes(tag) ? 'EU' : 'IN';
    }
    function loadPlan() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return pack.sanitisePlan(JSON.parse(raw));
      } catch (_error) { /* corrupted or blocked storage: start fresh */ }
      return pack.emptyPlan(guessRegion());
    }
    function savePlan(plan) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(plan)); return true; }
      catch (_error) { return false; }
    }

    $('#packRegion').innerHTML = Object.entries(pack.EMERGENCY_NUMBERS).map(([code, entry]) => `<option value="${escapeHtml(code)}">${escapeHtml(entry.name)}</option>`).join('');
    $('#packChecklist').innerHTML = pack.CHECKLIST.map((item) => `<label class="pack-check"><input type="checkbox" data-pack-item="${escapeHtml(item.id)}"><span><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.hint)}</small></span></label>`).join('');

    function writeForm(plan) {
      form.elements.region.value = plan.region;
      form.elements.household.value = plan.household;
      form.elements.meeting.value = plan.meeting;
      form.elements.meetingBackup.value = plan.meetingBackup;
      [0, 1].forEach((i) => { form.elements[`contact${i}name`].value = plan.contacts[i]?.name || ''; form.elements[`contact${i}phone`].value = plan.contacts[i]?.phone || ''; });
      form.elements.notes.value = plan.notes;
      $$('[data-pack-item]', form).forEach((box) => { box.checked = Boolean(plan.checklist[box.dataset.packItem]); });
    }
    function readForm() {
      const checklist = {};
      $$('[data-pack-item]', form).forEach((box) => { if (box.checked) checklist[box.dataset.packItem] = true; });
      return pack.sanitisePlan({
        region: form.elements.region.value, household: form.elements.household.value,
        meeting: form.elements.meeting.value, meetingBackup: form.elements.meetingBackup.value,
        contacts: [0, 1].map((i) => ({ name: form.elements[`contact${i}name`].value, phone: form.elements[`contact${i}phone`].value })),
        notes: form.elements.notes.value, checklist
      });
    }
    function buildModel() {
      const official = state.officialDirectoryItems.map((item) => ({ ...item, saved_kind: 'official', city: item.location || item.district || '' }));
      return pack.buildModel({
        plan: readForm(), origin: state.userLocation, areaLabel: state.userLocation ? state.userLocationLabel : '',
        radiusKm: state.nearbyRadiusKm, services: [...state.services, ...state.osmServices, ...official], savedIds: state.savedIds,
        alerts: state.alerts, generatedAt: new Date().toISOString(), locale: document.documentElement.lang || 'en'
      });
    }
    function updateMeter(model) {
      const { percent, label } = model.readiness;
      $('#packReadinessLabel').textContent = label;
      $('#packReadinessPercent').textContent = `${percent}%`;
      $('#packMeter').setAttribute('aria-valuenow', String(percent));
      $('#packMeterFill').style.width = `${percent}%`;
    }
    function say(message) { status.textContent = message; }
    function summarise(model) {
      const places = Object.values(model.services).reduce((sum, list) => sum + list.length, 0);
      const area = model.origin ? `near ${model.area}` : 'with no search area chosen yet';
      return `Pack preview: ${places} place${places === 1 ? '' : 's'} and ${model.alerts.length} alert${model.alerts.length === 1 ? '' : 's'} ${area}. Generated ${new Date(model.generatedAt).toLocaleTimeString()}.`;
    }
    function refresh() {
      const model = buildModel();
      updateMeter(model);
      preview.srcdoc = pack.renderHtml(model);
      say(summarise(model));
      return model;
    }

    let timer = 0;
    form.addEventListener('submit', (event) => event.preventDefault());
    form.addEventListener('input', () => {
      const plan = readForm();
      if (!savePlan(plan)) say('This browser blocked saving, so your plan will be lost when you close the tab. You can still download the pack.');
      updateMeter(pack.buildModel({ plan }));
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 450);
    });

    $('#packRefresh').addEventListener('click', () => { refresh(); showToast('Safety pack rebuilt with the latest loaded data.'); });
    $('#packDownload').addEventListener('click', () => {
      const model = buildModel();
      const blob = new Blob([pack.renderHtml(model)], { type: 'text/html;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `lifegrid-safety-pack-${model.generatedAt.slice(0, 10)}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      say('Downloaded. Open the file on your phone or computer; it works without internet. It contains your private notes, so share it carefully.');
    });
    $('#packPrint').addEventListener('click', () => {
      refresh();
      window.setTimeout(() => {
        try { preview.contentWindow.focus(); preview.contentWindow.print(); }
        catch (_error) { say('Printing from the page was blocked. Download the pack, open it, and print from there.'); }
      }, 250);
    });
    let clearArmed = 0;
    $('#packClear').addEventListener('click', (event) => {
      const button = event.currentTarget;
      if (!clearArmed) {
        button.textContent = 'Select again to erase your plan';
        clearArmed = window.setTimeout(() => { clearArmed = 0; button.textContent = 'Erase my saved plan from this browser'; }, 5000);
        return;
      }
      window.clearTimeout(clearArmed); clearArmed = 0;
      button.textContent = 'Erase my saved plan from this browser';
      try { localStorage.removeItem(STORAGE_KEY); } catch (_error) { /* nothing stored */ }
      writeForm(pack.emptyPlan(guessRegion()));
      refresh();
      say('Your saved plan was erased from this browser.');
    });

    writeForm(loadPlan());
    updateMeter(buildModel());
    // Build the preview when the section first scrolls into view, so page load stays fast.
    const section = $('#pack');
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) { refresh(); observer.disconnect(); }
      }, { rootMargin: '200px' });
      observer.observe(section);
    } else { refresh(); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateSavedCount(); setupEvents(); setupOfficialDirectoryEvents(); initSafetyPack(); loadInitialData();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }
  });
})();
