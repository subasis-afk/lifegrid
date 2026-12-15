// Unit tests for static/js/help-pack.js. Run with: node tests/safety_pack.test.js
const assert = require('node:assert/strict');
const path = require('node:path');
const pack = require(path.join(__dirname, '..', 'static', 'js', 'help-pack.js'));

const XSS = '<img src=x onerror=alert(1)>"\'`';
let passed = 0;
function test(name, fn) { try { fn(); passed += 1; } catch (error) { console.error(`FAIL: ${name}\n`, error); process.exitCode = 1; } }

test('sanitisePlan survives garbage and bounds every field', () => {
  for (const bad of [null, undefined, 42, 'text', [], { contacts: 'x', checklist: 5, household: 'abc' }]) {
    const plan = pack.sanitisePlan(bad);
    assert.equal(plan.household, 1);
    assert.equal(plan.contacts.length, 2);
  }
  const plan = pack.sanitisePlan({ household: 999, meeting: 'x'.repeat(500), notes: 'n'.repeat(5000), region: 'zz', contacts: [{ name: 'A', phone: 'call me: +91 98765-43210 <script>' }] });
  assert.equal(plan.household, 30);
  assert.equal(plan.meeting.length, 140);
  assert.equal(plan.notes.length, 600);
  assert.equal(plan.region, 'IN');
  assert.ok(!/[<>a-z]/i.test(plan.contacts[0].phone), 'phone keeps only digits and dialling punctuation');
});

test('checklist only accepts known ids with literal true', () => {
  const plan = pack.sanitisePlan({ checklist: { water: true, food: 'yes', hacked: true, firstaid: 1 } });
  assert.deepEqual(Object.keys(plan.checklist), ['water']);
});

test('readiness scores checklist plus meeting point plus a dialable contact', () => {
  assert.equal(pack.readiness({}).percent, 0);
  const full = { meeting: 'School ground', contacts: [{ name: 'Asha', phone: '+91 98765 43210' }], checklist: Object.fromEntries(pack.CHECKLIST.map((i) => [i.id, true])) };
  assert.equal(pack.readiness(full).percent, 100);
  assert.equal(pack.readiness({ contacts: [{ name: 'Asha', phone: 'abc' }] }).done, 0, 'a non-dialable number earns no point');
});

test('dialable rejects anything that is not a plain phone number', () => {
  assert.equal(pack.dialable('+91 (98765) 43-210'), '+919876543210');
  assert.equal(pack.dialable('javascript:alert(1)'), '');
  assert.equal(pack.dialable('12'), '');
});

const origin = { lat: 20.2961, lng: 85.8245 };
const services = [
  { id: 'a', name: 'Far Hospital', category: 'health', lat: 20.50, lng: 85.9, is_osm: true },
  { id: 'b', name: 'Near Clinic', category: 'health', lat: 20.2970, lng: 85.8250, is_osm: true, phone: '0674 123456' },
  { id: 'c', name: 'Mid Pharmacy', category: 'health', lat: 20.31, lng: 85.84, verified: true },
  { id: 'd', name: 'Another', category: 'health', lat: 20.32, lng: 85.85, is_osm: true },
  { id: 'e', name: 'Fourth', category: 'health', lat: 20.33, lng: 85.86, is_osm: true },
  { id: 'f', name: 'Water Point', category: 'water', lat: 20.30, lng: 85.83, is_osm: true },
  { id: 'g', name: 'Out of range', category: 'food', lat: 28.6, lng: 77.2, is_osm: true },
  { id: 'a', name: 'Duplicate id', category: 'health', lat: 20.30, lng: 85.83 }
];

test('pickServices orders by distance, caps per category, drops out-of-range and duplicates', () => {
  const grouped = pack.pickServices(services, origin, { perCategory: 3, maxKm: 50 });
  assert.equal(grouped.health.length, 3);
  assert.equal(grouped.health[0].name, 'Near Clinic');
  assert.ok(grouped.health.every((row, i, all) => i === 0 || all[i - 1].km <= row.km));
  assert.ok(!grouped.food, 'a service in another city is excluded');
  assert.ok(!JSON.stringify(grouped).includes('Duplicate id'));
});

