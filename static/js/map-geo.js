/*
 * LIFEGRID map geometry helpers.
 * Pure functions (no DOM, no network) shared by the map renderer, the service
 * cards and the Node unit tests.
 *
 * Accuracy notes
 *  - Circles are geodesic: every vertex is computed with the spherical destination
 *    formula, so a "25 km" search ring is 25 km at any latitude. (A pixel or
 *    lat/lng-degree circle would be visibly wrong away from the equator.)
 *  - Distances use the haversine formula on the WGS-84 mean radius. They are
 *    straight-line distances, not travel distances, and the UI says so.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LifegridGeo = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const EARTH_RADIUS_KM = 6371.0088;
  const rad = (deg) => deg * Math.PI / 180;
  const deg = (r) => r * 180 / Math.PI;
  const normaliseLng = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;

  function isPoint(p) {
    if (!p) return false;
    const lat = p.lat, lng = p.lng ?? p.lon;
    if (lat === null || lat === undefined || lng === null || lng === undefined || lat === '' || lng === '') return false;
    const a = Number(lat), b = Number(lng);
    return Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180;
  }
  const lngOf = (p) => Number(p.lng ?? p.lon);

  function distanceKm(from, to) {
    const dLat = rad(Number(to.lat) - Number(from.lat));
    const dLng = rad(lngOf(to) - lngOf(from));
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(Number(from.lat))) * Math.cos(rad(Number(to.lat))) * Math.sin(dLng / 2) ** 2;
    return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* Point reached by travelling distanceKm from `from` along an initial bearing. */
  function destination(from, bearingDeg, distanceKmValue) {
    const delta = distanceKmValue / EARTH_RADIUS_KM;
    const theta = rad(bearingDeg);
    const phi1 = rad(Number(from.lat));
    const lambda1 = rad(lngOf(from));
    const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta));
    const lambda2 = lambda1 + Math.atan2(Math.sin(theta) * Math.sin(delta) * Math.cos(phi1), Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2));
    return { lat: deg(phi2), lng: normaliseLng(deg(lambda2)) };
  }

  /* Closed GeoJSON ring [lng, lat] for a geodesic circle (longitudes in [-180, 180]). */
  function circleRing(center, radiusKm, steps) {
    const n = Math.max(24, Math.min(360, Math.round(steps || 96)));
    const ring = [];
    for (let i = 0; i < n; i += 1) {
      const point = destination(center, (i * 360) / n, radiusKm);
      ring.push([point.lng, point.lat]);
    }
    ring.push(ring[0]);
    return ring;
  }

  /* Unwrap ring longitudes relative to centre so MapLibre polygons render cleanly across ±180°. */
  function unwrapRing(center, ring) {
    const base = lngOf(center);
    return ring.map(([x, y]) => [base + normaliseLng(x - base), y]);
  }

  function circleFeature(center, radiusKm, properties, unwrap) {
    const ring = circleRing(center, radiusKm);
    return {
      type: 'Feature',
      properties: properties || {},
      geometry: { type: 'Polygon', coordinates: [unwrap ? unwrapRing(center, ring) : ring] }
    };
  }

  /* Bounding box [[west, south], [east, north]] that contains the geodesic circle at any latitude. */
  function circleBounds(center, radiusKm) {
    const ring = circleRing(center, radiusKm, 120);
    const base = lngOf(center);
    let minLat = 90, maxLat = -90, minLng = Infinity, maxLng = -Infinity;
    ring.forEach(([x, y]) => {
      const unwrapped = base + normaliseLng(x - base);
      if (y < minLat) minLat = y;
      if (y > maxLat) maxLat = y;
      if (unwrapped < minLng) minLng = unwrapped;
      if (unwrapped > maxLng) maxLng = unwrapped;
    });
    if (distanceKm(center, { lat: 90, lng: 0 }) <= radiusKm) { maxLat = 90; minLng = -180; maxLng = 180; }
    if (distanceKm(center, { lat: -90, lng: 0 }) <= radiusKm) { minLat = -90; minLng = -180; maxLng = 180; }
    return [[minLng, Math.max(-90, minLat)], [maxLng, Math.min(90, maxLat)]];
  }

  /* Antimeridian-safe geographic centroid for clustered markers. */
  function clusterCenter(items) {
    const valid = (Array.isArray(items) ? items : []).filter(isPoint);
    if (!valid.length) return null;
    const base = lngOf(valid[0]);
    let latSum = 0;
    let lngSum = 0;
    valid.forEach((item) => {
      latSum += Number(item.lat);
      lngSum += base + normaliseLng(lngOf(item) - base);
    });
    return { lat: latSum / valid.length, lng: normaliseLng(lngSum / valid.length) };
  }

  /* Antimeridian-aware bounding box test for viewport culling. */
  function withinBounds(point, box) {
    if (!isPoint(point) || !box) return false;
    const lat = Number(point.lat);
    if (lat < box.s || lat > box.n) return false;
    if (box.e - box.w >= 360) return true;
    const lng = lngOf(point);
    return (lng >= box.w && lng <= box.e)
      || (lng - 360 >= box.w && lng - 360 <= box.e)
      || (lng + 360 >= box.w && lng + 360 <= box.e);
  }

  /* Distance rings that make sense for the chosen search radius (km). */
  function ringRadii(radiusKm) {
    const nice = [1, 2, 5, 10, 25, 50, 100, 250, 500];
    const inside = nice.filter((value) => value < radiusKm * 0.999 && value >= radiusKm / 12);
    return inside.slice(-3);
  }

  function bearing(from, to) {
    const phi1 = rad(Number(from.lat)), phi2 = rad(Number(to.lat));
    const dLambda = rad(lngOf(to) - lngOf(from));
    const y = Math.sin(dLambda) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function compass(bearingDeg) { return COMPASS[Math.round(((bearingDeg % 360) + 360) % 360 / 45) % 8]; }

  function formatKm(km) {
    if (!Number.isFinite(km)) return '';
    if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  }
  /* "1.2 km NE" — what a person needs to head the right way. Empty when too close to tell. */
  function describeOffset(from, to) {
    if (!isPoint(from) || !isPoint(to)) return '';
    const km = distanceKm(from, to);
    return km < 0.03 ? 'at your location' : `${formatKm(km)} ${compass(bearing(from, to))}`;
  }

  function pathDistanceKm(points) {
    const valid = (Array.isArray(points) ? points : []).filter(isPoint);
    let total = 0;
    for (let i = 1; i < valid.length; i += 1) total += distanceKm(valid[i - 1], valid[i]);
    return total;
  }

  function formatWalkTime(km, speedKmh = 4.5) {
    if (!Number.isFinite(km) || km <= 0) return '';
    const mins = Math.max(1, Math.round((km / speedKmh) * 60));
    if (mins < 60) return `~${mins} min straight-line walk`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `~${hours} hr ${rem} min straight-line walk` : `~${hours} hr straight-line walk`;
  }

  function roundCoords(point, decimals = 2) {
    if (!isPoint(point)) return null;
    const factor = 10 ** Math.max(0, Math.min(4, Math.round(decimals)));
    const lat = Math.round(Number(point.lat) * factor) / factor;
    let lng = Math.round(normaliseLng(lngOf(point)) * factor) / factor;
    if (lng === -180) lng = 180;
    return {
      lat: Object.is(lat, -0) ? 0 : lat,
      lng: Object.is(lng, -0) ? 0 : lng
    };
  }

  function nearestByCategory(origin, items, categories) {
    if (!isPoint(origin)) return {};
    const list = (Array.isArray(items) ? items : []).filter(isPoint);
    const wanted = Array.isArray(categories) && categories.length
      ? categories
      : ['health', 'water', 'food', 'shelter', 'support'];
    const result = {};
    wanted.forEach((category) => {
      let best = null;
      let bestKm = Infinity;
      list.forEach((item) => {
        if (String(item.category || '').toLowerCase() !== category) return;
        const km = distanceKm(origin, item);
        if (km < bestKm) { bestKm = km; best = item; }
      });
      if (best) {
        const b = bearing(origin, best);
        result[category] = {
          item: best,
          distanceKm: bestKm,
          bearingDeg: b,
          compass: compass(b),
          offsetText: describeOffset(origin, best)
        };
      }
    });
    return result;
  }

  /* ---------- duplicate handling for community-mapped data ---------- */
  function normaliseName(name) {
    return String(name || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  function richness(item) {
    return (item.name && !/name not mapped/i.test(item.name) ? 4 : 0) + (item.phone ? 2 : 0) + (item.website ? 1 : 0)
      + (item.availability && !/not mapped/i.test(item.availability) ? 1 : 0) + (item.address && item.address !== item.city ? 1 : 0);
  }
  /*
   * OpenStreetMap often maps one place twice (a building outline and a point inside it).
   * Treat two records as the same place when they share a category and a normalised name
   * (or both are unnamed) and lie within `thresholdM` metres; keep the more complete one.
   * Different names are never merged, so two real clinics in one building stay separate.
   */
  function dedupeServices(items, thresholdM) {
    const limitKm = (thresholdM || 40) / 1000;
    const kept = [];
    (Array.isArray(items) ? items : []).forEach((item) => {
      if (!isPoint(item)) { kept.push(item); return; }
      const name = normaliseName(item.name);
      const unnamed = !name || /name not mapped/.test(name);
      const twinIndex = kept.findIndex((other) => {
        if (!isPoint(other) || other.category !== item.category) return false;
        const otherName = normaliseName(other.name);
        const otherUnnamed = !otherName || /name not mapped/.test(otherName);
        if (unnamed !== otherUnnamed || (!unnamed && name !== otherName)) return false;
        return distanceKm(item, other) <= limitKm;
      });
      if (twinIndex === -1) kept.push(item);
      else if (richness(item) > richness(kept[twinIndex])) kept[twinIndex] = item;
    });
    return kept;
  }

  /* ---------- severity and event codes (GDACS vocabulary) ---------- */
  const SEVERITY_COLOURS = { red: '#c62828', orange: '#e65100', yellow: '#b58900', green: '#2e7d32' };
  const SEVERITY_RADIUS_PX = { red: 30, orange: 23, yellow: 18, green: 15 };
  function severityKey(value) {
    const text = String(value || '').toLowerCase();
    return ['red', 'orange', 'yellow', 'green'].find((key) => text.includes(key)) || 'other';
  }
  function severityColour(value) { return SEVERITY_COLOURS[severityKey(value)] || '#5f7480'; }
  function severityRadius(value) { return SEVERITY_RADIUS_PX[severityKey(value)] || 12; }
  const SEVERITY_ORDER = ['red', 'orange', 'yellow', 'green', 'other'];
  /* Colour of the most severe record in a group, so a cluster never hides a red alert. */
  function worstSeverityColour(items) {
    const keys = (items || []).map((item) => severityKey(item && item.severity));
    const worst = SEVERITY_ORDER.find((key) => keys.includes(key)) || 'other';
    return SEVERITY_COLOURS[worst] || '#5f7480';
  }
  const EVENT_CODES = { earthquake: 'EQ', cyclone: 'TC', flood: 'FL', wildfire: 'WF', volcano: 'VO', drought: 'DR', landslide: 'LS', storm: 'ST' };
  function eventCode(category) { return EVENT_CODES[String(category || '').toLowerCase()] || '•'; }

  /* Pixel-grid clustering with stable results: used for dense service pins. */
  function gridClusters(points, project, cellPx) {
    const buckets = new Map();
    points.forEach((item) => {
      const p = project(item);
      const key = `${Math.floor(p.x / cellPx)}:${Math.floor(p.y / cellPx)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(item);
    });
    return [...buckets.values()];
  }

  return {
    EARTH_RADIUS_KM, isPoint, distanceKm, destination, circleRing, unwrapRing, circleFeature, circleBounds,
    clusterCenter, withinBounds, ringRadii, bearing, compass, formatKm, describeOffset, pathDistanceKm,
    formatWalkTime, roundCoords, nearestByCategory, dedupeServices, normaliseName, severityKey, severityColour,
    severityRadius, worstSeverityColour, eventCode, gridClusters
  };
});
