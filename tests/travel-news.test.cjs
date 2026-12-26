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

test('each brief has an independent report, a unique description and a real 1200 × 630 sharing image', () => {
  const { imageDimensions } = require('../scripts/lib/seo-release-audit.cjs');
  const { details, heroImage } = load('src/utils/newsArchive.ts');
  assert.deepEqual(Object.keys(details).sort(), Array.from(travelNews, story => story.id).sort());
  assert.equal(new Set(Object.values(details).map(report => report.description)).size, travelNews.length);
  const seen = new Set();
  for (const story of travelNews) {
    const { id, published, through, source } = story;
    assert.equal(new Date(published).toISOString().slice(0, 10), published);
    assert.ok(source.date <= published && published <= through, id);
    const { description, sections, references = [] } = details[id];
    assert.ok(description.trim() && description !== story.summary);
    assert.ok(sections.length >= 2, id);
    for (const section of sections) {
      assert.ok(section.heading.trim() && section.paragraphs.length);
      for (const paragraph of section.paragraphs) {
        assert.ok(paragraph.trim() && paragraph !== story.summary && !seen.has(paragraph), id);
        seen.add(paragraph);
      }
    }
    for (const ref of references) {
      assert.ok(ref.label.trim());
      assert.equal(new URL(ref.href).protocol, 'https:');
    }
    const hero = heroImage(story);
    const file = fs.readFileSync(path.join(__dirname, '../public', new URL(hero.url).pathname));
    assert.deepEqual(imageDimensions(file, hero.type), [1200, 630]);
  }
});

test('the archive respects publication in New York and preserves expired stories without exposing unknown slugs', () => {
  const { newsArchive, newsHref } = load('src/utils/travelNews.ts');
  const { getReport, reportSchema } = load('src/utils/newsArchive.ts');
  const story = { ...travelNews[0], published: '2027-01-20', through: '2027-01-21' };
  const before = new Date('2027-01-20T04:59:59Z');
  assert.equal(newsArchive([story], before).length, 0);
  assert.equal(currentNews([story], before).length, 0);
  assert.equal(newsArchive([story], new Date('2027-01-20T05:00:00Z'))[0].archived, false);
  const after = new Date('2027-01-22T05:00:00Z');
  assert.equal(newsArchive([story], after)[0].archived, true);
  assert.equal(currentNews([story], after).length, 0);
  for (const bad of ['__proto__', 'toString', 'not-published', '../amtrak-floridian-2027']) assert.equal(getReport(bad, after), undefined);
  for (const item of travelNews) {
    const when = new Date(item.through + 'T18:00:00Z');
    const old = getReport(item.id, new Date(when.getTime() + 86400000));
    assert.equal(old.story.archived, true);
    assert.equal(getReport(item.id, when).story.archived, false);
    assert.ok(old.related.every(entry => entry.id !== item.id));
    const schema = reportSchema(old);
    assert.equal(schema.datePublished, item.published);
    assert.equal(schema.url, new URL(newsHref(item.id), page).href);
    assert.equal(schema.citation[0].url, item.source.href);
    assert.equal(schema.citation[0][item.source.updated ? 'dateModified' : 'datePublished'], item.source.date);
  }
});

test('archive events distinguish feed, archive and related links with editorial fields only', () => {
  const calls = [];
  const { newsNavigation } = load('src/utils/trackNews.ts', {
    require: () => ({ sendGAEvent: (type, name, fields) => calls.push([name, { ...fields }]) }),
  });
  const item = travelNews[0];
  newsNavigation('feed').onClick({ type: 'click', button: 0 });
  newsNavigation('feed', item).onClick({ type: 'click', button: 0, defaultPrevented: true });
  newsNavigation('archive', item).onAuxClick({ type: 'auxclick', button: 2 });
  newsNavigation('archive', item).onAuxClick({ type: 'auxclick', button: 1 });
  newsNavigation('related', item).onClick({ type: 'click', button: 0 });
  const props = { tool: 'news', news_id: item.id, news_category: item.category };
  assert.deepEqual(calls, [
    ['news_archive_open', { tool: 'news', origin: 'feed' }],
    ['news_article_open', { ...props, origin: 'archive' }],
    ['news_article_open', { ...props, origin: 'related' }],
  ]);
});

test('the December edition preserves original URLs and separates the winter guide from time-sensitive news', () => {
  const { getReport, reportSchema } = load('src/utils/newsArchive.ts');
  const ids = ['amtrak-floridian-2027', 'philadelphia-shannon-2027', 'montreal-igloofete-2027',
    'downeaster-january-2027', 'shenandoah-road-alerts', 'badwater-road-december-2026',
    'seattle-singapore-2027', 'nyc-hotel-week-2027'];
  for (const id of ids) {
    const report = getReport(id, new Date('2026-12-26T21:00:00Z'));
    const { story } = report;
    const markup = reportSchema(report);
    assert.equal(story.aiDrafted, true);
    assert.match(story.photo.credit, /, [0-9]{4} · (CC0|Public domain)$/);
    assert.equal(markup.datePublished, '2026-12-26');
    assert.equal(markup.url, 'https://www.thewandered.com/travel-news/' + id);
    assert.equal(markup['@type'], id === 'shenandoah-road-alerts' ? 'Article' : 'NewsArticle');
    if (id === 'shenandoah-road-alerts') {
      assert.match(story.title, /check Skyline Drive closures/);
      assert.equal(markup.citation[0].dateModified, '2026-12-10');
      assert.equal(markup.dateModified, undefined);
    }
  }
});

test('expired sale actions also leave the citations while permanent announcement links remain', () => {
  const { getReport, reportSchema } = load('src/utils/newsArchive.ts');
  for (const item of travelNews.filter(story => story.category === 'Travel Deals')) {
    const active = getReport(item.id, new Date(item.through + 'T18:00:00Z'));
    const retired = getReport(item.id, new Date(Date.parse(item.through + 'T18:00:00Z') + 86400000));
    assert.ok(reportSchema(retired).citation.some(c => c.url === item.source.href));
    for (const action of item.links.filter(link => link.kind === 'source')) {
      assert.ok(reportSchema(active).citation.some(c => c.url === action.href));
      assert.ok(!reportSchema(retired).citation.some(c => c.url === action.href));
    }
  }
});
