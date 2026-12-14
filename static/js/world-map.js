/* LIFEGRID interactive street map. MapLibre GL JS + OpenFreeMap, with local-vector fallback. */
(() => {
  'use strict';

  const CATEGORY_COLORS = {
    earthquake: '#cf625c', cyclone: '#c78a32', flood: '#267da8',
    wildfire: '#d26b42', volcano: '#8062b0', health: '#16856f',
    food: '#b47a21', shelter: '#7466b0', water: '#247da8',
    support: '#267f88', preparedness: '#168a7d', weather: '#567db5',
    natural: '#5d6d7e'
  };
  const escapeText = (value) => String(value ?? '');
  const geo = window.LifegridGeo || null;  // geometry helpers; the map still works without them
  const LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron';
  const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  const BASEMAP_KEY = 'lifegrid-basemap';
  const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  let lowBandwidthMode = false;
  const motionMs = (ms) => (prefersReducedMotion() || lowBandwidthMode ? 0 : ms);
  const EMPTY_FC = { type: 'FeatureCollection', features: [] };
  function reportStreetMapStatus(state, detail, provider = '') {
    window.dispatchEvent(new CustomEvent('lifegrid-source-status', {
      detail: { id: 'street_map', state, detail, provider: provider || 'OpenFreeMap / Maptoolkit', checked_at: new Date().toISOString() }
    }));
  }
  function isOpenStreetMapElementUrl(value) {
    try {
      const url = new URL(String(value || ''));
      const host = url.hostname.toLowerCase().replace(/\.$/, '');
      return ['openstreetmap.org', 'www.openstreetmap.org', 'osm.org', 'www.osm.org'].includes(host)
        && /^\/(node|way|relation)\/\d+(?:\/|$)/i.test(url.pathname);
    } catch (_error) { return false; }
  }
  const mapReady = new Promise((resolve) => {
    if (window.LifegridMapLibre) return resolve(window.LifegridMapLibre);
    const finish = () => resolve(window.LifegridMapLibre || null);
    // The loader dispatches this event after either success or failure. Waiting for
    // the real result avoids switching to the coarse SVG map during a slow download.
    window.addEventListener('lifegrid-maplibre-ready', finish, { once: true });
  });

  function hasValidPoint(item) {
    const rawLat = item?.lat;
    const rawLng = item?.lng ?? item?.lon;
    if (rawLat === null || rawLat === undefined || rawLat === '' || rawLng === null || rawLng === undefined || rawLng === '') return false;
    const lat = Number(rawLat), lng = Number(rawLng);
    return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  function markerIdentity(item, markerType) {
    if (!item) return `${markerType}:none`;
    const lat = Number(item.lat);
    const lng = Number(item.lng ?? item.lon);
    const coord = Number.isFinite(lat) && Number.isFinite(lng) ? `${lat.toFixed(5)},${lng.toFixed(5)}` : 'nocoord';
    const key = item.id || item.osm_reference || item.title || item.name || markerType;
    return `${markerType}:${key}:${coord}`;
  }

  function makePopupContent(item, markerType, origin = null) {
    const wrap = document.createElement('div');
    wrap.className = 'lifegrid-map-popup';
    const title = document.createElement('strong');
    title.textContent = escapeText(item.title || item.name || (markerType === 'user' ? 'Selected location' : 'Map location'));
    const place = document.createElement('span');
    place.textContent = escapeText(item.address || item.region || item.city || (item.category_source_label ? `${item.category_source_label} · ${item.time || ''}` : 'Location details not supplied'));
    const note = document.createElement('small');
    if (markerType === 'service') {
      note.textContent = item.is_osm
        ? 'OpenStreetMap community-mapped place. LIFEGRID has not independently verified its opening status or availability.'
        : item.verified
          ? 'LIFEGRID-reviewed listing. Contact the provider to confirm current availability.'
          : 'Not independently verified. Confirm details directly with the provider.';
    } else if (markerType === 'user') {
      note.textContent = 'Your selected search centre. Coordinates stay in this browser.';
    } else if (markerType === 'natural') {
      note.textContent = 'NASA EONET natural-event metadata. Not rated with GDACS alert levels and not an official warning.';
    } else {
      note.textContent = item.mode === 'live' && !item.is_demo
        ? 'GDACS source record. Follow official local-authority instructions.'
        : 'Source status is not confirmed. Open the original source before relying on this information.';
    }
    wrap.append(title, place);
    if (markerType === 'service' && origin && geo) {
      const offset = geo.describeOffset(origin, item);
      if (offset) {
        const where = document.createElement('small');
        where.textContent = `${offset} from your search centre (straight line, not travel distance)`;
        wrap.appendChild(where);
      }
    }
    if (markerType === 'service') {
      const details = document.createElement('small');
      const detailParts = [];
      if (item.provider && item.provider !== 'Provider not mapped') detailParts.push(`Provider: ${item.provider}`);
      if (item.availability) detailParts.push(item.availability);
      if (item.phone) detailParts.push(`Phone: ${item.phone}`);
      details.textContent = detailParts.join(' · ');
      if (detailParts.length) wrap.appendChild(details);
    }
    if (markerType === 'event' && item.severity) {
      const sev = document.createElement('small');
      sev.textContent = [item.category, item.severity, item.time].filter(Boolean).join(' · ');
      wrap.appendChild(sev);
    }
    wrap.appendChild(note);
    if (markerType === 'service' && (item.is_osm || isOpenStreetMapElementUrl(item.source_url || item.url))) {
      const latitude = Number(item.lat);
      const longitude = Number(item.lng ?? item.lon);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        const directions = document.createElement('a');
        directions.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${latitude},${longitude}`)}`;
        directions.target = '_blank';
        directions.rel = 'noopener noreferrer';
        directions.textContent = 'Get directions ↗';
        wrap.appendChild(directions);
      }
      const attribution = document.createElement('small');
      attribution.textContent = 'Map data © OpenStreetMap contributors';
      wrap.appendChild(attribution);
    } else {
      const sourceUrl = markerType === 'service' && isOpenStreetMapElementUrl(item.source_url || item.url) ? '' : (item.source_url || item.url);
      if (sourceUrl && /^https?:\/\//i.test(String(sourceUrl))) {
        const link = document.createElement('a');
        link.href = String(sourceUrl);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Open source ↗';
        wrap.appendChild(link);
      }
      if ((markerType === 'event' || markerType === 'natural') && hasValidPoint(item)) {
        const findHelpBtn = document.createElement('button');
        findHelpBtn.type = 'button';
        findHelpBtn.className = 'lifegrid-popup-action';
        findHelpBtn.textContent = 'Find nearby help around this area ⌖';
        findHelpBtn.addEventListener('click', () => {
          window.dispatchEvent(new CustomEvent('lifegrid-find-help-at', {
            detail: { lat: Number(item.lat), lng: Number(item.lng ?? item.lon), label: item.region || item.title || 'Selected event area' }
          }));
        });
        wrap.appendChild(findHelpBtn);
      }
    }
    return wrap;
  }

  function makeClusterPopupContent(items, onSelect) {
    const wrap = document.createElement('div');
    wrap.className = 'lifegrid-map-popup lifegrid-cluster-popup';
    const title = document.createElement('strong');
    title.textContent = `${items.length} situation records in this area`;
    const help = document.createElement('small');
    help.textContent = 'Select an event to centre the map on its source coordinates.';
    const list = document.createElement('div');
    list.className = 'lifegrid-cluster-list';
    items.slice(0, 12).forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lifegrid-cluster-item';
      const name = document.createElement('strong');
      name.textContent = escapeText(item.title || 'Untitled source event');
      const meta = document.createElement('small');
      meta.textContent = [item.category, item.severity, item.region].filter(Boolean).map(escapeText).join(' · ');
      button.append(name, meta);
      button.addEventListener('click', () => onSelect(item));
      list.appendChild(button);
    });
    wrap.append(title, help, list);
    if (items.length > 12) {
      const more = document.createElement('small');
      more.textContent = `${items.length - 12} more records are in this cluster. Zoom in to separate them.`;
      wrap.appendChild(more);
    }
    return wrap;
  }

  function mountMapLibre(container, maplibregl, options) {
    container.innerHTML = '';
    const status = document.createElement('div');
    status.className = 'lifegrid-map-status';
    status.setAttribute('role', 'status');
    status.textContent = 'Loading detailed map…';
    container.appendChild(status);

    const isLocal = options.mode === 'local';
    const initialCenter = Array.isArray(options.center) ? options.center : [12, 22];
    const initialZoom = Number.isFinite(Number(options.zoom)) ? Number(options.zoom) : 2.2;
    const providers = [
      { name: 'OpenFreeMap', styleUrl: options.styleUrl || 'https://tiles.openfreemap.org/styles/liberty', key: 'openfreemap' },
      { name: 'Maptoolkit', styleUrl: 'https://styles.maptoolkit.org/summer.json', key: 'maptoolkit' }
    ];
    const map = new maplibregl.Map({
      container,
      style: providers[0].styleUrl,
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 1.5,
      maxZoom: 19,
      // Keep provider attribution expanded at all widths; Maptoolkit requires a permanently visible copyright line.
      attributionControl: { customAttribution: '', compact: false },
      cooperativeGestures: true,
      // Only the local map can tilt and rotate (3D buildings and terrain); the world overview stays flat.
      pitchWithRotate: isLocal,
      dragRotate: isLocal,
      maxPitch: isLocal ? 70 : 0
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: isLocal, visualizePitch: isLocal }), 'top-right');
    // Leave the bottom-left corner visible for the Maptoolkit logo if the backup is used.
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'top-left');

    let markerInstances = [];
    let current = { events: [], naturalEvents: [], showNaturalEvents: false, services: [], userLocation: null, radiusKm: 25, sightlines: [] };
    // Redraw memo: panning must not rebuild every DOM marker. Markers are rebuilt
    // only when the data changes or the event-clustering zoom bucket changes.
    let dataStamp = 0;
    let drawKey = '';
    let mapLoaded = false;
    let lastFocusKey = '';
    let statusTimer = null;
    let providerTimer = null;
    let providerAttempt = 0;
    let pendingFocus = null;
    let staticFallback = null;
    let mapRemoved = false;
    let maptoolkitBrand = null;
    let mapResizeObserver = null;
    let resizeFrame = 0;
    let resolveReady;
    const ready = new Promise((resolve) => { resolveReady = resolve; });

    // Interactive tool states (local map: Pick Centre & Geodesic Distance Ruler)
    let interactiveMode = 'none'; // 'none' | 'pick' | 'measure'
    let measurePoints = [];
    let measureHudEl = null;

    function setStatus(message, error = false) {
      status.textContent = message;
      status.classList.toggle('is-error', error);
      status.hidden = !message;
    }
    function clearProviderTimer() {
      if (providerTimer) window.clearTimeout(providerTimer);
      providerTimer = null;
    }
    function removeMaptoolkitAttribution() {
      if (maptoolkitBrand) maptoolkitBrand.remove();
      maptoolkitBrand = null;
      container.classList.remove('uses-maptoolkit');
    }
    function showMaptoolkitAttribution() {
      removeMaptoolkitAttribution();
      container.classList.add('uses-maptoolkit');
      maptoolkitBrand = document.createElement('a');
      maptoolkitBrand.className = 'maptoolkit-brand';
      maptoolkitBrand.href = 'https://www.maptoolkit.org/';
      maptoolkitBrand.target = '_blank';
      maptoolkitBrand.rel = 'noopener noreferrer';
      maptoolkitBrand.setAttribute('aria-label', 'Maptoolkit map tiles provider');
      const logo = document.createElement('img');
      logo.src = 'https://www.maptoolkit.org/assets/maptoolkit-attribution.png?v=30905130';
      logo.alt = 'Maptoolkit';
      logo.height = 24;
      logo.loading = 'eager';
      maptoolkitBrand.appendChild(logo);
      container.appendChild(maptoolkitBrand);
    }

    /* ---------- accurate overlays: search area, distance rings, GPS accuracy, alert-level halos, sightlines, measure ---------- */
    let activeProviderIndex = 0;
    let currentBasemap = 'streets';
    let loadedStyleUrl = providers[0].styleUrl;
    let legendEl = null;
    let layerControlEl = null;
    let savedBasemapApplied = false;
    let terrainErrors = 0;
    const basemapStorageKey = `${BASEMAP_KEY}-${isLocal ? 'local' : 'world'}`;
    const overlayData = { search: EMPTY_FC, rings: EMPTY_FC, accuracy: EMPTY_FC, halo: EMPTY_FC, sightlines: EMPTY_FC, measureLine: EMPTY_FC, measurePts: EMPTY_FC };
    const OVERLAY_SOURCES = {
      'lg-search': 'search',
      'lg-rings': 'rings',
      'lg-accuracy': 'accuracy',
      'lg-halo': 'halo',
      'lg-sightlines': 'sightlines',
      'lg-measure-line': 'measureLine',
      'lg-measure-pts': 'measurePts'
    };
    const BASEMAPS = [
      { key: 'streets', label: 'Streets', title: 'Detailed street map, with 3D buildings when tilted' },
      { key: 'light', label: 'Light', title: 'Low-contrast map that makes markers easier to read' },
      ...(isLocal ? [{ key: 'terrain', label: 'Terrain', title: 'Hillshade and 3D terrain' }] : [])
    ];

    function firstSymbolId() {
      try { return map.getStyle()?.layers?.find((layer) => layer.type === 'symbol')?.id; } catch (_error) { return undefined; }
    }
    // Overlays live in the style, and a style change (backup provider, Light, Terrain) wipes them,
    // so they are re-installed on every 'style.load'.
    function installOverlays() {
      if (!geo || mapRemoved || staticFallback) return;
      try {
        Object.entries(OVERLAY_SOURCES).forEach(([id, key]) => {
          if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: overlayData[key] });
        });
        const before = firstSymbolId();  // keep place labels above the fills
        [
          { id: 'lg-search-fill', type: 'fill', source: 'lg-search', paint: { 'fill-color': '#12857a', 'fill-opacity': 0.07 } },
          { id: 'lg-accuracy-fill', type: 'fill', source: 'lg-accuracy', paint: { 'fill-color': '#276dcc', 'fill-opacity': 0.16 } },
          { id: 'lg-rings-line', type: 'line', source: 'lg-rings', paint: { 'line-color': '#0e6f65', 'line-width': 1, 'line-opacity': 0.55, 'line-dasharray': [1, 3] } },
          { id: 'lg-search-line', type: 'line', source: 'lg-search', paint: { 'line-color': '#0e6f65', 'line-width': 2, 'line-dasharray': [2, 1.5] } },
          { id: 'lg-accuracy-line', type: 'line', source: 'lg-accuracy', paint: { 'line-color': '#276dcc', 'line-width': 1.5, 'line-opacity': 0.85 } },
          { id: 'lg-sightlines-line', type: 'line', source: 'lg-sightlines', paint: { 'line-color': ['get', 'c'], 'line-width': 2, 'line-opacity': 0.72, 'line-dasharray': [2, 2] } },
          { id: 'lg-measure-line-layer', type: 'line', source: 'lg-measure-line', paint: { 'line-color': '#0c3344', 'line-width': 3, 'line-opacity': 0.9, 'line-dasharray': [2, 1.5] } },
          { id: 'lg-measure-pts-layer', type: 'circle', source: 'lg-measure-pts', paint: { 'circle-radius': 5.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#0c3344', 'circle-stroke-width': 2.5 } },
          { id: 'lg-halo', type: 'circle', source: 'lg-halo', paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'c'], 'circle-opacity': 0.2, 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.6 } }
        ].forEach((layer) => { if (!map.getLayer(layer.id)) map.addLayer(layer, before); });
      } catch (error) { console.warn('LIFEGRID map overlays could not be installed:', error?.message || error); }
    }
    function updateLegend(location, radius) {
      if (!legendEl) return;
      legendEl.textContent = '';
      const add = (swatchClasses, text) => {
        const row = document.createElement('div');
        row.className = 'lg-legend-row';
        const swatch = document.createElement('i');
        swatch.className = swatchClasses;
        swatch.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = text;
        row.append(swatch, label);
        legendEl.appendChild(row);
      };
      if (location) {
        add('lg-sw lg-sw-search', `Search area: ${radius} km radius`);
        const rings = geo.ringRadii(radius);
        if (rings.length) add('lg-sw lg-sw-ring', `Distance rings: ${rings.join(', ')} km`);
        const accuracy = Number(current.userLocation?.accuracy);
        if (Number.isFinite(accuracy) && accuracy >= 25) add('lg-sw lg-sw-accuracy', `Your location is accurate to about ±${Math.round(accuracy)} m`);
        if (overlayData.sightlines.features.length) add('lg-sw lg-sw-sightline', 'Dashed lines: straight-line bearing to nearest lifelines');
      }
      if (overlayData.halo.features.length) add('lg-sw lg-sw-alert', 'Halo colour = alert level (red, orange, green). Halo size is not the affected area.');
      if (current.showNaturalEvents && current.naturalEvents.filter(hasValidPoint).length) add('lg-sw lg-sw-natural', 'Diamond markers: NASA EONET natural events (unrated)');
      legendEl.hidden = !legendEl.childElementCount;
    }
    function updateMeasureOverlay() {
      if (!geo) return;
      const collection = (features) => ({ type: 'FeatureCollection', features });
      if (measurePoints.length >= 2) {
        overlayData.measureLine = collection([{
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: measurePoints.map((pt) => [pt.lng, pt.lat]) }
        }]);
      } else {
        overlayData.measureLine = EMPTY_FC;
      }
      overlayData.measurePts = collection(measurePoints.map((pt, idx) => ({
        type: 'Feature',
        properties: { idx },
        geometry: { type: 'Point', coordinates: [pt.lng, pt.lat] }
      })));
      try {
        map.getSource('lg-measure-line')?.setData(overlayData.measureLine);
        map.getSource('lg-measure-pts')?.setData(overlayData.measurePts);
      } catch (_error) { /* style reloading */ }
      renderMeasureHud();
    }
    function setOverlayData() {
      if (!geo) return;
      const location = current.userLocation && hasValidPoint(current.userLocation)
        ? { lat: Number(current.userLocation.lat), lng: Number(current.userLocation.lng ?? current.userLocation.lon) } : null;
      const radius = Math.max(0.5, Number(current.radiusKm) || 25);
      const collection = (features) => ({ type: 'FeatureCollection', features });
      if (location) {
        overlayData.search = collection([geo.circleFeature(location, radius, { kind: 'search' }, true)]);
        overlayData.rings = collection(geo.ringRadii(radius).map((km) => geo.circleFeature(location, km, { km }, true)));
        const accuracy = Number(current.userLocation.accuracy);
        // Very small circles are just noise, and a coarse fix far larger than the search area is not useful to draw.
        overlayData.accuracy = Number.isFinite(accuracy) && accuracy >= 25 && accuracy / 1000 <= radius * 2
          ? collection([geo.circleFeature(location, accuracy / 1000, { kind: 'accuracy' }, true)]) : EMPTY_FC;
        const lines = Array.isArray(current.sightlines) ? current.sightlines : [];
        overlayData.sightlines = collection(lines.filter((entry) => hasValidPoint(entry.to)).map((entry) => ({
          type: 'Feature',
          properties: { c: CATEGORY_COLORS[String(entry.category || 'support').toLowerCase()] || '#16856f' },
          geometry: { type: 'LineString', coordinates: [[location.lng, location.lat], [Number(entry.to.lng ?? entry.to.lon), Number(entry.to.lat)]] }
        })));
      } else {
        overlayData.search = overlayData.rings = overlayData.accuracy = overlayData.sightlines = EMPTY_FC;
      }
      overlayData.halo = collection(current.events.filter(hasValidPoint).map((item) => ({
        type: 'Feature',
        properties: { c: geo.severityColour(item.severity), r: geo.severityRadius(item.severity), k: geo.severityKey(item.severity) },
        geometry: { type: 'Point', coordinates: [Number(item.lng ?? item.lon), Number(item.lat)] }
      })).filter((feature) => feature.properties.k !== 'other'));
      Object.entries(OVERLAY_SOURCES).forEach(([id, key]) => {
        try { map.getSource(id)?.setData(overlayData[key]); } catch (_error) { /* style is reloading; it re-installs from overlayData */ }
      });
      updateLegend(location, radius);
    }

    /* ---------- realistic basemaps: Streets (3D buildings), Light, Terrain (hillshade + 3D relief) ---------- */
    function syncLayerControl() {
      if (!layerControlEl) return;
      layerControlEl.querySelectorAll('[data-basemap]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.basemap === currentBasemap)));
      const tilt = layerControlEl.querySelector('[data-tilt]');
      if (tilt) tilt.setAttribute('aria-pressed', String(map.getPitch() > 5));
      const pick = layerControlEl.querySelector('[data-pick-center]');
      if (pick) pick.setAttribute('aria-pressed', String(interactiveMode === 'pick'));
      const measure = layerControlEl.querySelector('[data-measure]');
      if (measure) measure.setAttribute('aria-pressed', String(interactiveMode === 'measure'));
      container.classList.toggle('is-picking-location', interactiveMode === 'pick');
      container.classList.toggle('is-measuring-distance', interactiveMode === 'measure');
    }
    function setInteractiveMode(mode) {
      interactiveMode = interactiveMode === mode ? 'none' : mode;
      renderMeasureHud();
      syncLayerControl();
      if (interactiveMode === 'pick') setStatus('Click anywhere on the map to set your search centre.');
      else if (interactiveMode === 'measure') setStatus('Click two or more points on the map to measure straight-line distance.');
      else setStatus('');
    }
    function renderMeasureHud() {
      if (!isLocal) return;
      if (!measureHudEl) {
        measureHudEl = document.createElement('div');
        measureHudEl.className = 'lifegrid-measure-hud';
        measureHudEl.hidden = true;
        container.appendChild(measureHudEl);
      }
      if (interactiveMode !== 'measure' && !measurePoints.length) {
        measureHudEl.hidden = true;
        return;
      }
      measureHudEl.hidden = false;
      measureHudEl.replaceChildren();
      const summary = document.createElement('div');
      summary.className = 'lifegrid-measure-summary';
      if (!measurePoints.length) {
        summary.textContent = 'Distance ruler: click points on the map.';
      } else if (measurePoints.length === 1) {
        summary.textContent = 'Start point placed. Click another point to measure.';
      } else if (geo) {
        const totalKm = geo.pathDistanceKm(measurePoints);
        const lastSeg = geo.describeOffset(measurePoints[measurePoints.length - 2], measurePoints[measurePoints.length - 1]);
        const walk = geo.formatWalkTime(totalKm);
        summary.innerHTML = '';
        const strong = document.createElement('strong');
        strong.textContent = `${geo.formatKm(totalKm)} straight-line`;
        const meta = document.createElement('small');
        meta.textContent = [lastSeg ? `Last leg: ${lastSeg}` : '', walk, `${measurePoints.length} points`].filter(Boolean).join(' · ');
        summary.append(strong, meta);
      }
      const actions = document.createElement('div');
      actions.className = 'lifegrid-measure-actions';
      if (measurePoints.length) {
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.textContent = 'Undo';
        undoBtn.addEventListener('click', (e) => { e.stopPropagation(); measurePoints.pop(); updateMeasureOverlay(); });
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.textContent = 'Clear';
        clearBtn.addEventListener('click', (e) => { e.stopPropagation(); measurePoints = []; updateMeasureOverlay(); });
        actions.append(undoBtn, clearBtn);
      }
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.textContent = 'Done';
      doneBtn.addEventListener('click', (e) => { e.stopPropagation(); interactiveMode = 'none'; syncLayerControl(); renderMeasureHud(); setStatus(''); });
      actions.appendChild(doneBtn);
      measureHudEl.append(summary, actions);
    }

    function styleUrlFor(key) { return key === 'light' ? LIGHT_STYLE : providers[activeProviderIndex].styleUrl; }
    function applyTerrain() {
      if (!isLocal || mapRemoved || staticFallback) return;
      try {
        if (currentBasemap === 'terrain') {
          if (!map.getSource('lg-dem')) {
            map.addSource('lg-dem', { type: 'raster-dem', tiles: [TERRAIN_TILES], tileSize: 256, maxzoom: 15, encoding: 'terrarium',
              attribution: 'Terrain: Mapzen, USGS, NASA SRTM and others (AWS Terrain Tiles)' });
          }
          if (!map.getLayer('lg-hillshade')) {
            map.addLayer({ id: 'lg-hillshade', type: 'hillshade', source: 'lg-dem', paint: {
              'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#40525b', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#6b7d85' } },
            map.getLayer('lg-search-fill') ? 'lg-search-fill' : firstSymbolId());
          }
          map.setTerrain({ source: 'lg-dem', exaggeration: 1.25 });
          if (map.getPitch() < 45) map.easeTo({ pitch: 55, duration: motionMs(700) });
        } else {
          if (map.getTerrain()) map.setTerrain(null);
          if (map.getLayer('lg-hillshade')) map.removeLayer('lg-hillshade');
          if (map.getSource('lg-dem')) map.removeSource('lg-dem');
        }
      } catch (error) { console.warn('LIFEGRID terrain could not be applied:', error?.message || error); }
    }
    function setBasemap(key, { remember = true } = {}) {
      const choice = BASEMAPS.find((entry) => entry.key === key);
      if (!choice || key === currentBasemap || mapRemoved || staticFallback) return;
      const previous = currentBasemap;
      currentBasemap = key;
      if (remember) { try { localStorage.setItem(basemapStorageKey, key); } catch (_error) { /* optional */ } }
      syncLayerControl();
      if (previous === 'terrain' && key !== 'terrain') map.easeTo({ pitch: 0, bearing: 0, duration: motionMs(500) });
      const nextUrl = styleUrlFor(key);
      if (nextUrl === loadedStyleUrl) { applyTerrain(); return; }  // Streets and Terrain share one style
      setStatus(`Switching to the ${choice.label.toLowerCase()} map…`);
      const previousUrl = loadedStyleUrl;
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        currentBasemap = previous;
        loadedStyleUrl = previousUrl;
        syncLayerControl();
        setStatus('That map style could not be loaded, so the previous one was restored.', true);
        try { map.setStyle(previousUrl, { diff: false }); } catch (_error) { /* map is closing */ }
        window.clearTimeout(statusTimer);
        statusTimer = window.setTimeout(() => setStatus(''), 6000);
      }, 9000);
      map.once('style.load', () => {
        if (settled) return;
        settled = true;
        terrainErrors = 0;
        window.clearTimeout(timer);
        loadedStyleUrl = nextUrl;
        setStatus('');
      });
      try { map.setStyle(nextUrl, { diff: false }); }
      catch (error) { console.warn('LIFEGRID basemap switch failed:', error?.message || error); }
    }
    function applySavedBasemap() {
      if (savedBasemapApplied) return;
      savedBasemapApplied = true;
      try {
        const saved = localStorage.getItem(basemapStorageKey);
        if (saved && saved !== 'streets') setBasemap(saved, { remember: false });
      } catch (_error) { /* storage unavailable */ }
    }
    function toggleTilt() {
      const tilted = map.getPitch() > 5;
      map.easeTo({ pitch: tilted ? 0 : 55, bearing: tilted ? 0 : map.getBearing(), duration: motionMs(600) });
    }
    class LayerControl {
      onAdd() {
        layerControlEl = document.createElement('div');
        layerControlEl.className = 'maplibregl-ctrl maplibregl-ctrl-group lifegrid-layer-control';
        layerControlEl.setAttribute('role', 'group');
        layerControlEl.setAttribute('aria-label', 'Map style and tools');
        BASEMAPS.forEach((entry) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.basemap = entry.key;
          button.textContent = entry.label;
          button.title = entry.title;
          button.addEventListener('click', () => setBasemap(entry.key));
          layerControlEl.appendChild(button);
        });
        if (isLocal) {
          const tilt = document.createElement('button');
          tilt.type = 'button';
          tilt.dataset.tilt = 'true';
          tilt.textContent = 'Tilt 3D';
          tilt.title = 'Tilt the map to see 3D buildings and terrain. Right-drag or Ctrl-drag to rotate.';
          tilt.addEventListener('click', toggleTilt);
          layerControlEl.appendChild(tilt);

          const pick = document.createElement('button');
          pick.type = 'button';
          pick.dataset.pickCenter = 'true';
          pick.textContent = 'Set pin';
          pick.title = 'Click anywhere on the map to set your search centre and find nearby services.';
          pick.addEventListener('click', () => setInteractiveMode('pick'));
          layerControlEl.appendChild(pick);

          const measure = document.createElement('button');
          measure.type = 'button';
          measure.dataset.measure = 'true';
          measure.textContent = 'Measure';
          measure.title = 'Measure straight-line distance and compass bearing between points on the map.';
          measure.addEventListener('click', () => setInteractiveMode('measure'));
          layerControlEl.appendChild(measure);

          const recenter = document.createElement('button');
          recenter.type = 'button';
          recenter.dataset.recenter = 'true';
          recenter.textContent = 'Re-centre';
          recenter.title = 'Re-centre the map on your active search area or default view.';
          recenter.addEventListener('click', () => {
            if (current.userLocation && hasValidPoint(current.userLocation)) {
              frameSearchArea(current.userLocation, Math.max(0.5, Number(current.radiusKm) || 25));
            } else {
              api.reset();
            }
          });
          layerControlEl.appendChild(recenter);
        }
        syncLayerControl();
        return layerControlEl;
      }
      onRemove() { layerControlEl?.remove(); layerControlEl = null; }
    }
    class LegendControl {
      onAdd() {
        legendEl = document.createElement('div');
        legendEl.className = 'maplibregl-ctrl lifegrid-map-legend';
        legendEl.setAttribute('role', 'note');
        legendEl.hidden = true;
        return legendEl;
      }
      onRemove() { legendEl?.remove(); legendEl = null; }
    }
    map.addControl(new LayerControl(), 'top-right');
    if (geo) map.addControl(new LegendControl(), 'top-left');
    map.on('style.load', () => { installOverlays(); applyTerrain(); setOverlayData(); });
    map.on('pitch', syncLayerControl);
    map.on('pitchend', syncLayerControl);
    map.on('click', (event) => {
      if (!isLocal || interactiveMode === 'none') return;
      const lat = Number(event?.lngLat?.lat);
      const lng = Number(event?.lngLat?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (interactiveMode === 'pick') {
        interactiveMode = 'none';
        syncLayerControl();
        setStatus('');
        window.dispatchEvent(new CustomEvent('lifegrid-map-pick-location', { detail: { lat, lng } }));
      } else if (interactiveMode === 'measure') {
        measurePoints.push({ lat, lng });
        updateMeasureOverlay();
      }
    });
    map.on('error', (event) => {
      if (event?.sourceId !== 'lg-dem' || currentBasemap !== 'terrain') return;
      terrainErrors += 1;
      if (terrainErrors >= 3) {
        terrainErrors = 0;
        setBasemap('streets', { remember: false });
        setStatus('Terrain data could not be loaded, so the standard street map is shown.', true);
        window.clearTimeout(statusTimer);
        statusTimer = window.setTimeout(() => setStatus(''), 6000);
      }
    });

    /* ---------- service pins: viewport culling and clustering for dense areas ---------- */
    const SERVICE_CLUSTER_MIN = 40;
    function paddedBounds() {
      const box = map.getBounds();
      const spanLng = box.getEast() - box.getWest();
      const padLng = spanLng * 0.25;
      const padLat = (box.getNorth() - box.getSouth()) * 0.25;
      const s = Math.max(-90, box.getSouth() - padLat);
      const n = Math.min(90, box.getNorth() + padLat);
      if (spanLng >= 359) return { w: -180, e: 180, s, n };
      return { w: box.getWest() - padLng, e: box.getEast() + padLng, s, n };
    }
    function closeAllPopups() {
      markerInstances.forEach((entry) => {
        const popup = entry.marker.getPopup?.();
        if (popup?.isOpen?.()) popup.remove();
      });
    }
    function addServiceCluster(items) {
      const counts = {};
      items.forEach((item) => { const category = String(item.category || 'support').toLowerCase(); counts[category] = (counts[category] || 0) + 1; });
      const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const coords = items.map((item) => [Number(item.lng ?? item.lon), Number(item.lat)]);
      const computed = geo ? geo.clusterCenter(items) : null;
      const centre = computed
        ? [computed.lng, computed.lat]
        : coords.reduce((sum, point) => [sum[0] + point[0] / coords.length, sum[1] + point[1] / coords.length], [0, 0]);
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'lifegrid-map-marker lifegrid-cluster-marker lifegrid-service-cluster';
      element.style.setProperty('--marker-color', CATEGORY_COLORS[ranked[0][0]] || '#16856f');
      element.textContent = String(items.length);
      const breakdown = ranked.map(([category, count]) => `${count} ${category}`).join(', ');
      element.setAttribute('aria-label', `${items.length} nearby services (${breakdown}). Select to zoom in.`);
      element.title = `${items.length} services · ${breakdown} · select to zoom in`;
      element.addEventListener('click', () => {
        const bounds = new maplibregl.LngLatBounds();
        coords.forEach((point) => bounds.extend(point));
        map.fitBounds(bounds, { padding: 80, maxZoom: 17, duration: motionMs(600) });
      });
      const marker = new maplibregl.Marker({ element, anchor: 'center' }).setLngLat(centre).addTo(map);
      markerInstances.push({ marker, markerType: 'service-cluster', item: { title: `${items.length} services` }, items });
    }
    function drawServiceMarkers(cluster, heavy) {
      const valid = current.services.filter(hasValidPoint);
      if (!heavy || !geo) { valid.forEach((item) => addMarker(item, 'service', '#16856f')); return; }
      const box = paddedBounds();
      const visible = valid.filter((item) => geo.withinBounds(item, box));
      if (!cluster) { visible.forEach((item) => addMarker(item, 'service', '#16856f')); return; }
      geo.gridClusters(visible, (item) => map.project([Number(item.lng ?? item.lon), Number(item.lat)]), 64)
        .forEach((group) => (group.length > 1 ? addServiceCluster(group) : addMarker(group[0], 'service', '#16856f')));
    }
    function frameSearchArea(location, radius) {
      const centre = { lat: Number(location.lat), lng: Number(location.lng ?? location.lon) };
      if (!geo) { map.flyTo({ center: [centre.lng, centre.lat], zoom: 14, duration: motionMs(850) }); return; }
      // Frame the user and their nearest results; with no results, frame the whole search circle.
      const nearest = current.services.filter(hasValidPoint)
        .map((item) => ({ item, km: geo.distanceKm(centre, item) })).filter((entry) => entry.km <= radius)
        .sort((a, b) => a.km - b.km).slice(0, 12);
      let bounds;
      if (nearest.length) {
        bounds = new maplibregl.LngLatBounds([centre.lng, centre.lat], [centre.lng, centre.lat]);
        nearest.forEach((entry) => bounds.extend([Number(entry.item.lng ?? entry.item.lon), Number(entry.item.lat)]));
      } else {
        const box = geo.circleBounds(centre, radius);
        bounds = new maplibregl.LngLatBounds(box[0], box[1]);
      }
      map.fitBounds(bounds, { padding: { top: 70, bottom: 56, left: 56, right: 56 }, maxZoom: 16, duration: motionMs(850) });
    }

    function clearMarkers() {
      markerInstances.forEach((entry) => entry.marker.remove());
      markerInstances = [];
      drawKey = '';
    }
    function addMarker(item, markerType, color) {
      // Number(null) is 0 in JavaScript. Do not turn missing source coordinates
      // into an invented marker at 0,0 (the Gulf of Guinea).
      const rawLatitude = item?.lat;
      const rawLongitude = item?.lng ?? item?.lon;
      if (rawLatitude === null || rawLatitude === undefined || rawLatitude === '' ||
          rawLongitude === null || rawLongitude === undefined || rawLongitude === '') return;
      const latitude = Number(rawLatitude);
      const longitude = Number(rawLongitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;
      const element = document.createElement('button');
      element.type = 'button';
      element.className = `lifegrid-map-marker lifegrid-${markerType}-marker`;
      if (markerType === 'service') {
        const category = String(item.category || '').toLowerCase();
        element.style.setProperty('--marker-color', CATEGORY_COLORS[category] || '#16856f');
      } else {
        element.style.setProperty('--marker-color', color);
      }
      const label = item.title || item.name || (markerType === 'user' ? 'Selected location' : 'Map location');
      const region = item.region || item.city || '';
      if (markerType === 'service') {
        const category = String(item.category || '').toLowerCase();
        element.textContent = ({ health: 'H', food: 'F', shelter: 'S', water: 'W', support: '+' })[category] || '•';
      } else if (markerType === 'user') {
        element.textContent = 'You';
      } else if (markerType === 'natural') {
        element.textContent = geo ? geo.eventCode(item.category) : 'N';
      } else {
        // GDACS event-type code (EQ, TC, FL…) on the category colour; the ring shows the alert level.
        element.textContent = geo ? geo.eventCode(item.category) : '•';
        if (geo) {
          element.style.setProperty('--severity-color', geo.severityColour(item.severity));
          element.dataset.severity = geo.severityKey(item.severity);
        }
      }
      element.setAttribute('aria-label', `${label}${region ? ` — ${region}` : ''}`);
      element.title = `${label}${region ? ` · ${region}` : ''}`;
      const popup = new maplibregl.Popup({ offset: 18, closeButton: true, closeOnClick: true, maxWidth: '290px' })
        .setDOMContent(makePopupContent(item, markerType, markerType === 'service' ? current.userLocation : null));
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([longitude, latitude]).setPopup(popup).addTo(map);
      markerInstances.push({ marker, markerType, item, key: markerIdentity(item, markerType) });
    }
    function findEventEntry(item) {
      const targetKey = markerIdentity(item, 'event');
      return markerInstances.find((candidate) => candidate.markerType === 'event' && (
        candidate.key === targetKey ||
        (item.id && candidate.item.id && String(item.id) === String(candidate.item.id)) ||
        (candidate.item.title && item.title && String(candidate.item.title) === String(item.title)) ||
        (Number(candidate.item.lat) === Number(item.lat) && Number(candidate.item.lng ?? candidate.item.lon) === Number(item.lng ?? item.lon))
      ));
    }
    function addEventCluster(items) {
      if (!items.length) return;
      const coords = items.map((item) => [Number(item.lng ?? item.lon), Number(item.lat)]).filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
      if (!coords.length) return;
      const computed = geo ? geo.clusterCenter(items) : null;
      const center = computed
        ? [computed.lng, computed.lat]
        : coords.reduce((acc, point) => [acc[0] + point[0] / coords.length, acc[1] + point[1] / coords.length], [0, 0]);
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'lifegrid-map-marker lifegrid-cluster-marker';
      element.textContent = String(items.length);
      if (geo) element.style.setProperty('--cluster-color', geo.worstSeverityColour(items));
      element.setAttribute('aria-label', `${items.length} clustered situation events`);
      element.title = `${items.length} situation events · select to inspect`;
      const popup = new maplibregl.Popup({ offset: 22, closeButton: true, closeOnClick: true, maxWidth: '330px' })
        .setDOMContent(makeClusterPopupContent(items, (item) => api.focusEvent(item)));
      const marker = new maplibregl.Marker({ element, anchor: 'center' }).setLngLat(center).setPopup(popup).addTo(map);
      markerInstances.push({ marker, markerType: 'cluster', item: { title: `${items.length} events` }, items });
    }
    function drawMapMarkers() {
      if (!mapLoaded || staticFallback) return;
      const zoom = map.getZoom();
      const heavyServices = current.services.length > SERVICE_CLUSTER_MIN;
      const clusterServices = heavyServices && zoom < 15.8;
      const centre = map.getCenter();
      // Dense service lists are culled to the viewport, so a pan changes what must be drawn; light lists are not.
      const viewKey = heavyServices ? `${Math.round(zoom * 4)}:${Math.round(centre.lng * 400)}:${Math.round(centre.lat * 400)}` : 'all';
      const nextKey = `${dataStamp}:${zoom < 5.2 ? Math.round(zoom * 4) : 'detail'}:${viewKey}`;
      if (nextKey === drawKey) return;
      // Rebuilding markers must not close the popup the person is reading.
      const openEntry = markerInstances.find((entry) => entry.marker.getPopup?.()?.isOpen?.());
      const openKey = openEntry && ['service', 'event', 'natural'].includes(openEntry.markerType) ? openEntry.key : null;
      const openItem = openEntry && ['service', 'event', 'natural'].includes(openEntry.markerType) ? openEntry : null;
      clearMarkers();
      const validEvents = current.events.filter(hasValidPoint);
      if (zoom < 5.2 && validEvents.length > 1) {
        const buckets = new Map();
        validEvents.forEach((item) => {
          const point = map.project([Number(item.lng ?? item.lon), Number(item.lat)]);
          const key = `${Math.floor(point.x / 58)}:${Math.floor(point.y / 58)}`;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(item);
        });
        buckets.forEach((items) => {
          if (items.length > 1) addEventCluster(items);
          else addMarker(items[0], 'event', CATEGORY_COLORS[String(items[0].category || '').toLowerCase()] || '#c45f59');
        });
      } else {
        validEvents.forEach((item) => addMarker(item, 'event', CATEGORY_COLORS[String(item.category || '').toLowerCase()] || '#c45f59'));
      }
      if (current.showNaturalEvents) {
        current.naturalEvents.filter(hasValidPoint).forEach((item) => addMarker(item, 'natural', CATEGORY_COLORS.natural));
      }
      drawServiceMarkers(clusterServices, heavyServices);
      if (current.userLocation && hasValidPoint(current.userLocation)) {
        addMarker({ lat: current.userLocation.lat, lng: current.userLocation.lng ?? current.userLocation.lon, title: 'Selected search centre', region: 'Location held in this browser' }, 'user', '#276dcc');
      }
      drawKey = nextKey;
      if (openItem) {
        const again = markerInstances.find((entry) => entry.key === openKey || (entry.markerType === openItem.markerType && entry.item === openItem.item));
        if (again && !again.marker.getPopup?.()?.isOpen?.()) again.marker.togglePopup();
      }
    }
    function markersAndView() {
      if (!mapLoaded || staticFallback) return;
      drawMapMarkers();
      if (current.userLocation && hasValidPoint(current.userLocation)) {
        const location = current.userLocation;
        const radius = Math.max(0.5, Number(current.radiusKm) || 25);
        const ids = current.services.map((item) => `${item.id || item.name}:${item.lat}:${item.lng ?? item.lon}`).join('|');
        const focusKey = `${Number(location.lat).toFixed(5)}:${Number(location.lng ?? location.lon).toFixed(5)}:${radius}:${ids}`;
        if (focusKey !== lastFocusKey) {
          lastFocusKey = focusKey;
          map.resize();
          frameSearchArea(location, radius);
          setStatus(current.services.length
            ? `${current.services.length} nearby record${current.services.length === 1 ? '' : 's'} loaded. Select a marker or result to inspect a place.`
            : 'Map centred on your selected area. Nearby mapped results appear below when available.');
          window.clearTimeout(statusTimer);
          statusTimer = window.setTimeout(() => setStatus(''), 6500);
        }
      } else {
        if (lastFocusKey) map.flyTo({ center: initialCenter, zoom: initialZoom, duration: motionMs(650) });
        lastFocusKey = '';
        const naturalNote = current.showNaturalEvents && current.naturalEvents.length
          ? ` + ${current.naturalEvents.filter(hasValidPoint).length} NASA EONET natural event(s)`
          : '';
        setStatus(current.events.length
          ? `${current.events.length} source event records shown${naturalNote}. Close markers are grouped; select a numbered cluster to inspect them.`
          : 'World view · choose a city in Find Help to see local streets and mapped services.');
        window.clearTimeout(statusTimer);
      }
    }
    let redrawFrame = 0;
    const scheduleRedraw = () => {
      if (redrawFrame || !mapLoaded || staticFallback) return;
      redrawFrame = requestAnimationFrame(() => { redrawFrame = 0; if (mapLoaded && !staticFallback) drawMapMarkers(); });
    };
    map.on('zoomend', scheduleRedraw);
    map.on('moveend', scheduleRedraw);
    function applyPendingFocus() {
      if (!pendingFocus) return;
      const pending = pendingFocus;
      pendingFocus = null;
      if (pending.type === 'service') api.focusPoint(pending.item);
      else if (pending.type === 'fit') api.fitAll();
      else api.focusEvent(pending.item);
    }
    function switchToStaticFallback() {
      if (staticFallback || mapRemoved) return;
      clearProviderTimer();
      clearMarkers();
      mapRemoved = true;
      try { map.remove(); } catch (_error) { /* map may already be detached */ }
      removeMaptoolkitAttribution();
      staticFallback = mountStaticFallback(container, options);
      staticFallback.render(current.events, current.services, current.userLocation, current.radiusKm, {
        naturalEvents: current.naturalEvents,
        showNaturalEvents: current.showNaturalEvents
      });
      applyPendingFocus();
      reportStreetMapStatus('degraded', 'Detailed street tiles could not be loaded from either provider. The interactive simplified map remains available.');
      const fallbackNotice = container.querySelector('.fallback-notice');
      if (fallbackNotice) fallbackNotice.textContent = 'Detailed street tiles are unavailable from both map providers. The simplified map and nearby-results list remain available.';
      resolveReady?.(api);
    }
    function providerReadyNow(attempt, provider) {
      if (attempt !== providerAttempt || staticFallback || mapRemoved || mapLoaded) return;
      mapLoaded = true;
      clearProviderTimer();
      reportStreetMapStatus(provider.key === 'maptoolkit' ? 'degraded' : 'available', provider.key === 'maptoolkit' ? 'Backup street map provider loaded successfully.' : 'OpenFreeMap street map tiles loaded successfully.', provider.name);
      map.resize();
      setStatus(provider.key === 'maptoolkit' ? 'Detailed map loaded using the backup provider.' : '', false);
      if (provider.key === 'maptoolkit') {
        window.clearTimeout(statusTimer);
        statusTimer = window.setTimeout(() => setStatus(''), 5000);
      }
      setOverlayData();
      markersAndView();
      applyPendingFocus();
      applySavedBasemap();
      resolveReady?.(api);
    }
    function activateProvider(index, changeStyle) {
      const provider = providers[index];
      const attempt = ++providerAttempt;
      mapLoaded = false;
      activeProviderIndex = index;
      if (changeStyle) { loadedStyleUrl = provider.styleUrl; currentBasemap = 'streets'; syncLayerControl(); }
      if (index === 1) showMaptoolkitAttribution();
      else removeMaptoolkitAttribution();
      setStatus(index === 0 ? 'Loading detailed map…' : 'The first map provider did not finish loading. Trying an alternate detailed map…', false);
      reportStreetMapStatus('checking', index === 0 ? 'Connecting to the primary detailed map provider.' : 'Primary map did not load; trying the backup provider.', provider.name);
      // A tile error can prevent MapLibre's load/idle events, so each provider gets a deadline.
      map.once('idle', () => providerReadyNow(attempt, provider));
      if (index === 0) map.once('load', () => providerReadyNow(attempt, provider));
      clearProviderTimer();
      providerTimer = window.setTimeout(() => {
        if (attempt !== providerAttempt || mapLoaded || staticFallback || mapRemoved) return;
        if (index === 0) activateProvider(1, true);
        else switchToStaticFallback();
      }, index === 0 ? 8500 : 11000);
      if (changeStyle) {
        try { map.setStyle(provider.styleUrl, { diff: false }); }
        catch (error) { console.warn(`LIFEGRID ${provider.name} style switch failed:`, error?.message || error); }
      }
    }

    map.on('error', (event) => {
      const detail = event?.error?.message || 'map resource request failed';
      if (!mapLoaded && !staticFallback) {
        reportStreetMapStatus('degraded', 'Some primary map resources failed. LIFEGRID is attempting a backup provider.');
        setStatus('Some map resources did not load. LIFEGRID will try a backup map source automatically…', true);
      } else if (mapLoaded) {
        reportStreetMapStatus('degraded', 'The map loaded, but one or more tiles could not be refreshed.', 'Current map provider');
        setStatus('Some map tiles could not be refreshed. Existing map content and nearby results remain available.', true);
        window.clearTimeout(statusTimer);
        statusTimer = window.setTimeout(() => setStatus(''), 6500);
      }
      if (window.console) console.warn('LIFEGRID map provider:', detail);
    });

    // Map containers can be created while their tab, panel, or responsive
    // column is hidden. MapLibre may therefore measure a zero or stale size.
    // Observe the actual container and explicitly recalculate its viewport
    // whenever the layout makes it visible or changes its dimensions.
    if (typeof ResizeObserver === 'function') {
      mapResizeObserver = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        const width = entry?.contentRect?.width || container.clientWidth;
        const height = entry?.contentRect?.height || container.clientHeight;
        if (mapRemoved || staticFallback || width < 2 || height < 2) return;
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0;
          if (mapRemoved || staticFallback) return;
          try {
            map.resize();
            if (mapLoaded) drawMapMarkers();
          } catch (error) {
            console.warn('LIFEGRID map resize could not be applied:', error?.message || error);
          }
        });
      });
      mapResizeObserver.observe(container);
    }

    const api = {
      render(events = [], services = [], userLocation = null, radiusKm = 25, extras = {}) {
        current = {
          events: Array.isArray(events) ? events : [],
          naturalEvents: Array.isArray(extras?.naturalEvents) ? extras.naturalEvents : (current.naturalEvents || []),
          showNaturalEvents: typeof extras?.showNaturalEvents === 'boolean' ? extras.showNaturalEvents : Boolean(current.showNaturalEvents),
          services: Array.isArray(services) ? services : [],
          userLocation,
          radiusKm,
          sightlines: Array.isArray(extras?.sightlines) ? extras.sightlines : (current.sightlines || [])
        };
        dataStamp += 1;
        drawKey = '';
        if (staticFallback) staticFallback.render(current.events, current.services, current.userLocation, current.radiusKm, extras);
        else { setOverlayData(); markersAndView(); }
      },
      setSightlines(lines = []) {
        current.sightlines = Array.isArray(lines) ? lines : [];
        if (!staticFallback) setOverlayData();
      },
      setLowBandwidth(enabled) {
        lowBandwidthMode = Boolean(enabled);
        if (lowBandwidthMode && isLocal && currentBasemap === 'terrain') setBasemap('light', { remember: false });
      },
      flyToRegion(center, zoom = 3.2) {
        if (staticFallback) return staticFallback.flyToRegion?.(center, zoom) ?? false;
        if (!Array.isArray(center) || center.length !== 2) return false;
        if (!mapLoaded) return false;
        map.flyTo({ center, zoom: Number(zoom) || 3.2, duration: motionMs(800) });
        return true;
      },
      focusLocation(latitude, longitude, radiusKm = 25, accuracy = null) {
        if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) return;
        const lat = Number(latitude), lng = Number(longitude);
        const sameSpot = current.userLocation && Math.abs(Number(current.userLocation.lat) - lat) < 1e-6 && Math.abs(Number(current.userLocation.lng ?? current.userLocation.lon) - lng) < 1e-6;
        const keptAccuracy = Number.isFinite(Number(accuracy)) && Number(accuracy) > 0
          ? Number(accuracy)
          : (sameSpot ? current.userLocation?.accuracy ?? null : null);
        current.userLocation = { lat, lng, accuracy: keptAccuracy };
        current.radiusKm = radiusKm;
        dataStamp += 1;
        drawKey = '';
        if (staticFallback) staticFallback.focusLocation(lat, lng, radiusKm, keptAccuracy);
        else if (mapLoaded) { lastFocusKey = ''; setOverlayData(); markersAndView(); }
      },
      focusPoint(item) {
        if (!hasValidPoint(item)) return false;
        if (staticFallback) return staticFallback.focusPoint(item);
        if (!mapLoaded) { pendingFocus = { type: 'service', item }; return true; }
        const longitude = Number(item.lng ?? item.lon);
        const latitude = Number(item.lat);
        closeAllPopups();
        const openFound = () => {
          let entry = markerInstances.find((candidate) => candidate.markerType === 'service' &&
            ((item.id && candidate.item.id && String(item.id) === String(candidate.item.id)) ||
             (Math.abs(Number(candidate.item.lat) - latitude) < 1e-6 && Math.abs(Number(candidate.item.lng ?? candidate.item.lon) - longitude) < 1e-6)));
          if (!entry) { drawKey = ''; drawMapMarkers(); entry = markerInstances.find((candidate) => candidate.markerType === 'service' &&
            ((item.id && candidate.item.id && String(item.id) === String(candidate.item.id)) ||
             (Math.abs(Number(candidate.item.lat) - latitude) < 1e-6 && Math.abs(Number(candidate.item.lng ?? candidate.item.lon) - longitude) < 1e-6))); }  // the pin may have been culled or clustered
          if (entry && !entry.marker.getPopup?.()?.isOpen?.()) entry.marker.togglePopup();
        };
        const centerNow = map.getCenter();
        if (Math.abs(centerNow.lng - longitude) < 1e-5 && Math.abs(centerNow.lat - latitude) < 1e-5 && map.getZoom() >= 16.4) {
          openFound();
          return true;
        }
        map.once('moveend', openFound);
        map.flyTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 16.5), duration: motionMs(750) });
        return true;
      },
      focusEvent(item) {
        if (!hasValidPoint(item)) return false;
        if (staticFallback) return staticFallback.focusEvent(item);
        if (!mapLoaded) { pendingFocus = { type: 'event', item }; return true; }
        const longitude = Number(item.lng ?? item.lon);
        const latitude = Number(item.lat);
        closeAllPopups();
        const openFound = () => {
          let entry = findEventEntry(item);
          if (!entry) { drawKey = ''; drawMapMarkers(); entry = findEventEntry(item); }
          if (entry && !entry.marker.getPopup?.()?.isOpen?.()) entry.marker.togglePopup();
        };
        const centerNow = map.getCenter();
        if (Math.abs(centerNow.lng - longitude) < 1e-4 && Math.abs(centerNow.lat - latitude) < 1e-4 && map.getZoom() >= 6.1) {
          openFound();
          return true;
        }
        map.once('moveend', openFound);
        map.flyTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 6.2), duration: motionMs(850) });
        return true;
      },
      fitAll() {
        if (staticFallback) return staticFallback.fitAll();
        const extraNatural = current.showNaturalEvents ? current.naturalEvents : [];
        const points = [...current.events, ...extraNatural, ...current.services].filter(hasValidPoint);
        if (!mapLoaded) { if (!points.length) return false; pendingFocus = { type: 'fit' }; return true; }
        if (!points.length) { map.flyTo({ center: initialCenter, zoom: initialZoom, duration: motionMs(700) }); return false; }
        if (points.length === 1) {
          map.flyTo({ center: [Number(points[0].lng ?? points[0].lon), Number(points[0].lat)], zoom: 5, duration: motionMs(700) });
          return true;
        }
        const bounds = new maplibregl.LngLatBounds();
        points.forEach((item) => bounds.extend([Number(item.lng ?? item.lon), Number(item.lat)]));
        map.fitBounds(bounds, { padding: 54, maxZoom: 5.2, duration: motionMs(850) });
        return true;
      },
      setZoom(zoom) {
        if (staticFallback) staticFallback.setZoom(zoom);
        else if (mapLoaded) map.setZoom(Math.max(1.5, Math.min(19, Number(zoom) || 3)));
      },
      getZoom() { return staticFallback ? staticFallback.getZoom() : map.getZoom(); },
      reset() {
        if (staticFallback) return staticFallback.reset();
        map.flyTo({ center: initialCenter, zoom: initialZoom, duration: motionMs(700) });
        return true;
      },
      retry() { window.location.reload(); },
      /* The underlying MapLibre map (null in the simplified fallback); used by tests and extensions. */
      getMap() { return staticFallback || mapRemoved ? null : map; },
      ready,
      destroy() {
        clearProviderTimer();
        window.clearTimeout(statusTimer);
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        resizeFrame = 0;
        mapResizeObserver?.disconnect();
        mapResizeObserver = null;
        clearMarkers();
        if (staticFallback) staticFallback.destroy();
        if (!mapRemoved) { mapRemoved = true; map.remove(); }
        removeMaptoolkitAttribution();
        container.innerHTML = '';
      }
    };

    activateProvider(0, false);
    return api;
  }

  function mountStaticFallback(container, options = {}) {
    container.innerHTML = '';
    container.classList.add('world-map-canvas', 'world-map-static-fallback');
    const scene = document.createElement('div');
    scene.className = 'world-map-scene';
    const image = document.createElement('img');
    image.className = 'world-map-image';
    image.src = options.imageSrc || '/static/img/world-map.svg';
    image.alt = 'Simplified Natural Earth world map. Detailed street tiles are unavailable.';
    image.draggable = false;
    const overlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    overlaySvg.setAttribute('class', 'world-map-fallback-overlay');
    overlaySvg.setAttribute('viewBox', '0 0 1200 600');
    overlaySvg.setAttribute('preserveAspectRatio', 'none');
    const markerLayer = document.createElement('div');
    markerLayer.className = 'world-map-markers';
    scene.append(image, overlaySvg, markerLayer);

    const notice = document.createElement('div');
    notice.className = 'world-map-notice fallback-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = 'Detailed street tiles unavailable · interactive world map active';
    const controls = document.createElement('div');
    controls.className = 'world-map-fallback-controls';
    controls.setAttribute('aria-label', 'Map controls');
    const popup = document.createElement('div');
    popup.className = 'world-map-fallback-popup';
    popup.hidden = true;
    const externalMapLink = document.createElement('a');
    externalMapLink.className = 'world-map-external-link';
    externalMapLink.target = '_blank';
    externalMapLink.rel = 'noopener noreferrer';
    externalMapLink.hidden = true;
    externalMapLink.textContent = 'Open this area in Google Maps ↗';
    container.append(scene, notice, controls, popup, externalMapLink);

    let zoom = 1;
    let translateX = 0;
    let translateY = 0;
    let userLocation = null;
    let current = { events: [], naturalEvents: [], showNaturalEvents: false, services: [], radiusKm: 25 };
    let activePopupItem = null;
    let dragging = null;
    let lastMarkers = [];

    const makeControl = (label, title, action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'world-map-fallback-control';
      button.textContent = label;
      button.title = title;
      button.setAttribute('aria-label', title);
      button.addEventListener('click', action);
      controls.appendChild(button);
      return button;
    };
    makeControl('−', 'Zoom out', () => setZoom(zoom / 1.35));
    makeControl('+', 'Zoom in', () => setZoom(zoom * 1.35));
    makeControl('Fit', 'Fit all visible events and services', () => fitAll());
    makeControl('Reset', 'Reset to the default map view', () => reset());

    function dimensions() {
      const rect = container.getBoundingClientRect();
      return { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
    }
    function clampPan() {
      const { width, height } = dimensions();
      translateX = Math.min(0, Math.max(width * (1 - zoom), translateX));
      translateY = Math.min(0, Math.max(height * (1 - zoom), translateY));
      if (zoom <= 1) { translateX = 0; translateY = 0; }
    }
    function applyView() {
      clampPan();
      scene.style.transformOrigin = '0 0';
      scene.style.transform = `translate(${translateX}px,${translateY}px) scale(${zoom})`;
      scene.style.setProperty('--fb-inv-zoom', String(1 / Math.max(1, zoom)));
    }
    function basePoint(item) {
      return {
        x: ((Number(item.lng ?? item.lon) + 180) / 360) * dimensions().width,
        y: ((90 - Number(item.lat)) / 180) * dimensions().height
      };
    }
    function centerOn(item, desiredZoom = 4.5) {
      if (!hasValidPoint(item)) return false;
      const { width, height } = dimensions();
      const point = basePoint(item);
      zoom = Math.max(1, Math.min(8, desiredZoom));
      translateX = width / 2 - point.x * zoom;
      translateY = height / 2 - point.y * zoom;
      applyView();
      externalMapLink.hidden = false;
      externalMapLink.href = `https://www.google.com/maps/@${Number(item.lat)},${Number(item.lng ?? item.lon)},14z`;
      return true;
    }
    function closePopup() {
      popup.hidden = true;
      popup.replaceChildren();
      activePopupItem = null;
    }
    function openPopup(items, anchor) {
      popup.replaceChildren();
      popup.hidden = false;
      activePopupItem = items[0] || null;
      const heading = document.createElement('strong');
      heading.textContent = items.length > 1 ? `${items.length} situation records in this area` : String(items[0]?.title || items[0]?.name || 'Map location');
      popup.appendChild(heading);
      if (items.length > 1) {
        const help = document.createElement('small');
        help.textContent = 'Select an event to zoom in and inspect its source record.';
        popup.appendChild(help);
        const list = document.createElement('div');
        list.className = 'world-map-fallback-popup-list';
        items.slice(0, 12).forEach((item) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'world-map-fallback-popup-item';
          const name = document.createElement('strong');
          name.textContent = String(item.title || 'Untitled event');
          const meta = document.createElement('small');
          meta.textContent = [item.category, item.severity, item.region].filter(Boolean).join(' · ');
          button.append(name, meta);
          button.addEventListener('click', () => focusEvent(item));
          list.appendChild(button);
        });
        popup.appendChild(list);
      } else if (items.length) {
        const item = items[0];
        const place = document.createElement('span');
        place.textContent = String(item.address || item.region || item.city || 'Location details not supplied');
        popup.appendChild(place);
        const note = document.createElement('small');
        note.textContent = item.is_osm
          ? 'OpenStreetMap community-mapped place. LIFEGRID has not independently verified current availability.'
          : item.verified
            ? 'LIFEGRID-reviewed listing. Contact the provider to confirm current availability.'
            : item.mode === 'live' && !item.is_demo
              ? 'GDACS source event. Follow official local-authority instructions.'
              : 'Source status is not confirmed. Check the original source.';
        popup.appendChild(note);
        const source = item.source_url || item.url;
        if (source && /^https?:\/\//i.test(String(source)) && !isOpenStreetMapElementUrl(source)) {
          const link = document.createElement('a');
          link.href = String(source);
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Open source ↗';
          popup.appendChild(link);
        }
        if (hasValidPoint(item)) {
          const direction = document.createElement('a');
          direction.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${Number(item.lat)},${Number(item.lng ?? item.lon)}`)}`;
          direction.target = '_blank';
          direction.rel = 'noopener noreferrer';
          direction.textContent = 'Get directions ↗';
          popup.appendChild(direction);
        }
      }
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'world-map-fallback-popup-close';
      close.textContent = 'Close';
      close.addEventListener('click', closePopup);
      popup.appendChild(close);
      if (anchor) {
        const rect = container.getBoundingClientRect();
        const popupWidth = Math.min(popup.offsetWidth || 300, rect.width - 24);
        const popupHeight = popup.offsetHeight || 160;
        const x = Math.min(Math.max(12, anchor.x - popupWidth / 2), rect.width - popupWidth - 12);
        const preferredTop = anchor.y > rect.height * 0.58 ? anchor.y - popupHeight - 18 : anchor.y + 18;
        const y = Math.min(Math.max(10, preferredTop), rect.height - popupHeight - 10);
        popup.style.left = `${x}px`;
        popup.style.top = `${y}px`;
        popup.style.bottom = 'auto';
      } else {
        popup.style.left = '12px'; popup.style.top = 'auto'; popup.style.bottom = '54px';
      }
    }
    function markerButton(item, type, color, x, y, count = 0, groupedItems = null) {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = `world-map-marker ${type}-marker${count ? ' world-map-fallback-cluster' : ''}`;
      marker.style.left = `${((Number(item.lng ?? item.lon) + 180) / 360) * 100}%`;
      marker.style.top = `${((90 - Number(item.lat)) / 180) * 100}%`;
      marker.style.setProperty('--marker-color', color);
      marker.textContent = count ? String(count) : (type === 'service' ? ({health:'H',food:'F',shelter:'S',water:'W',support:'+'})[String(item.category || '').toLowerCase()] || '•' : type === 'user' ? 'You' : '•');
      marker.title = count ? `${count} events · select to inspect` : String(item.title || item.name || 'Map location');
      marker.setAttribute('aria-label', marker.title);
      marker.addEventListener('click', (event) => {
        event.stopPropagation();
        const point = basePoint(item);
        openPopup(groupedItems || [item], { x: translateX + point.x * zoom, y: translateY + point.y * zoom });
      });
      markerLayer.appendChild(marker);
      return marker;
    }
    function drawFallbackSearchOverlay() {
      overlaySvg.replaceChildren();
      if (!geo || !userLocation || !hasValidPoint(userLocation)) return;
      const radius = Math.max(0.5, Number(current.radiusKm) || 25);
      const ring = geo.circleRing(userLocation, radius, 72);
      const points = ring.map(([lng, lat]) => `${(((lng + 180) / 360) * 1200).toFixed(2)},${(((90 - lat) / 180) * 600).toFixed(2)}`).join(' ');
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      poly.setAttribute('points', points);
      poly.setAttribute('fill', 'rgba(18, 133, 122, 0.14)');
      poly.setAttribute('stroke', '#0e6f65');
      poly.setAttribute('stroke-width', String(1.5 / Math.max(1, zoom)));
      overlaySvg.appendChild(poly);
    }
    function drawMarkers() {
      markerLayer.replaceChildren();
      lastMarkers = [];
      drawFallbackSearchOverlay();
      const events = current.events.filter(hasValidPoint);
      const services = current.services.filter(hasValidPoint);
      const { width, height } = dimensions();
      const buckets = new Map();
      if (zoom < 2.4 && events.length > 1) {
        events.forEach((item) => {
          const base = basePoint(item);
          const sx = translateX + base.x * zoom, sy = translateY + base.y * zoom;
          const key = `${Math.floor(sx / 54)}:${Math.floor(sy / 54)}`;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(item);
        });
        buckets.forEach((items) => {
          if (items.length < 2) {
            const item = items[0];
            const pos = basePoint(item);
            lastMarkers.push(markerButton(item, 'event', CATEGORY_COLORS[String(item.category || '').toLowerCase()] || '#c45f59', pos.x, pos.y));
            return;
          }
          const avg = items.reduce((acc, item) => {
            const pos = basePoint(item);
            acc.x += pos.x / items.length; acc.y += pos.y / items.length;
            return acc;
          }, { x: 0, y: 0 });
          const lng = (avg.x / width) * 360 - 180;
          const lat = 90 - (avg.y / height) * 180;
          const cluster = { lat, lng, title: `${items.length} event records` };
          lastMarkers.push(markerButton(cluster, 'event', '#bb514b', avg.x, avg.y, items.length, items));
        });
      } else {
        events.forEach((item) => {
          const pos = basePoint(item);
          lastMarkers.push(markerButton(item, 'event', CATEGORY_COLORS[String(item.category || '').toLowerCase()] || '#c45f59', pos.x, pos.y));
        });
      }
      if (current.showNaturalEvents) {
        current.naturalEvents.filter(hasValidPoint).forEach((item) => {
          const pos = basePoint(item);
          lastMarkers.push(markerButton(item, 'natural', CATEGORY_COLORS.natural, pos.x, pos.y));
        });
      }
      services.forEach((item) => {
        const pos = basePoint(item);
        lastMarkers.push(markerButton(item, 'service', CATEGORY_COLORS[String(item.category || '').toLowerCase()] || '#16856f', pos.x, pos.y));
      });
      if (userLocation && hasValidPoint(userLocation)) {
        const user = { ...userLocation, title: 'Selected search centre', city: 'Coordinates held in this browser' };
        const pos = basePoint(user);
        lastMarkers.push(markerButton(user, 'user', '#276dcc', pos.x, pos.y));
      }
      notice.textContent = userLocation
        ? `${services.length} mapped place${services.length === 1 ? '' : 's'} · selected search area · simplified map (not street-level)`
        : `${events.length} live source record${events.length === 1 ? '' : 's'} · simplified world map · select a cluster to inspect events`;
      externalMapLink.hidden = !userLocation;
      if (userLocation) externalMapLink.href = `https://www.google.com/maps/@${Number(userLocation.lat)},${Number(userLocation.lng)},14z`;
    }
    function fitAll() {
      closePopup();
      const extraNatural = current.showNaturalEvents ? current.naturalEvents : [];
      const points = [...current.events, ...extraNatural, ...current.services].filter(hasValidPoint);
      if (!points.length) { reset(); return false; }
      if (points.length === 1) return centerOn(points[0], 4.5);
      const lats = points.map((item) => Number(item.lat));
      const lngs = points.map((item) => Number(item.lng ?? item.lon));
      const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
      const lat = (minLat + maxLat) / 2, lng = (minLng + maxLng) / 2;
      const span = Math.max(maxLat - minLat, (maxLng - minLng) / 2.1, 1);
      const nextZoom = Math.max(1, Math.min(4.8, 75 / span));
      centerOn({ lat, lng }, nextZoom);
      drawMarkers();
      return true;
    }
    function setZoom(value, point) {
      const next = Math.max(1, Math.min(8, Number(value) || 1));
      if (point) {
        const old = zoom;
        const base = basePoint(point);
        const sx = translateX + base.x * old;
        const sy = translateY + base.y * old;
        zoom = next;
        translateX = sx - base.x * zoom;
        translateY = sy - base.y * zoom;
      } else {
        const rect = dimensions();
        const cx = rect.width / 2, cy = rect.height / 2;
        const baseX = (cx - translateX) / zoom, baseY = (cy - translateY) / zoom;
        zoom = next;
        translateX = cx - baseX * zoom;
        translateY = cy - baseY * zoom;
      }
      applyView(); drawMarkers();
    }
    function reset() {
      zoom = 1; translateX = 0; translateY = 0; closePopup();
      externalMapLink.hidden = !userLocation;
      if (userLocation) { centerOn(userLocation, 4.2); drawMarkers(); } else { applyView(); drawMarkers(); }
    }

    scene.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return;
      dragging = { x: event.clientX, y: event.clientY, tx: translateX, ty: translateY, pointerId: event.pointerId };
      scene.setPointerCapture?.(event.pointerId);
      container.classList.add('is-dragging');
    });
    scene.addEventListener('pointermove', (event) => {
      if (!dragging || dragging.pointerId !== event.pointerId) return;
      translateX = dragging.tx + event.clientX - dragging.x;
      translateY = dragging.ty + event.clientY - dragging.y;
      applyView();
    });
    const endDrag = (event) => {
      if (!dragging || (event && dragging.pointerId !== event.pointerId)) return;
      dragging = null; container.classList.remove('is-dragging'); drawMarkers();
    };
    scene.addEventListener('pointerup', endDrag);
    scene.addEventListener('pointercancel', endDrag);
    const onWheel = (event) => {
      if (!container.classList.contains('world-map-static-fallback')) return;
      event.preventDefault();
      setZoom(zoom * (event.deltaY < 0 ? 1.12 : 0.89), { lat: 90 - (((event.clientY - container.getBoundingClientRect().top - translateY) / zoom) / dimensions().height) * 180, lng: (((event.clientX - container.getBoundingClientRect().left - translateX) / zoom) / dimensions().width) * 360 - 180 });
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', applyView);

    function render(events = [], services = [], location = null, radiusKm = 25, extras = {}) {
      current = {
        events: Array.isArray(events) ? events : [],
        naturalEvents: Array.isArray(extras?.naturalEvents) ? extras.naturalEvents : (current.naturalEvents || []),
        showNaturalEvents: typeof extras?.showNaturalEvents === 'boolean' ? extras.showNaturalEvents : Boolean(current.showNaturalEvents),
        services: Array.isArray(services) ? services : [],
        radiusKm
      };
      userLocation = location && hasValidPoint(location) ? location : null;
      closePopup();
      if (userLocation) {
        const radius = Math.max(1, Number(radiusKm) || 25);
        centerOn(userLocation, Math.max(2.2, Math.min(6.5, 6 - Math.log2(radius / 5) * 0.55)));
      } else { zoom = 1; translateX = 0; translateY = 0; applyView(); externalMapLink.hidden = true; }
      drawMarkers();
    }
    function focusEvent(item) {
      if (!hasValidPoint(item)) return false;
      centerOn(item, 5.5); drawMarkers(); openPopup([item], { x: dimensions().width / 2, y: dimensions().height / 2 });
      return true;
    }
    function focusPoint(item) {
      if (!hasValidPoint(item)) return false;
      centerOn(item, 6.5); drawMarkers(); openPopup([item], { x: dimensions().width / 2, y: dimensions().height / 2 });
      return true;
    }
    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { applyView(); drawMarkers(); }) : null;
    resizeObserver?.observe(container);
    drawMarkers();
    return {
      render,
      focusLocation(lat, lng, radius = 25, accuracy = null) {
        if (hasValidPoint({ lat, lng })) render(current.events, current.services, { lat: Number(lat), lng: Number(lng), accuracy }, radius);
      },
      focusPoint,
      focusEvent,
      fitAll,
      flyToRegion(center, desiredZoom = 3) {
        if (!Array.isArray(center) || center.length !== 2) return false;
        const ok = centerOn({ lng: center[0], lat: center[1] }, desiredZoom);
        drawMarkers();
        return ok;
      },
      setSightlines() {},
      setLowBandwidth(enabled) { lowBandwidthMode = Boolean(enabled); },
      setZoom,
      getZoom() { return zoom; },
      reset,
      destroy() {
        window.removeEventListener('resize', applyView);
        container.removeEventListener('wheel', onWheel);
        resizeObserver?.disconnect();
        container.innerHTML = '';
      }
    };
  }

  function mount(container, options = {}) {
    if (!container) throw new Error('A map container is required.');
    container.classList.add('world-map-canvas');
    const maplibre = window.LifegridMapLibre;
    reportStreetMapStatus('checking', 'Loading the interactive map library and map style.');
    if (maplibre) {
      const mounted = mountMapLibre(container, maplibre, options);
      container._lifegridMap = mounted;  // same handle the in-place upgrade path uses
      return mounted;
    }
    const fallback = mountStaticFallback(container, options);
    const originalRender = fallback.render;
    const originalFocus = fallback.focusLocation;
    const originalFocusPoint = fallback.focusPoint;
    const originalFocusEvent = fallback.focusEvent;
    const originalFitAll = fallback.fitAll;
    const originalSetZoom = fallback.setZoom;
    const originalReset = fallback.reset;
    const originalGetZoom = fallback.getZoom;
    const originalDestroy = fallback.destroy;
    mapReady.then((lib) => {
      if (!lib || fallback._destroyed) {
        if (!lib) reportStreetMapStatus('degraded', 'The interactive street-map library could not be loaded. LIFEGRID is showing its interactive simplified map instead.');
        return;
      }
      // If the MapLibre module arrives after the fallback was shown, tear down fallback listeners cleanly and upgrade in-place.
      const savedEvents = fallback._events || [];
      const savedServices = fallback._services || [];
      const savedLocation = fallback._location || null;
      const savedRadius = fallback._radius || 25;
      const savedExtras = fallback._extras || {};
      originalDestroy();
      container.classList.remove('world-map-static-fallback', 'is-dragging');
      const replacement = mountMapLibre(container, lib, options);
      replacement.render(savedEvents, savedServices, savedLocation, savedRadius, savedExtras);
      container._lifegridMap = replacement;
    }).catch(() => {});
    fallback.render = (events, services, location, radius, extras) => {
      fallback._events = events; fallback._services = services; fallback._location = location; fallback._radius = radius; fallback._extras = extras;
      originalRender(events, services, location, radius, extras);
      if (container._lifegridMap) container._lifegridMap.render(events, services, location, radius, extras);
    };
    fallback.focusLocation = (lat, lng, radius, accuracy) => {
      fallback._location = { lat: Number(lat), lng: Number(lng), accuracy: accuracy ?? fallback._location?.accuracy ?? null }; fallback._radius = radius;
      originalFocus(lat, lng, radius, accuracy);
      if (container._lifegridMap) container._lifegridMap.focusLocation(lat, lng, radius, accuracy);
    };
    fallback.focusPoint = (item) => container._lifegridMap?.focusPoint ? container._lifegridMap.focusPoint(item) : originalFocusPoint(item);
    fallback.focusEvent = (item) => container._lifegridMap?.focusEvent ? container._lifegridMap.focusEvent(item) : originalFocusEvent(item);
    fallback.fitAll = () => container._lifegridMap?.fitAll ? container._lifegridMap.fitAll() : originalFitAll();
    fallback.flyToRegion = (center, z) => container._lifegridMap?.flyToRegion ? container._lifegridMap.flyToRegion(center, z) : false;
    fallback.setSightlines = (lines) => {
      fallback._extras = { ...(fallback._extras || {}), sightlines: lines };
      container._lifegridMap?.setSightlines?.(lines);
    };
    fallback.setLowBandwidth = (enabled) => {
      lowBandwidthMode = Boolean(enabled);
      container._lifegridMap?.setLowBandwidth?.(enabled);
    };
    fallback.setZoom = (zoom, point) => container._lifegridMap?.setZoom ? container._lifegridMap.setZoom(zoom, point) : originalSetZoom(zoom, point);
    fallback.reset = () => container._lifegridMap?.reset ? container._lifegridMap.reset() : originalReset();
    fallback.getZoom = () => container._lifegridMap?.getZoom ? container._lifegridMap.getZoom() : originalGetZoom();
    fallback.destroy = () => { fallback._destroyed = true; originalDestroy(); if (container._lifegridMap) container._lifegridMap.destroy(); };
    return fallback;
  }

  window.LifegridWorldMap = { mount };
})();
