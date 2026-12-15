// Unit tests for static/js/map-geo.js. Run with: node tests/map_geo.test.js
const assert = require('node:assert/strict');
const path = require('node:path');
const geo = require(path.join(__dirname, '..', 'static', 'js', 'map-geo.js'));
let passed = 0;
function test(name, fn) { try { fn(); passed += 1; } catch (error) { console.error(`FAIL: ${name}\n`, error); process.exitCode = 1; } }

test('circle vertices are the requested geodesic distance from the centre at any latitude', () => {
  for (const [lat, lng, r] of [[0, 0, 25], [20.2961, 85.8245, 25], [60, 10, 50], [-45, 170, 10], [78, 15, 100]]) {
    const ring = geo.circleRing({ lat, lng }, r, 120);
    assert.deepEqual(ring[0], ring[ring.length - 1], 'ring is closed');
    ring.forEach(([x, y]) => {
      const d = geo.distanceKm({ lat, lng }, { lat: y, lng: x });
      assert.ok(Math.abs(d - r) / r < 0.0005, `vertex ${d} km vs ${r} km at lat ${lat}`);
    });
  }
});

test('circle crossing the antimeridian keeps longitudes in range', () => {
  const ring = geo.circleRing({ lat: 10, lng: 179.9 }, 50, 72);
  ring.forEach(([x]) => assert.ok(x >= -180 && x <= 180));
});

test('circleBounds contains every vertex', () => {
  const c = { lat: 20.3, lng: 85.8 };
  const [[w, s], [e, n]] = geo.circleBounds(c, 25);
  geo.circleRing(c, 25).forEach(([x, y]) => { assert.ok(x >= w - 1e-9 && x <= e + 1e-9 && y >= s - 1e-9 && y <= n + 1e-9); });
});

test('destination and distance are consistent', () => {
  const a = { lat: 20.3, lng: 85.8 };
  const b = geo.destination(a, 37, 12.5);
  assert.ok(Math.abs(geo.distanceKm(a, b) - 12.5) < 0.001);
  assert.ok(Math.abs(geo.bearing(a, b) - 37) < 0.05);
});

test('compass and offset descriptions', () => {
  const o = { lat: 20, lng: 85 };
  assert.equal(geo.compass(0), 'N'); assert.equal(geo.compass(44), 'NE'); assert.equal(geo.compass(359), 'N'); assert.equal(geo.compass(225), 'SW');
  assert.match(geo.describeOffset(o, geo.destination(o, 90, 1.2)), /^1\.2 km E$/);
  assert.match(geo.describeOffset(o, geo.destination(o, 315, 0.4)), /^400 m NW$/);
  assert.equal(geo.describeOffset(o, o), 'at your location');
  assert.equal(geo.describeOffset(o, { lat: null, lng: null }), '');
});

test('ring radii are sensible for each search radius', () => {
  assert.deepEqual(geo.ringRadii(25), [5, 10]);
  assert.deepEqual(geo.ringRadii(50), [5, 10, 25]);
  assert.deepEqual(geo.ringRadii(5), [1, 2]);
  assert.ok(geo.ringRadii(1).length === 0);
});

test('dedupe merges a node and building outline of the same named place, keeping the richer record', () => {
  const o = { lat: 20.3, lng: 85.8 };
  const near = geo.destination(o, 10, 0.02);
  const items = [
    { id: 'osm-way-1', name: 'City Hospital', category: 'health', lat: near.lat, lng: near.lng },
    { id: 'osm-node-2', name: 'City  Hospital', category: 'health', lat: o.lat, lng: o.lng, phone: '+91 674 111' }
  ];
  const out = geo.dedupeServices(items, 40);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'osm-node-2');
});

test('dedupe never merges different names, categories or distant places', () => {
  const o = { lat: 20.3, lng: 85.8 }; const near = geo.destination(o, 0, 0.01); const far = geo.destination(o, 0, 0.5);
  assert.equal(geo.dedupeServices([{ name: 'Clinic A', category: 'health', ...o }, { name: 'Clinic B', category: 'health', lat: near.lat, lng: near.lng }]).length, 2);
  assert.equal(geo.dedupeServices([{ name: 'X', category: 'health', ...o }, { name: 'X', category: 'water', lat: near.lat, lng: near.lng }]).length, 2);
  assert.equal(geo.dedupeServices([{ name: 'X', category: 'health', ...o }, { name: 'X', category: 'health', lat: far.lat, lng: far.lng }]).length, 2);
  assert.equal(geo.dedupeServices([{ name: 'Water (name not mapped)', category: 'water', ...o }, { name: 'Water (name not mapped)', category: 'water', lat: near.lat, lng: near.lng }]).length, 1);
});

