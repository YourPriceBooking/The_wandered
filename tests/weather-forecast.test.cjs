const assert = require('node:assert/strict');
const test = require('node:test');
const load = require('./helpers/load-ts.cjs');
const { parseForecast, createForecastService } = load('src/services/travelForecast.ts');
const { forecastDays, defaultTimes, drierTime, amountLabel } = load('src/utils/weather.ts');

const hour = 3_600_000;
const start = Date.parse('2026-01-01T00:00:00Z');
const iso = offset => new Date(start + offset * hour).toISOString();
const point = { lat: 38.51779, lon: -78.43679 };
const period = mm => ({ details: { precipitation_amount: mm }, summary: { symbol_code: 'rain' } });
const sample = (offset, data) => ({
  time: iso(offset), data: { instant: { details: { air_temperature: -3, wind_speed: 0 } }, ...data },
});
const payload = (timeseries = [sample(24)], updated_at = iso(0)) => ({ properties: { meta: { updated_at }, timeseries } });

test('the Windy map follows the destination and unit system', () => {
  const { defaultCity, stops, windyLinks } = load('src/utils/weather.ts');
  assert.equal(defaultCity.id, '5128581');
  assert.equal(defaultCity.timezone, 'America/New_York');
  const us = new URL(windyLinks(defaultCity, false).embed);
  assert.equal(us.searchParams.get('metricWind'), 'mph');
  assert.equal(us.searchParams.get('metricRain'), 'in');
  const tokyo = stops.find(p => p.name === 'Tokyo');
  const links = windyLinks(tokyo, true);
  const params = new URL(links.embed).searchParams;
  assert.equal(params.get('metricTemp'), '°C');
  assert.equal(params.get('metricWind'), 'km/h');
  assert.equal(params.get('metricRain'), 'mm');
  assert.ok(links.full.includes(params.get('lat') + ',' + params.get('lon')));
});

test('precipitation keeps its actual interval and missing amounts never become zero', () => {
  const { hours } = parseForecast(payload([
    sample(1, { next_1_hours: period(0), next_6_hours: period(8) }),
    sample(2, { next_6_hours: period(3) }), sample(3), sample(4, { next_1_hours: period(-1) }),
  ]), start);
  assert.deepEqual(Array.from(hours, h => [h.period, h.amount]), [[1, 0], [6, 3], [null, null], [1, null]]);
  assert.equal(hours[0].wind, 0);
  assert.equal(hours[0].temp, -3);
});

test('compare only matching intervals with distinct displayed amounts in the selected units', () => {
  const a = { period: 1, amount: 0.1 }, b = { period: 1, amount: 0.2 };
  assert.equal(drierTime(b, a, true), a);
  assert.equal(drierTime(a, b, false), null);
  assert.equal(drierTime(a, { ...b, period: 6 }, true), null);
  assert.equal(drierTime(a, { ...b, amount: null }, true), null);
  assert.equal(amountLabel(null, true), '—');
  assert.equal(amountLabel(25.4, false), '1.00 in');
  assert.equal(amountLabel(0.1, false), '<0.01 in');
  assert.equal(amountLabel(0.05, true), '<0.1 mm');
});

test('reject stale metadata, implausible updates and past-only forecasts', () => {
  for (const updated of [iso(-13), iso(2), 'invalid']) {
    assert.throws(() => parseForecast(payload(undefined, updated), start));
  }
  assert.throws(() => parseForecast(payload([sample(-1)]), start));
});

test('New York skips a spring hour and keeps both fall instants distinguishable', () => {
  const pair = date => forecastDays([0, 1].map(i => ({ time: new Date(Date.parse(date) + i * hour).toISOString() })),
    'America/New_York', start)[0].hours;
  assert.deepEqual(Array.from(pair('2026-03-08T06:00Z'), h => h.hour), [1, 3]);
  const fall = pair('2026-11-01T05:00Z');
  assert.deepEqual(Array.from(fall, h => h.hour), [1, 1]);
  assert.notEqual(fall[0].clock, fall[1].clock);
  assert.notEqual(fall[0].time, fall[1].time);
});