test('saved places are always included, even beyond the cap, and flagged', () => {
  const grouped = pack.pickServices(services, origin, { perCategory: 1, maxKm: 50, savedIds: ['e', 'd'] });
  const names = grouped.health.map((row) => row.name);
  assert.ok(names.includes('Fourth') && names.includes('Another'));
  assert.ok(grouped.health.filter((row) => row.saved).length === 2);
});

test('without a search area only saved places are listed', () => {
  assert.deepEqual(pack.pickServices(services, null, { savedIds: [] }), {});
  const grouped = pack.pickServices(services, null, { savedIds: ['b'] });
  assert.equal(grouped.health[0].name, 'Near Clinic');
  assert.equal(grouped.health[0].km, null);
});

test('trust labels never overstate verification', () => {
  const grouped = pack.pickServices(services, origin, { perCategory: 5 });
  const byName = Object.fromEntries(grouped.health.map((row) => [row.name, row.trust]));
  assert.match(byName['Near Clinic'], /not verified/);
  assert.match(byName['Mid Pharmacy'], /Reviewed by LIFEGRID/);
});

test('pickAlerts ranks by severity then distance, requires coordinates and range', () => {
  const alerts = [
    { title: 'Green far', severity: 'Green', lat: 21.0, lng: 86.0 },
    { title: 'Red near', severity: 'Red', lat: 20.5, lng: 85.9 },
    { title: 'Orange nearer', severity: 'Orange', lat: 20.31, lng: 85.83 },
    { title: 'No coordinates', severity: 'Red', lat: null, lng: null },
    { title: 'Other continent', severity: 'Red', lat: 40, lng: -100 }
  ];
  const picked = pack.pickAlerts(alerts, origin, { maxKm: 500 });
  assert.deepEqual(picked.map((a) => a.title), ['Red near', 'Orange nearer', 'Green far']);
  assert.deepEqual(pack.pickAlerts(alerts, null), []);
});

test('buildModel rounds the stored origin to about 1 km', () => {
  const model = pack.buildModel({ origin: { lat: 20.296123, lng: 85.824567 }, services, alerts: [] });
  assert.deepEqual(model.origin, { lat: 20.3, lng: 85.82 });
});

test('rendered HTML escapes hostile input everywhere and contains no script', () => {
  const hostile = [{ id: 'x', name: XSS, category: 'health', lat: 20.2962, lng: 85.8246, address: XSS, phone: XSS, availability: XSS, is_osm: true }];
  const model = pack.buildModel({
    plan: { meeting: XSS, meetingBackup: XSS, notes: XSS, contacts: [{ name: XSS, phone: '+91 98765 43210' }] },
    origin, areaLabel: XSS, services: hostile,
    alerts: [{ title: XSS, region: XSS, category: XSS, severity: XSS, time: XSS, source: XSS, lat: 20.3, lng: 85.8 }]
  });
  const html = pack.renderHtml(model);
  assert.ok(!html.includes('<img'), 'raw tag must not survive');
  assert.ok(!/<script/i.test(html));
  assert.ok(!/onerror=/i.test(html.replace(/&lt;[^&]*&gt;/g, '')), 'handler text only appears inside escaped text');
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('javascript:'));
});

test('pack always states when it was generated, and the offline caveats', () => {
  const html = pack.renderHtml(pack.buildModel({ generatedAt: '2026-12-12T10:00:00Z', origin, services, alerts: [] }));
  assert.match(html, /Generated Sat, 12 Dec 2026 10:00:00 GMT/);
  assert.match(html, /Keep this file private/);
  assert.match(html, /does not dispatch responders/);
  assert.match(html, /straight-line estimates/);
});

test('emergency numbers follow the chosen region and fall back safely', () => {
  assert.match(pack.renderHtml(pack.buildModel({ plan: { region: 'IN' } })), /href="tel:112"/);
  assert.match(pack.renderHtml(pack.buildModel({ plan: { region: 'US' } })), /href="tel:911"/);
  assert.match(pack.renderHtml(pack.buildModel({ plan: { region: 'nope' } })), /India/);
});

console.log(`${passed} safety-pack tests passed`);