test('dedupe keeps records without coordinates and tolerates bad input', () => {
  assert.equal(geo.dedupeServices([{ name: 'No coords', category: 'health' }]).length, 1);
  assert.deepEqual(geo.dedupeServices(null), []);
});

test('severity colours and event codes follow GDACS vocabulary', () => {
  assert.equal(geo.severityKey('Red'), 'red'); assert.equal(geo.severityKey('Orange alert'), 'orange');
  assert.equal(geo.severityKey('Not rated by NASA EONET'), 'other');
  assert.ok(geo.severityRadius('Red') > geo.severityRadius('Orange') && geo.severityRadius('Orange') > geo.severityRadius('Green'));
  assert.equal(geo.eventCode('Earthquake'), 'EQ'); assert.equal(geo.eventCode('Cyclone'), 'TC'); assert.equal(geo.eventCode('???'), '•');
});

test('gridClusters groups by pixel cell', () => {
  const pts = [{ x: 1, y: 1 }, { x: 10, y: 10 }, { x: 200, y: 200 }];
  const groups = geo.gridClusters(pts, (p) => p, 58);
  assert.deepEqual(groups.map((g) => g.length).sort(), [1, 2]);
});

test('circleBounds handles antimeridian and high-latitude containment', () => {
  const [[w, s], [e, n]] = geo.circleBounds({ lat: 10, lng: 179.9 }, 50);
  assert.ok(w < 180 && e > 180 && e - w < 2, `expected unwrapped antimeridian span, got [${w}, ${e}]`);
  assert.ok(n > 10 && s < 10);
  const arctic = geo.circleBounds({ lat: 78, lng: 15 }, 100);
  geo.circleRing({ lat: 78, lng: 15 }, 100, 120).forEach(([x, y]) => {
    assert.ok(y >= arctic[0][1] - 1e-9 && y <= arctic[1][1] + 1e-9);
    assert.ok(x >= arctic[0][0] - 1e-9 && x <= arctic[1][0] + 1e-9);
  });
});

test('clusterCenter and withinBounds handle antimeridian wrap-around', () => {
  const center = geo.clusterCenter([{ lat: 10, lng: 179.5 }, { lat: 10, lng: -179.5 }]);
  assert.ok(Math.abs(Math.abs(center.lng) - 180) < 0.01, `expected centroid near 180, got ${center.lng}`);
  assert.equal(geo.withinBounds({ lat: 10, lng: -179 }, { w: 175, e: 185, s: 0, n: 20 }), true);
  assert.equal(geo.withinBounds({ lat: 10, lng: 0 }, { w: 175, e: 185, s: 0, n: 20 }), false);
});

test('pathDistanceKm, formatWalkTime, roundCoords and nearestByCategory work accurately', () => {
  const o = { lat: 20.2961, lng: 85.8245 };
  const p1 = geo.destination(o, 90, 1.5);
  const p2 = geo.destination(p1, 0, 2.0);
  const total = geo.pathDistanceKm([o, p1, p2]);
  assert.ok(Math.abs(total - 3.5) < 0.01);
  assert.match(geo.formatWalkTime(1.5), /straight-line walk/);
  const rounded = geo.roundCoords(o, 2);
  assert.equal(rounded.lat, 20.3);
  assert.equal(rounded.lng, 85.82);
  const nearest = geo.nearestByCategory(o, [
    { id: 'h1', category: 'health', ...geo.destination(o, 45, 3) },
    { id: 'h2', category: 'health', ...geo.destination(o, 90, 0.8) },
    { id: 'w1', category: 'water', ...geo.destination(o, 180, 1.2) }
  ]);
  assert.equal(nearest.health.item.id, 'h2');
  assert.equal(nearest.health.compass, 'E');
  assert.equal(nearest.water.item.id, 'w1');
  assert.equal(nearest.water.compass, 'S');
});

console.log(`${passed} map-geo tests passed`);
