const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const load = require('./helpers/load-ts.cjs');
const { mapGuides, mapHref } = load('src/utils/mapGuides.ts');

const origin = 'https://www.thewandered.com';
const australia = '/australia/uluru-overnight-walks-daintree-bamanga-muruku';

test('published map pins have unique IDs, valid destinations and local guide links', () => {
  const byId = new Map(mapGuides.map(guide => [guide.id, guide]));
  assert.equal(byId.size, mapGuides.length);
  for (const [id, placeId, article] of [
    ['new-york', '5128581', '/usa/public-transport-in-new-york-city-2027'],
    ['montreal', '6077243', '/canada/48-hours-in-montreal-without-a-car'],
    ['shenandoah', 'big-meadows', '/usa/richmond-to-chicago-road-trip'],
    ['uluru', 'uluru', australia],
    ['daintree', 'daintree', australia],
    ['singapore', '1880252', '/singapore/singapore-to-malaysia-train-guide'],
  ]) {
    assert.equal(byId.get(id)?.article, article, id);
    assert.equal(byId.get(id).place.id, placeId, id);
  }
  assert.notEqual(byId.get('uluru').image, byId.get('daintree').image);
  assert.equal(new Set(mapGuides.map(g => g.linkText)).size, mapGuides.length);
  assert.equal(new Set(mapGuides.map(g => g.imageAlt)).size, mapGuides.length);
  for (const guide of mapGuides) {
    const { id, place } = guide;
    assert.match(id, /^[a-z0-9-]+$/);
    assert.equal(mapHref(id), '/travel-resources?map=' + id + '#explore-world-map');
    assert.match(guide.article, /^\/[a-z-]+\/[a-z0-9-]+$/);
    assert.ok(guide.title.trim() && guide.label.trim() && guide.summary.trim(), id);
    assert.ok(guide.linkText.trim() && !/^Read guide/i.test(guide.linkText), id);
    assert.ok(guide.imageAlt.trim() && guide.imageAlt !== guide.label, id);
    assert.equal(new URL(guide.image).origin, 'https://res.cloudinary.com');
    assert.ok(Math.abs(place.lat) <= 90 && Math.abs(place.lon) <= 180, id);
    assert.ok(place.timezone && new Intl.DateTimeFormat('en', { timeZone: place.timezone }), id);
  }
});

function analytics(file, window) {
  const calls = [];
  const tracking = load(file, {
    window, Element: window.Element,
    require(id) {
      if (id === '@next/third-parties/google') {
        return { sendGAEvent: (type, name, fields) => calls.push([type, name, { ...fields }]) };
      }
      if (id.startsWith('@/utils/')) return load('src/' + id.slice(2) + '.ts');
      throw new Error(id);
    },
  });
  return { calls, ...tracking };
}

test('only left and middle clicks on an exact article and map destination pair count', t => {
  const { window } = new JSDOM('<a><span>View on map</span></a>', { url: origin });
  t.after(() => window.close());
  const link = window.document.querySelector('a');
  const { trackTravelLink, calls } = analytics('src/utils/trackTravelLink.ts', window);
  function click(href, button = 0, defaultPrevented = false) {
    link.href = href;
    trackTravelLink({ target: link.firstChild, type: button ? 'auxclick' : 'click', button, defaultPrevented });
  }
  for (const { id, article } of mapGuides) {
    const href = mapHref(id);
    window.history.replaceState({}, '', mapGuides.find(g => g.article !== article).article);
    click(href);
    window.history.replaceState({}, '', article + '?search=private');
    click('https://example.org' + href);
    click(href.replace('map=', 'visitor=private&map='));
    click(href.replace('#explore-world-map', '#global-weather'));
    click(href, 2);
    click(href, 0, true);
    link.setAttribute('download', '');
    click(href);
    link.removeAttribute('download');
    assert.deepEqual(calls, [], id);
    click(href);
    click(href, 1);
    const expected = ['event', 'article_to_tool', {
      tool: 'map', action: 'guide', guide_path: article, stop_id: id, link_url: origin + href,
    }];
    assert.deepEqual(calls.splice(0), [expected, expected]);
  }
});

test('map analytics omit visitor URLs, place details, search text and route coordinates', () => {
  const window = { location: new URL(origin + '/travel-resources?search=private#explore-world-map') };
  const { trackMap, openMapPin, readMapPopup, calls } = analytics('src/utils/trackMap.ts', window);
  const guide = mapGuides.find(g => g.id === 'daintree');
  trackMap('map_view', 'preselected', guide);
  trackMap('map_city_select', 'to');
  trackMap('map_compare', 'cities');
  trackMap('map_action', 'forecast');
  openMapPin(guide);
  readMapPopup(guide);
  const pin = { tool: 'map', stop_id: 'daintree', guide_path: australia };
  assert.deepEqual(calls, [
    ['event', 'map_view', { ...pin, action: 'preselected' }],
    ['event', 'map_city_select', { tool: 'map', action: 'to' }],
    ['event', 'map_compare', { tool: 'map', action: 'cities' }],
    ['event', 'map_action', { tool: 'map', action: 'forecast' }],
    ['event', 'map_guide_open', { ...pin, action: 'pin' }],
    ['event', 'tool_to_guide', { ...pin, action: 'popup' }],
  ]);
});

test('Australian pins fetch forecasts at their own coordinates and unknown IDs skip the provider', async () => {
  const requests = [];
  const { GET } = load('src/app/api/travel-weather/route.ts', {
    fetch: async url => {
      requests.push(new URL(url).search);
      return Response.json({ properties: {
        meta: { updated_at: new Date().toISOString() },
        timeseries: [{
          time: new Date(Date.now() + 3600000).toISOString(),
          data: { instant: { details: { air_temperature: 25 } } },
        }],
      } });
    },
  });
  const read = id => GET(new Request(origin + '/api/travel-weather?id=' + id));
  assert.equal((await read('unlisted-stop')).status, 404);
  assert.deepEqual(requests, []);
  for (const [id, timezone] of [['uluru', 'Australia/Darwin'], ['daintree', 'Australia/Brisbane']]) {
    const response = await read(id);
    assert.equal(response.status, 200);
    const { place } = await response.json();
    assert.equal(place.id, id);
    assert.equal(place.timezone, timezone);
  }
  assert.deepEqual(requests, ['?lat=-25.3431&lon=131.0216', '?lat=-16.0892&lon=145.4625']);
});