test('destination midnight, half-hour offsets and time defaults use local dates', () => {
  const days = forecastDays([16, 18, 19, 28, 33].map(n => ({ time: iso(n) })), 'Asia/Kolkata', start + 17 * hour);
  assert.deepEqual(Array.from(days, d => d.hours.length), [1, 3]);
  assert.match(days[0].hours[0].clock, /11:30/);
  assert.match(days[1].hours[0].clock, /12:30/);
  assert.deepEqual(Array.from(defaultTimes(days[1].hours)), [1, 2]);
});

test('coalesce identical points, honor Expires and revalidate using Last-Modified', async () => {
  const calls = [], modified = new Date(start).toUTCString();
  let now = start;
  const service = createForecastService(async (url, options) => {
    calls.push({ url, headers: new Headers(options.headers) });
    if (calls.length > 1) return new Response(null, { status: 304 });
    return Response.json(payload(), { headers: { 'Last-Modified': modified, Expires: new Date(iso(5)).toUTCString() } });
  }, () => now);
  const [one, two] = await Promise.all([service(point), service(point)]);
  assert.equal(one, two);
  assert.equal(new URL(calls[0].url).search, '?lat=38.5177&lon=-78.4367');
  now += 5 * hour - 1;
  assert.equal(await service(point), one);
  assert.equal(calls.length, 1);
  now++;
  assert.equal(await service(point), one);
  assert.equal(calls[1].headers.get('if-modified-since'), modified);
  await service(point);
  assert.equal(calls.length, 2);
});

test('local rate limit applies only to outgoing requests, not cached points', async () => {
  let now = start, calls = 0;
  const service = createForecastService(async () => { calls++; return Response.json(payload()); }, () => now);
  const read = lat => service({ lat, lon: 0 });
  await Promise.all([1, 2, 3, 4, 5, 6].map(read));
  await assert.rejects(read(7));
  await read(1);
  assert.equal(calls, 6);
  now += 1000;
  await read(7);
  assert.equal(calls, 7);
});

test('provider throttling pauses other points and recovers without a network retry loop', async () => {
  let now = start, calls = 0;
  const service = createForecastService(async () => ++calls === 1 ? new Response(null, { status: 429 }) : Response.json(payload()), () => now);
  await assert.rejects(service(point));
  now += 59_999;
  await assert.rejects(service({ lat: 0, lon: 0 }));
  assert.equal(calls, 1);
  now++;
  assert.equal((await service(point)).updated, iso(0));
  assert.equal(calls, 2);
});

test('API rejects ambiguous input before fetching and never exposes a stale cached forecast', async () => {
  let now = start, calls = 0;
  const { GET } = load('src/app/api/travel-weather/route.ts', {
    Date: class extends Date { static now() { return now; } },
    fetch: async () => { calls++; return Response.json(payload(), { headers: { Expires: new Date(iso(18)).toUTCString() } }); },
  });
  const read = query => GET(new Request('https://www.thewandered.com/api/travel-weather?' + query));
  for (const q of ['', 'q=%20', 'q=' + 'x'.repeat(97), 'id=mount-royal&q=Paris', 'id=mount-royal&id=big-meadows', 'lat=12&lon=3']) {
    assert.equal((await read(q)).status, 400, q);
  }
  assert.equal((await read('id=unknown-place')).status, 404);
  assert.equal(calls, 0);
  const ok = await read('id=mount-royal');
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).place.timezone, 'America/Toronto');
  now += 13 * hour;
  const stale = await read('id=mount-royal');
  assert.equal(stale.status, 503);
  assert.equal(stale.headers.get('cache-control'), 'no-store');
  assert.equal(stale.headers.get('x-robots-tag'), 'noindex');
});
