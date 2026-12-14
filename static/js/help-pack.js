/*
 * LIFEGRID Safety Pack
 * ---------------------------------------------------------------------------
 * Builds a private, offline-readable emergency card from (a) a household plan
 * the user types in this browser and (b) the nearby help and alerts that LIFEGRID
 * has already loaded. Nothing here talks to a server.
 *
 * Design rules
 *  - Every value that reaches the generated HTML is escaped; the output contains no scripts.
 *  - Trust labels travel with each record (reviewed / community-mapped / unconfirmed).
 *  - The file states when it was generated, because help and hazards change.
 *  - Pure functions only, so the same code runs in the browser and in Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LifegridHelpPack = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PLAN_VERSION = 1;

  /* Emergency numbers. These are widely published public numbers; the pack always tells
     the reader to confirm locally because numbers and coverage can change. */
  const EMERGENCY_NUMBERS = {
    IN: { name: 'India', numbers: [
      { number: '112', label: 'National emergency number (police, fire, ambulance)' },
      { number: '108', label: 'Ambulance (state-run service in many states)' },
      { number: '100', label: 'Police' },
      { number: '101', label: 'Fire' },
      { number: '102', label: 'Ambulance for pregnancy and infant care (many states)' },
      { number: '1070', label: 'State disaster control room (most states)' },
      { number: '1078', label: 'National disaster management helpline' },
      { number: '181', label: 'Women helpline' },
      { number: '1098', label: 'Childline' }
    ] },
    US: { name: 'United States', numbers: [{ number: '911', label: 'Police, fire, ambulance' }] },
    CA: { name: 'Canada', numbers: [{ number: '911', label: 'Police, fire, ambulance' }] },
    GB: { name: 'United Kingdom', numbers: [{ number: '999', label: 'Police, fire, ambulance' }, { number: '112', label: 'Also connects to emergency services' }] },
    EU: { name: 'European Union', numbers: [{ number: '112', label: 'Single European emergency number' }] },
    AU: { name: 'Australia', numbers: [{ number: '000', label: 'Police, fire, ambulance' }, { number: '112', label: 'Works from mobile phones' }] },
    JP: { name: 'Japan', numbers: [{ number: '110', label: 'Police' }, { number: '119', label: 'Fire and ambulance' }] },
    OTHER: { name: 'Other / not listed', numbers: [{ number: '112', label: 'Works on many mobile networks worldwide. Look up your local number in advance.' }] }
  };

  const CHECKLIST = [
    { id: 'water', title: 'Drinking water', hint: 'At least 3 days of water, about 3 litres per person per day.' },
    { id: 'food', title: 'Non-perishable food', hint: 'Enough for 3 days, plus a manual opener if needed.' },
    { id: 'firstaid', title: 'First-aid kit', hint: 'Check it twice a year and replace used or expired items.' },
    { id: 'medicines', title: 'Regular medicines', hint: 'A week of essential prescriptions, with the dose written down.' },
    { id: 'light', title: 'Torch and spare batteries', hint: 'Keep it where you can find it in the dark.' },
    { id: 'power', title: 'Charged power bank and charging cable', hint: 'Keep your phone above half charge when alerts are active.' },
    { id: 'documents', title: 'Copies of key documents', hint: 'ID, insurance and medical papers in a waterproof pouch.' },
    { id: 'cash', title: 'Some cash in small notes', hint: 'Cards and UPI can fail when power or networks are down.' },
    { id: 'radio', title: 'Battery or hand-crank radio', hint: 'Official updates still reach you if the internet is down.' },
    { id: 'meetpoint', title: 'Household meeting point agreed', hint: 'One place near home and one outside your neighbourhood.' },
    { id: 'contactshared', title: 'Out-of-area contact told about this plan', hint: 'Distant contacts are often easier to reach than local ones.' },
    { id: 'routes', title: 'Two ways out of your area known', hint: 'Walk or drive them once, if it is safe to do so.' }
  ];

  const SEVERITY_RANK = { red: 3, orange: 2, yellow: 1, green: 0 };
  const CATEGORY_LABELS = { health: 'Health', food: 'Food', shelter: 'Shelter', water: 'Drinking water', support: 'Community support' };
  const CATEGORY_ORDER = ['health', 'shelter', 'water', 'food', 'support'];

  /* ---------- small helpers ---------- */
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"'`]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]));
  }
  function cleanText(value, max) {
    return String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function cleanMultiline(value, max) {
    return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, max).trim();
  }
  function cleanPhone(value) {
    return String(value ?? '').replace(/[^0-9+()\-\s]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  }
  /* A phone number is dialable only when, once stripped, it looks like one. */
  function dialable(value) {
    const stripped = String(value ?? '').replace(/[^\d+]/g, '');
    return /^\+?\d{3,15}$/.test(stripped) ? stripped : '';
  }
  function validPoint(lat, lng) {
    if (lat === null || lat === undefined || lng === null || lng === undefined || String(lat).trim() === '' || String(lng).trim() === '') return false;
    const a = Number(lat), b = Number(lng);
    return Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180;
  }
  function distanceKm(from, to) {
    const rad = (d) => d * Math.PI / 180;
    const dLat = rad(Number(to.lat) - Number(from.lat));
    const dLng = rad(Number(to.lng) - Number(from.lng));
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(Number(from.lat))) * Math.cos(rad(Number(to.lat))) * Math.sin(dLng / 2) ** 2;
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function formatDistance(km) {
    if (!Number.isFinite(km)) return '';
    return km < 1 ? `${Math.max(50, Math.round(km * 10) * 100)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  }

  /* ---------- plan ---------- */
  function emptyPlan(region) {
    return { version: PLAN_VERSION, region: EMERGENCY_NUMBERS[region] ? region : 'IN', household: 1, meeting: '', meetingBackup: '',
      contacts: [{ name: '', phone: '' }, { name: '', phone: '' }], notes: '', checklist: {} };
  }

  /* Accepts anything (including corrupted storage) and returns a safe, bounded plan. */
  function sanitisePlan(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const plan = emptyPlan(String(input.region || '').toUpperCase());
    const household = Math.round(Number(input.household));
    plan.household = Number.isFinite(household) ? Math.min(30, Math.max(1, household)) : 1;
    plan.meeting = cleanText(input.meeting, 140);
    plan.meetingBackup = cleanText(input.meetingBackup, 140);
    const contacts = Array.isArray(input.contacts) ? input.contacts.slice(0, 3) : [];
    plan.contacts = [0, 1].map((index) => ({ name: cleanText(contacts[index]?.name, 60), phone: cleanPhone(contacts[index]?.phone) }));
    if (contacts[2]) plan.contacts.push({ name: cleanText(contacts[2].name, 60), phone: cleanPhone(contacts[2].phone) });
    plan.notes = cleanMultiline(input.notes, 600);
    const known = new Set(CHECKLIST.map((item) => item.id));
    const checklist = input.checklist && typeof input.checklist === 'object' ? input.checklist : {};
    Object.keys(checklist).forEach((id) => { if (known.has(id) && checklist[id] === true) plan.checklist[id] = true; });
    return plan;
  }

  function readiness(plan) {
    const safe = sanitisePlan(plan);
    // Two extra points: a meeting point is written down, and at least one dialable contact is filled in.
    const hasContact = safe.contacts.some((contact) => contact.name && dialable(contact.phone));
    const total = CHECKLIST.length + 2;
    const done = CHECKLIST.filter((item) => safe.checklist[item.id]).length + (safe.meeting ? 1 : 0) + (hasContact ? 1 : 0);
    const percent = Math.round((done / total) * 100);
    const label = percent >= 80 ? 'Well prepared' : percent >= 50 ? 'Good start' : percent >= 20 ? 'Getting started' : 'Not started';
    return { done, total, percent, label };
  }

  /* ---------- selecting what goes into the pack ---------- */
  function trustLabel(item) {
    if (item.is_osm || /openstreetmap/i.test(String(item.source || ''))) return 'Community-mapped (OpenStreetMap), not verified';
    if (item.saved_kind === 'official') return 'Official source listing, availability not confirmed';
    if (item.verified) return 'Reviewed by LIFEGRID moderators';
    return 'Listing not independently verified';
  }

  function pickServices(services, origin, options) {
    const opts = Object.assign({ perCategory: 3, maxKm: 50, savedIds: [] }, options || {});
    const saved = new Set((opts.savedIds || []).map(String));
    const hasOrigin = origin && validPoint(origin.lat, origin.lng);
    const seen = new Set();
    const rows = [];
    (Array.isArray(services) ? services : []).forEach((item) => {
      if (!item || !item.name) return;
      const key = String(item.id || `${item.name}|${item.lat}|${item.lng}`);
      if (seen.has(key)) return;
      seen.add(key);
      const hasPoint = validPoint(item.lat, item.lng);
      const km = hasOrigin && hasPoint ? distanceKm(origin, item) : null;
      const isSaved = saved.has(String(item.id));
      const inRange = hasOrigin && km !== null && km <= opts.maxKm;
      if (!inRange && !isSaved) return;  // without a search area, only the user's saved places qualify
      const category = CATEGORY_LABELS[item.category] ? item.category : 'support';
      rows.push({ name: cleanText(item.name, 120), category, km, saved: isSaved,
        address: cleanText(item.address || item.city || '', 140),
        phone: cleanPhone(item.phone), hours: cleanText(item.availability || '', 120), trust: trustLabel(item) });
    });
    const grouped = {};
    CATEGORY_ORDER.forEach((category) => {
      const byDistance = (a, b) => (a.km ?? Infinity) - (b.km ?? Infinity);
      const inCategory = rows.filter((row) => row.category === category);
      const savedRows = inCategory.filter((row) => row.saved).sort(byDistance);
      const nearest = inCategory.filter((row) => !row.saved).sort(byDistance);
      // Saved places always make the pack; the nearest others fill the remaining slots.
      const picked = savedRows.concat(nearest).slice(0, Math.max(opts.perCategory, savedRows.length));
      if (picked.length) grouped[category] = picked.sort(byDistance);
    });
    return grouped;
  }

  function pickAlerts(alerts, origin, options) {
    const opts = Object.assign({ maxKm: 500, limit: 8 }, options || {});
    if (!origin || !validPoint(origin.lat, origin.lng)) return [];
    return (Array.isArray(alerts) ? alerts : [])
      .filter((item) => item && validPoint(item.lat, item.lng ?? item.lon))
      .map((item) => ({ item, km: distanceKm(origin, { lat: item.lat, lng: item.lng ?? item.lon }) }))
      .filter((entry) => entry.km <= opts.maxKm)
      .sort((a, b) => ((SEVERITY_RANK[String(b.item.severity || '').toLowerCase()] ?? 0) - (SEVERITY_RANK[String(a.item.severity || '').toLowerCase()] ?? 0)) || (a.km - b.km))
      .slice(0, opts.limit)
      .map(({ item, km }) => ({ title: cleanText(item.title, 160), region: cleanText(item.region, 120), category: cleanText(item.category, 40),
        severity: cleanText(item.severity, 40), time: cleanText(item.time, 60), source: cleanText(item.source, 120), km }));
  }

  function buildModel(input) {
    const data = input || {};
    const plan = sanitisePlan(data.plan);
    const origin = data.origin && validPoint(data.origin.lat, data.origin.lng)
      ? { lat: Math.round(Number(data.origin.lat) * 100) / 100, lng: Math.round(Number(data.origin.lng) * 100) / 100 } : null;
    // The origin is rounded to about 1 km so that the saved file does not pin a home address.
    const exactOrigin = data.origin && validPoint(data.origin.lat, data.origin.lng) ? { lat: Number(data.origin.lat), lng: Number(data.origin.lng) } : null;
    return {
      generatedAt: data.generatedAt || new Date().toISOString(),
      locale: data.locale || 'en',
      plan, readiness: readiness(plan),
      area: cleanText(data.areaLabel, 120) || (origin ? 'Your selected area' : ''),
      origin, radiusKm: Number(data.radiusKm) || 25,
      services: pickServices(data.services, exactOrigin, { savedIds: data.savedIds, maxKm: Number(data.radiusKm) || 25 }),
      alerts: pickAlerts(data.alerts, exactOrigin, { maxKm: Number(data.alertRadiusKm) || 500 }),
      numbers: EMERGENCY_NUMBERS[plan.region] || EMERGENCY_NUMBERS.OTHER
    };
  }

  /* ---------- offline HTML ---------- */
  const PACK_CSS = `
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#eef3f1;color:#10222f;font:16px/1.55 system-ui,-apple-system,'Segoe UI','Noto Sans','Noto Sans Devanagari','Noto Sans Oriya','Noto Sans Bengali',sans-serif}
main{max-width:820px;margin:0 auto;padding:20px 18px 40px}
header.pk{background:#08172a;color:#fff;padding:22px 24px;border-radius:12px}
header.pk h1{margin:0 0 4px;font-size:26px;letter-spacing:.02em}header.pk p{margin:0;color:#b9cdd6;font-size:14px}
.stamp{margin-top:10px;font-size:13px;color:#8fe4d0}
section.pk{background:#fff;border:1px solid #d6e3df;border-radius:10px;padding:16px 18px;margin-top:14px;break-inside:avoid}
h2{font-size:18px;margin:0 0 10px;color:#0d3b4a}h3{font-size:15px;margin:14px 0 6px;color:#18505e}
.sos{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
.sos a,.sos div{display:flex;align-items:baseline;gap:10px;padding:10px 12px;border:2px solid #0d3b4a;border-radius:8px;text-decoration:none;color:#10222f}
.sos b{font-size:24px;line-height:1;color:#b3261e;min-width:56px}.sos span{font-size:13px}
dl{display:grid;grid-template-columns:150px 1fr;gap:6px 14px;margin:0}dt{font-weight:700;color:#41606b}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.item{padding:9px 0;border-top:1px solid #e4ecea}.item:first-of-type{border-top:0}
.item strong{display:block}.item small{display:block;color:#51707a}.tag{display:inline-block;font-size:12px;padding:1px 8px;border-radius:99px;background:#fff4dc;color:#7a4e00;margin-top:3px}
.ok{background:#e0f4ea;color:#17684f}
ul.check{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:1fr 1fr;gap:6px 18px}
ul.check li{display:flex;gap:8px;align-items:flex-start;font-size:14px}ul.check .box{font-size:18px;line-height:1.1}
.note{font-size:13px;color:#51707a}.warn{background:#fff7e6;border:1px solid #f0d9a4;color:#5f4300;border-radius:8px;padding:10px 12px;font-size:13px;margin-top:14px}
footer.pk{margin-top:16px;font-size:12px;color:#51707a}
@media(max-width:560px){dl{grid-template-columns:1fr}ul.check{grid-template-columns:1fr}}
@media print{body{background:#fff}main{padding:0}header.pk{border-radius:0}section.pk{border-radius:0;box-shadow:none}.sos a{color:#000}a{color:inherit}}`;

  function renderHtml(model) {
    const m = model;
    const when = new Date(m.generatedAt);
    const stamp = Number.isNaN(when.getTime()) ? m.generatedAt : when.toUTCString();
    const lines = [];
    const push = (text) => lines.push(text);

    push('<!doctype html><html lang="en"><head><meta charset="utf-8">');
    push('<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">');
    push(`<title>LIFEGRID Safety Pack</title><style>${PACK_CSS}</style></head><body><main>`);
    push(`<header class="pk"><h1>LIFEGRID Safety Pack</h1><p>Your household plan and nearby help, saved so it works without internet.</p><div class="stamp">Generated ${escapeHtml(stamp)}${m.area ? ` · Area: ${escapeHtml(m.area)}${m.origin ? ` (about ${escapeHtml(m.origin.lat.toFixed(2))}, ${escapeHtml(m.origin.lng.toFixed(2))})` : ''}` : ''}</div></header>`);

    // 1. Emergency numbers
    push(`<section class="pk"><h2>Emergency numbers · ${escapeHtml(m.numbers.name)}</h2><div class="sos">`);
    m.numbers.numbers.forEach((entry) => {
      const dial = dialable(entry.number);
      const inner = `<b>${escapeHtml(entry.number)}</b><span>${escapeHtml(entry.label)}</span>`;
      push(dial ? `<a href="tel:${escapeHtml(dial)}">${inner}</a>` : `<div>${inner}</div>`);
    });
    push('</div><p class="note">Numbers and coverage can change. Confirm them with your local authority, and call the official number first in any emergency.</p></section>');

    // 2. Household plan
    const p = m.plan;
    push('<section class="pk"><h2>Household plan</h2><dl>');
    push(`<dt>People in household</dt><dd>${escapeHtml(p.household)}</dd>`);
    push(`<dt>Meeting point</dt><dd>${escapeHtml(p.meeting || 'Not set')}</dd>`);
    push(`<dt>Backup meeting point</dt><dd>${escapeHtml(p.meetingBackup || 'Not set')}</dd>`);
    p.contacts.forEach((contact, index) => {
      if (!contact.name && !contact.phone) return;
      const dial = dialable(contact.phone);
      const phone = dial ? `<a href="tel:${escapeHtml(dial)}">${escapeHtml(contact.phone)}</a>` : escapeHtml(contact.phone);
      push(`<dt>Contact ${index + 1}</dt><dd>${escapeHtml(contact.name || 'Name not set')}${contact.phone ? ` · ${phone}` : ''}</dd>`);
    });
    if (p.notes) push(`<dt>Important notes</dt><dd>${escapeHtml(p.notes)}</dd>`);
    push('</dl></section>');

    // 3. Nearby help
    push('<section class="pk"><h2>Nearby help</h2>');
    const categories = Object.keys(m.services);
    if (!categories.length) {
      push(`<p class="note">${m.origin ? 'No mapped services were loaded for this area when the pack was made.' : 'No search area was chosen, so no nearby services are listed. Choose a city or location in Find Help, then rebuild this pack.'}</p>`);
    }
    categories.forEach((category) => {
      push(`<h3>${escapeHtml(CATEGORY_LABELS[category])}</h3>`);
      m.services[category].forEach((row) => {
        const dial = dialable(row.phone);
        push(`<div class="item"><strong>${escapeHtml(row.name)}${row.saved ? ' ★' : ''}</strong>`
          + `<small>${row.km !== null ? `About ${escapeHtml(formatDistance(row.km))} in a straight line` : 'Distance unknown'}${row.address ? ` · ${escapeHtml(row.address)}` : ''}</small>`
          + (row.phone ? `<small>${dial ? `<a href="tel:${escapeHtml(dial)}">${escapeHtml(row.phone)}</a>` : escapeHtml(row.phone)}</small>` : '')
          + (row.hours ? `<small>${escapeHtml(row.hours)}</small>` : '')
          + `<span class="tag${/reviewed/i.test(row.trust) ? ' ok' : ''}">${escapeHtml(row.trust)}</span></div>`);
      });
    });
    push('<p class="note">Distances are straight-line estimates, not travel time. Mapped places may be closed, full or moved. Call before you travel when you can.</p></section>');

    // 4. Alerts
    push(`<section class="pk"><h2>Alerts near you when this was made</h2>`);
    if (!m.alerts.length) {
      push('<p class="note">No loaded alert had coordinates within range, or no area was chosen. This is not a statement that there is no hazard. Check your official local alert channel.</p>');
    }
    m.alerts.forEach((alert) => {
      push(`<div class="item"><strong>${escapeHtml(alert.title)}</strong><small>${escapeHtml([alert.category, alert.severity, alert.region].filter(Boolean).join(' · '))}</small>`
        + `<small>About ${escapeHtml(formatDistance(alert.km))} away${alert.time ? ` · ${escapeHtml(alert.time)}` : ''}${alert.source ? ` · Source: ${escapeHtml(alert.source)}` : ''}</small></div>`);
    });
    push('<p class="note">Alerts are a snapshot and go out of date quickly. Treat the time above as the last time they were checked.</p></section>');

    // 5. Checklist
    push(`<section class="pk"><h2>Readiness checklist · ${escapeHtml(m.readiness.percent)}% (${escapeHtml(m.readiness.label)})</h2><ul class="check">`);
    CHECKLIST.forEach((item) => {
      const done = Boolean(p.checklist[item.id]);
      push(`<li><span class="box" aria-hidden="true">${done ? '☑' : '☐'}</span><span><b>${escapeHtml(item.title)}</b>${done ? ' (done)' : ''}<br><span class="note">${escapeHtml(item.hint)}</span></span></li>`);
    });
    push('</ul></section>');

    push('<div class="warn"><b>Keep this file private.</b> It contains the contacts and notes you entered. LIFEGRID did not send them anywhere. LIFEGRID is an information service: it does not dispatch responders and cannot confirm that any service is open or available.</div>');
    push('<footer class="pk">LIFEGRID Safety Pack · Map data © OpenStreetMap contributors where marked · Alert data from the sources named above.</footer>');
    push('</main></body></html>');
    return lines.join('');
  }

  return { PLAN_VERSION, EMERGENCY_NUMBERS, CHECKLIST, CATEGORY_LABELS, escapeHtml, sanitisePlan, emptyPlan, readiness, pickServices, pickAlerts,
    buildModel, renderHtml, distanceKm, formatDistance, dialable, validPoint };
});
