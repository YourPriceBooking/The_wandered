const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs');
const { distanceKm, routePoints, nearbyAirports, timeDifference } = load('src/utils/tripMap.ts');
const { defaultCity: nyc, stops } = load('src/utils/weather.ts');

test('great-circle distances and paths use the short way across the date line', () => {
  assert.equal(Math.round(distanceKm(nyc, { lat: 51.5072, lon: -0.1276 })), 5570);
  const tokyo = stops.find(city => city.name === 'Tokyo');
  for (const [a, b] of [[nyc, tokyo], [tokyo, nyc]]) {
    const points = routePoints(a, b);
    assert.deepEqual([...points[0]], [a.lat, a.lon]);
    assert.equal(points.at(-1)[0], b.lat);
    assert.equal(Math.abs(points.at(-1)[1] - b.lon), 360);
    assert.ok(Math.max(...points.map(p => p[0])) > 65);
    assert.ok(points.every((p, i) => !i || Math.abs(p[1] - points[i - 1][1]) < 5));
    assert.equal(Math.round(distanceKm(a, b)), 10849);
  }
});

test('coincident, opposite and polar endpoints produce finite paths of the expected length', () => {
  assert.equal(distanceKm(nyc, nyc), 0);
  assert.equal(Math.round(distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })), 20015);
  for (const [a, b] of [
    [nyc, nyc],
    [{ lat: 45, lon: 179 }, { lat: -45, lon: -1 }],
    [{ lat: 90, lon: 0 }, { lat: -90, lon: 180 }],
    [{ lat: 65, lon: 20 }, { lat: 65, lon: -160 }],
  ]) {
    const points = routePoints(a, b);
    assert.ok(points.length >= 2);
    let total = 0;
    let prev = a;
    for (const [lat, lon] of points) {
      assert.ok(Math.abs(lat) <= 90 && Math.abs(lon - prev.lon) <= 180);
      total += distanceKm(prev, { lat, lon });
      prev = { lat, lon };
    }
    assert.ok(distanceKm(prev, b) < 1e-6);
    assert.ok(Math.abs(total - distanceKm(a, b)) < 1e-6);
  }
});

test('nearby airports favor major airports, keep the three closest and fall back to regional options', () => {
  const { airportIndex } = load('src/utils/airports.ts');
  const airports = airportIndex(require('../public/data/airports-v1.json'));
  const codes = (city, index = airports) => Array.from(nearbyAirports(city, index), x => x.airport.code);
  assert.deepEqual(codes(nyc), ['LGA', 'EWR', 'JFK']);
  assert.equal(codes({ lat: 45.50884, lon: -73.58781 })[0], 'YUL');
  const city = { lat: 0, lon: 0 };
  const regional = [{ lat: 0, lon: 0.8, code: 'MED', rank: 1 }];
  const mixed = regional.concat([{ lat: 0, lon: 0, rank: 2 }, { lat: 0, lon: 1, rank: 0 }]);
  assert.deepEqual(codes(city, mixed), ['MED']);
  assert.deepEqual(codes(city, mixed.slice(1)), []);
  const large = [0.8, 0.5, 0.2, 0.1].map(lon => ({ lat: 0, lon, rank: 0, code: String(lon) }));
  assert.deepEqual(codes(city, large), ['0.1', '0.2', '0.5']);
});

test('time differences account for DST, fractional offsets and calendar changes', () => {
  const before = Date.parse('2026-03-08T06:59:00Z');
  const after = before + 60000;
  assert.equal(timeDifference('America/New_York', 'Europe/London', before), 300);
  assert.equal(timeDifference('America/New_York', 'Europe/London', after), 240);
  assert.equal(timeDifference('Asia/Kathmandu', 'UTC', after), -345);
  const midnight = Date.parse('2026-01-01T00:00:00Z');
  assert.equal(timeDifference('Pacific/Pago_Pago', 'Pacific/Kiritimati', midnight), 25 * 60);
  assert.equal(timeDifference('UTC', 'Asia/Kolkata', midnight), 330);
});
