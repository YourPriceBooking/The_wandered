const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { readFileSync } = require('node:fs');
const load = require('./helpers/load-ts.cjs');

const { filtersFrom, filterGuides, emptyFilters, tripTypes } = load('src/utils/guideCatalog.ts');
const { guideStops } = load('src/defaultData/guideStops.ts');
const { mapGuides } = load('src/utils/mapGuides.ts');
const { airportHref } = load('src/utils/resourcePaths.ts');

// Exercise the real GeoNames index, including homonyms, without the downloaded city dump.
const rows = [
  ['11', 'Lisbon', 'PT', '14', 550000, 38.72, -9.14],
  ['12', 'Boston', 'US', 'MA', 670000, 42.36, -71.06],
  ['13', 'Boston', 'GB', 'ENG', 42000, 52.98, -0.02],
  ['14', 'Springfield', 'US', 'MA', 155000, 42.1, -72.59],
  ['15', 'Springfield', 'US', 'IL', 114000, 39.8, -89.65],
  ['16', 'Seacliff', 'NZ', '01', 64000, -45.0, -140.0],
  ['703448', 'Kyiv', 'UA', '12', 2800000, 50.45, 30.52],
  ['756135', 'Warsaw', 'PL', '78', 1700000, 52.23, 21.01],
  ['1732752', 'Johor Bahru', 'MY', '01', 850000, 1.46, 103.76],
  ['1735161', 'Kuala Lumpur', 'MY', '14', 2000000, 3.14, 101.69],
].map(([id, name, code, region, pop, lat, lon]) =>
  [id, name, name, '', lat, lon, 'P', 'PPL', code, '', region, '', '', '', pop, '', '', 'UTC', '2026-01-01'].join('\t'));
const moduleFor = id => id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts') : require(id);
const cities = load('src/utils/weatherCities.ts', { require(id) {
  if (id === 'node:fs') return { createReadStream: () => Readable.from([rows.join('\n')]) };
  if (id === 'node:fs/promises') return { readFile: async () => 'US.IL\tIllinois\nUS.MA\tMassachusetts\n' };
  return moduleFor(id);
} });
const { discoverRoute, catalogFrom, getGuideCatalog } = load('src/services/guideCatalog.ts', {
  require(id) {
    if (id === '@/utils/weatherCities') return cities;
    if (id === '@/services/guideInventory') return { guideInventory: async () => { throw Error('archive offline'); } };
    return moduleFor(id);
  },
  console: { warn() {} },
});
function post(_id, heading, country = 'home') {
  return { _id, heading, country, publicationDate: '2026-09-10', description: '', imageUrl: [],
    articleUrl: 'https://www.thewandered.com/' + (country === 'home' ? '' : country + '/') + _id };
}
const results = (guides, params) => filterGuides(guides, filtersFrom(params, guides));
const ids = stops => Array.from(stops, stop => stop.id);

