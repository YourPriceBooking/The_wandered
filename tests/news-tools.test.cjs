const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs');
const { newsTools, readingTip } = load('src/utils/newsTools.ts');
const { mapGuides } = load('src/utils/mapGuides.ts');
const { airportIndex } = load('src/utils/airports.ts');
const airports = airportIndex(require('../public/data/airports-v1.json'));
const us = 'United States';

function links(title, category, publisher, country = us, summary = '') {
  const list = newsTools({ title, category, country, summary, links: [{ href: 'https://invalid.example/' }] }, publisher);
  assert.ok(list.length >= 1 && list.length <= 3);
  assert.equal(new Set(list.map(item => item.href)).size, list.length);
  assert.ok(list.every(item => /^\/[a-z]/.test(item.href)));
  return list;
}

test('city forecasts and maps have known stop IDs and accurately label gateway towns', () => {
  for (const [title, category, publisher, country, id, label] of [
    ['TriMet adds later MAX trains', 'Travel Deals', 'trimet', us, '5746545', 'Portland, Oregon'],
    ['Vashon Water Taxi to restore weekend trips', 'Travel Alerts', 'kingcounty', us, '5814647', 'Vashon'],
    ['Hyatt Regency Penang opens in phases', 'Destinations', 'hyatt', 'Malaysia', '1735106', 'George Town, Penang'],
    ['Rocky Mountain National Park plans winter burns', 'National Parks', 'nps', us, '5576882', 'Estes Park'],
  ]) {
    const list = links(title, category, publisher, country);
    assert.equal(list.find(link => link.kind === 'map').href, '/explore-world-map?stop=' + id);
    assert.equal(list.find(link => link.kind === 'weather').href, '/global-weather?stop=' + id);
    assert.ok(list.every(item => item.label.startsWith(label)));
    const sections = [{ heading: 'Getting there' }, { heading: 'Road access' }];
    const tip = readingTip({ autoPublished: true, category }, list, sections);
    assert.ok(list.includes(tip.link));
    assert.equal(tip.index, category === 'National Parks' ? 1 : 0);
    assert.equal(readingTip({ autoPublished: false, category }, list, sections), undefined);
    assert.equal(readingTip({ autoPublished: true, category, archived: true }, list, sections), undefined);
  }
});

test('ambiguous cities, conflicting countries and model-supplied query strings cannot set a destination', () => {
  const list = links('More trains to Portland', 'Travel Deals', 'downeaster', us, 'Extra train departures start Friday.');
  assert.equal(list[0].href, '/travel-guides?type=transit');
  assert.equal(readingTip({ autoPublished: true, category: 'Travel Deals' }, list, [{ heading: 'Travel' }]), undefined);
  assert.equal(links('Trains to Portland', 'Travel Deals', 'downeaster', us, 'Portland, Maine')[0].href, '/explore-world-map?stop=4975802');
  assert.equal(links('Penang', 'Destinations', 'hyatt', 'Australia')[0].href, '/explore-world-map');
  assert.equal(links('Flights to New York', 'Flights', 'delta', us, '?airport=JFK&stop=123')[0].href, '/live-flights-map');
});

test('route links resolve in the airport index, deduplicate and never assume one airport for a city', () => {
  const list = links('Pittsburgh (PIT) to JFK and JFK to PIT', 'Flights', 'pit');
  assert.equal(list[0].href, '/live-flights-map?airport=PIT');
  assert.equal(list[1].href, '/live-flights-map?airport=JFK');
  const tip = readingTip({ autoPublished: true, category: 'Flights' }, list, [{ heading: 'Flight dates' }]);
  assert.equal(tip.link, list[0]);
  assert.equal(links('New York City flights', 'Flights', 'delta')[0].href, '/live-flights-map');
  for (const publisher of ['pit', 'mia', 'tpa', 'bna', 'reno', 'ict', 'msy', 'schiphol']) {
    const href = links('New departure schedule', 'Flights', publisher)[0].href;
    const code = new URL(href, 'https://www.thewandered.com').searchParams.get('airport');
    assert.ok(airports.some(airport => airport.code === code), publisher);
  }
});

test('specific guide URLs come from the existing editorial registry with a matching destination', () => {
  for (const [title, country, id] of [
    ['New York City subway', us, 'new-york'], ['Montréal hotels', 'Canada', 'montreal'],
    ['Shenandoah National Park closures', us, 'shenandoah'], ['Uluṟu walks', 'Australia', 'uluru'],
    ['Daintree rainforest', 'Australia', 'daintree'], ['Singapore to Malaysia by train', 'Singapore', 'singapore'],
  ]) {
    const list = links(title, 'Destinations', 'hyatt', country);
    const expected = mapGuides.find(guide => guide.id === id);
    assert.equal(list[0].href, expected.article);
    assert.equal(list[1].href, '/explore-world-map?stop=' + expected.place.id);
    assert.equal(list[2].href, '/global-weather?stop=' + expected.place.id);
  }
  assert.ok(!links('Singapore hotel opening', 'Destinations', 'hyatt', 'Singapore').some(link => link.kind === 'guide'));
});

test('Southeast Asian news picks a confirmed local city or airport and never guesses from an airline alone', () => {
  for (const [city, country, id] of [
    ['Kuala Lumpur', 'Malaysia', '1735161'], ['Johor Bahru', 'Malaysia', '1732752'],
    ['Jakarta', 'Indonesia', '1642911'], ['Denpasar', 'Indonesia', '1645528'],
    ['Bangkok', 'Thailand', '1609350'], ['Phuket', 'Thailand', '1151254'],
    ['Kyoto', 'Japan', '1857910'], ['Dubai', 'UAE', '292223'], ['Toronto', 'Canada', '6167865'],
  ]) {
    const result = links('New visitor services in ' + city, 'Destinations', 'airasia', country);
    assert.ok(result.some(l => l.href === '/global-weather?stop=' + id));
    assert.ok(result.some(l => l.href === '/explore-world-map?stop=' + id));
  }
  for (const id of ['sgstb', 'sglta', 'sgsbs', 'sgsmrt', 'sgcaas', 'sgchangi']) {
    const list = links('Late trains on the Downtown Line', 'Destinations', id, 'Singapore');
    assert.ok(list.some(l => l.href === '/global-weather?stop=1880252'));
  }
  for (const [issuer, code] of [['sgchangi','SIN'],['hkia','HKG'],['bne','BNE']]) {
    assert.ok(airports.some(a => a.code === code));
    assert.equal(links('Terminal update', 'Flights', issuer)[0].href, '/live-flights-map?airport=' + code);
  }
  assert.equal(links('New routes to Bangkok', 'Flights', 'airasia', 'Thailand')[0].href, '/live-flights-map');
  assert.equal(links('New service to Suvarnabhumi Airport', 'Flights', 'airasia', 'Thailand')[0].href, '/live-flights-map?airport=BKK');
  assert.equal(links('New route to Bali (DPS)', 'Flights', 'airasia', 'Indonesia')[0].href, '/live-flights-map?airport=DPS');
  assert.equal(links('Singapore Airlines adds Bangkok flights', 'Flights', 'airasia', 'Thailand').some(l => l.href.includes('1880252')), false);
});
