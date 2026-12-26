const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./helpers/load-ts.cjs');
const { travelNews } = load('src/defaultData/travelNews.ts');
const { currentNews, newsCategories, newsSection } = load('src/utils/travelNews.ts');
const page = 'https://www.thewandered.com/travel-resources';

test('editorial briefs have unique IDs, copy, dates, photos, citations and working tool presets', () => {
  const { stops } = load('src/utils/weather.ts');
  const { mapGuides } = load('src/utils/mapGuides.ts');
  const airports = require('../public/data/airports-v1.json');
  assert.ok(travelNews.length > 6);
  assert.deepEqual(new Set(travelNews.map(item => item.category)), new Set(newsCategories));
  for (const values of [
    travelNews.map(item => item.id), travelNews.map(item => item.title),
    travelNews.map(item => item.summary), travelNews.map(item => item.source.href),
  ]) assert.equal(new Set(values).size, travelNews.length);
  for (const story of travelNews) {
    const { id, photo, source, summary, through } = story;
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(story.country && story.title && source.name && photo.alt && photo.credit, id);
    for (const day of [source.date, through]) assert.equal(new Date(day).toISOString().slice(0, 10), day);
    assert.ok(source.date <= through, id);
    const words = summary.trim().split(/\s+/).length;
    assert.ok(words >= 50 && words <= 80, id + ' has ' + words + ' words');
    assert.equal(new URL(source.href).protocol, 'https:');
    assert.equal(new URL(photo.href).protocol, 'https:');
    assert.match(photo.src, /^\/travel-news\/[a-z0-9-]+\.webp$/);
    const image = fs.readFileSync(path.join(__dirname, '../public', photo.src));
    assert.equal(image.subarray(8, 12).toString(), 'WEBP');
    assert.ok(image.length < 64000, photo.src);
    assert.ok(story.links.length);
    for (const { kind, label, href } of story.links) {
      assert.ok(label);
      const url = new URL(href, page);
      if (kind === 'source') {
        assert.equal(url.protocol, 'https:');
        continue;
      }
      assert.equal(url.origin, new URL(page).origin);
      if (kind === 'guide') {
        assert.ok(mapGuides.some(guide => guide.article === href), href);
      } else {
        assert.equal(url.pathname, '/travel-resources');
        const [parameter, anchor, ids] = {
          flights: ['airport', '#live-flights-map', airports.map(a => a[0])],
          weather: ['stop', '#global-weather', stops.map(stop => stop.id)],
          map: ['map', '#explore-world-map', mapGuides.map(guide => guide.id)],
        }[kind];
        assert.equal(url.hash, anchor);
        assert.ok(ids.includes(url.searchParams.get(parameter)), href);
      }
    }
  }
});

test('publication and retirement are inclusive in Eastern time and remove expired citations too', () => {
  const example = travelNews[0];
  const earlier = { ...example, source: { ...example.source, date: '2027-01-01' }, through: '2027-01-28' };
  const later = { ...example, id: 'second', source: { ...example.source, date: '2027-01-12', updated: true }, through: '2027-01-30' };
  const at = iso => currentNews([earlier, later], new Date(iso));
  assert.equal(at('2027-01-01T04:59:59Z').length, 0);
  assert.equal(at('2027-01-01T05:00:00Z').length, 1);
  const active = at('2027-01-29T04:59:59Z');
  assert.deepEqual(Array.from(active, story => story.id), [later.id, earlier.id]);
  const current = newsSection(at('2027-01-29T05:00:00Z'), page);
  assert.equal(current.hasPart.length, 1);
  assert.equal(current.hasPart[0].citation.dateModified, later.source.date);
  assert.equal(current.hasPart[0].citation.datePublished, undefined);
  assert.equal(newsSection(at('2027-01-31T05:00:00Z'), page), undefined);
  const summer = { ...earlier, through: '2027-07-01' };
  assert.equal(currentNews([summer], new Date('2027-07-02T04:00:00Z')).length, 0);
});

test('news analytics count native clicks once without search text, URLs or flight numbers', () => {
  const calls = [];
  const { newsLink, trackNews } = load('src/utils/trackNews.ts', {
    require(id) {
      assert.equal(id, '@next/third-parties/google');
      return { sendGAEvent: (type, name, fields) => calls.push([type, name, { ...fields }]) };
    },
  });
  trackNews('news_view', 'All News');
  trackNews('news_filter', 'Travel Alerts');
  trackNews('news_show_more', 'All News');
  const story = travelNews[0];
  const source = newsLink(story, 'source', 'https://example.org/?search=private');
  source.onClick({ type: 'click', button: 0, defaultPrevented: true });
  source.onAuxClick({ type: 'auxclick', button: 2 });
  source.onClick({ type: 'click', button: 0 });
  source.onAuxClick({ type: 'auxclick', button: 1 });
  newsLink(story, 'flights', '/travel-resources?airport=PHL#live-flights-map').onClick({ type: 'click', button: 0 });
  newsLink(story, 'guide', '/usa/guide').onClick({ type: 'click', button: 0 });
  assert.deepEqual(calls.map(call => call[1]), [
    'news_view', 'news_filter', 'news_show_more', 'news_source_click', 'news_source_click', 'news_tool_click', 'tool_to_guide',
  ]);
  assert.deepEqual(calls[3][2], { tool: 'news', news_id: story.id, news_category: story.category, provider: 'example.org' });
  assert.equal(calls[5][2].action, 'flights');
  assert.equal(calls[6][2].guide_path, '/usa/guide');
  assert.doesNotMatch(JSON.stringify(calls), /private|https:|airport=|AA1927/);
});