test('reviewed articles have valid stop IDs, no duplicate stops and known trip types', () => {
  const named = new Set(mapGuides.map(guide => guide.place.id));
  // The JS object has already overwritten duplicate keys, so check the declarations too.
  const source = readFileSync(require.resolve('../src/defaultData/guideStops.ts'), 'utf8');
  const keys = Array.from(source.matchAll(/['"]([0-9a-f]{24})['"]\s*:/g), match => match[1]);
  assert.ok(keys.length > 0);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys.length, Object.keys(guideStops).length);
  for (const [article, route] of Object.entries(guideStops)) {
    assert.match(article, /^[a-f0-9]{24}$/);
    assert.ok(route.stops.length && route.types.length, article);
    assert.equal(new Set(route.stops).size, route.stops.length, article);
    for (const id of route.stops) assert.ok(named.has(id) || /^[1-9]\d{0,11}$/.test(id), article);
    for (const type of route.types) assert.ok(Object.hasOwn(tripTypes, type), article);
  }
});

test('unavailable archive keeps all named map destinations, grouping the Australian stops in one article', async () => {
  const guides = await getGuideCatalog();
  assert.equal(guides.length, new Set(mapGuides.map(marker => marker.article)).size);
  for (const marker of mapGuides) {
    const article = guides.find(g => g.href === marker.article);
    const stop = article.stops.find(s => s.mapId === marker.id);
    assert.equal(stop.id, marker.place.id);
    assert.ok(stop.airports.length > 0);
    assert.ok(stop.airports.every(a => /^[A-Z]{3}$/.test(a.code) && a.km >= 0));
  }
  const [australia] = results(guides, { country: 'AU' });
  assert.deepEqual(ids(australia.stops), ['uluru', 'daintree']);
  assert.deepEqual(ids(results(guides, { q: 'Cape Tribulation' })[0].stops), ['daintree', 'uluru']);
  assert.deepEqual(ids(australia.stops), ['uluru', 'daintree']);
});

test('city, accent, country aliases, airport code and trip type search intersect', async () => {
  const guides = await getGuideCatalog();
  for (const q of ['montreal', 'Montréal', 'YUL', 'quebec Kanada', 'Канада']) {
    assert.equal(results(guides, { q, country: 'CA', type: 'city' })[0].stops[0].mapId, 'montreal');
  }
  for (const q of ['USA JFK', 'U.S.A. New York', 'США JFK']) {
    assert.equal(results(guides, { q })[0].stops[0].mapId, 'new-york');
  }
  assert.deepEqual(Array.from(results(guides, { q: 'US' }), guide => guide.stops[0].code), ['US', 'US']);
  assert.equal(results(guides, { q: 'Montreal', type: 'road' }).length, 0);
  assert.equal(results(guides, { q: 'unknown-destination', country: 'CA' }).length, 0);
  assert.deepEqual(results(guides, { q: '  ' }), guides);
  assert.deepEqual(results(guides, {}), guides);
});

test('URL filters ignore duplicate, unknown and prototype keys and limit long queries', async () => {
  const guides = await getGuideCatalog();
  for (const params of [
    { q: ['one', 'two'], country: ['CA', 'AU'], type: ['culture'], lang: ['en'] },
    { type: '__proto__', lang: 'constructor', country: 'ZZ' },
    { type: 'toString', lang: 'valueOf', country: '../CA' },
  ]) assert.deepEqual(filtersFrom(params, guides), emptyFilters);
  assert.equal(filtersFrom({ q: 'a'.repeat(200) }, guides).q.length, 96);
});

test('language and editorial aliases are independent of the destination country and current headline', async () => {
  const guides = await catalogFrom([
    post('6b1413b0fde2876380da30c1', 'Nowy tytuł', 'poland'),
    post('6b141560fde2876380da3ed5', 'Нова назва', 'ukraine'),
    post('6b141339fde2876380da2f16', 'New title'),
  ]);
  assert.equal(guides[0].language, 'en');
  for (const [lang, q] of [['en', 'Київ'], ['uk', 'Kijow'], ['pl', 'Kiev']]) {
    const matching = results(guides, { country: 'UA', type: 'culture', lang, q });
    assert.equal(matching.length, 1);
    assert.equal(matching[0].language, lang);
    assert.equal(matching[0].stops[0].id, '703448');
  }
});

test('ranking and country filters select the matching stop without changing the shared itinerary', async () => {
  const guides = await catalogFrom([post('6b2a83e71eb376f88f536dea', 'Cross-border rail', 'singapore')]);
  const [ranked] = results(guides, { q: 'Kuala Lumpur' });
  assert.equal(ranked.stops[0].name, 'Kuala Lumpur');
  assert.ok(ranked.stops[0].airports.some(a => a.code === 'KUL'));
  const [malaysia] = results(guides, { country: 'MY', type: 'transit' });
  assert.deepEqual(ids(malaysia.stops), ['1732752', '1735161']);
  assert.equal(results(guides, { country: 'SG', q: 'Kuala Lumpur' }).length, 0);
  assert.deepEqual(ids(guides[0].stops), ['1880252', '1732752', '1735161']);
});

test('new guide headlines resolve exact cities and link to their own nearby flight boards', async () => {
  const guides = await catalogFrom([
    post('portugal', 'Lisbon travel guide'),
    post('weekend', 'A weekend in Boston'),
    post('story', 'My memories of Lisbon'),
    post('news', 'Travel news: a weekend in Lisbon'),
    post('unknown', 'A weekend in Nowheretown'),
  ]);
  assert.equal(guides.length, 2);
  for (const [slug, id, airport] of [['portugal', '11', 'LIS'], ['weekend', '12', 'BOS']]) {
    const guide = guides.find(g => g.href === '/' + slug);
    assert.deepEqual(ids(guide.stops), [id]);
    const [nearby] = guide.stops[0].airports;
    assert.equal(airportHref(nearby.code, true), '/live-flights-map?airport=' + airport);
    assert.ok(nearby.km > 0 && nearby.km < 15);
  }
});

test('a remote stop remains in the catalog without substituting an unrelated distant airport', async () => {
  const [guide] = await catalogFrom([post('remote', 'Seacliff travel guide')]);
  assert.equal(guide.stops[0].id, '16');
  assert.equal(guide.stops[0].airports.length, 0);
});

test('discovery distinguishes homonyms, skips expired deals and assigns meaningful trip types', async () => {
  assert.equal(await discoverRoute('A weekend in Springfield'), undefined);
  assert.deepEqual(Array.from((await discoverRoute('A weekend in Springfield, IL')).stops), ['15']);
  assert.equal(await discoverRoute('Lisbon guide: discount through December 20'), undefined);
  assert.equal(await discoverRoute('A weekend in Bost'), undefined);
  assert.ok((await discoverRoute('Where to eat in Lisbon')).types.includes('food'));
  const theatre = await discoverRoute('A weekend in Boston: theatres and museums');
  assert.ok(theatre.types.includes('culture'));
  assert.ok(!theatre.types.includes('food'));
});

test('Ukrainian and Polish discovery handles city inflections and accented headings', async () => {
  for (const [heading, expected] of [
    ['Вихідні у Києві', '703448'],
    ['Weekend w Warszawie', '756135'],
    ['Co zobaczyć w Warszawie', '756135'],
    ['Gdzie zjeść w Warszawie', '756135'],
  ]) assert.equal((await discoverRoute(heading))?.stops[0], expected, heading);
});
