const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { imageDimensions } = require('../scripts/lib/seo-release-audit.cjs');
const load = require('./helpers/load-ts.cjs');
const { travelNews } = load('src/defaultData/travelNews.ts');
const news = load('src/utils/travelNews.ts');
const archive = load('src/utils/newsArchive.ts');

const now = new Date('2026-12-27T12:00:00Z');
const copy = require('./fixtures/news-copy.cjs');
const storyId = href => 'test-flight-' + require('node:crypto').createHash('sha256').update(href).digest('hex').slice(0, 10);
const story = {
  id: storyId('https://blueskypit.com/winter/'), title: 'New flights out of Pittsburgh', category: 'Flights', country: 'United States',
  published: '2026-12-27', through: '2026-12-28', aiDrafted: true, autoPublished: true, format: 'news',
  summary: copy.summary, links: [],
  photo: { src: '/social/travel-resources.png', alt: 'The Wandered Travel Resources', credit: 'The Wandered', href: news.newsPolicyPath },
  source: { name: 'Pittsburgh International Airport', date: '2026-12-26', href: 'https://blueskypit.com/winter/' },
};
const details = { description: copy.description, sections: copy.sections };
const publication = { story, details };

function inventory(readPublished, console = global.console, fetcher, env = {}) {
  return load('src/services/newsEdition.ts', {
    console, process: { env },
    fetch: fetcher || (async () => Response.json({ version: 1, published: await readPublished(), snapshot: null })),
    require(id) {
      if (id === 'server-only') return {};
      if (id === 'node:crypto') return require(id);
      if (id === '@/utils/travelNews') return news;
      if (id === '@/defaultData/newsPublishers.json') return require('../src/defaultData/newsPublishers.json');
      if (id === '@/defaultData/travelNews') return { travelNews };
      if (id === '@/utils/newsArchive') return archive;
      if (id === '@/utils/newsRules.js') return require('../src/utils/newsRules.js');
      throw new Error(id);
    },
  }).readEdition;
}

test('the same published edition drives reports, related links, feed and official deduplication until withdrawal', async () => {
  const { selectNotices } = load('src/services/officialNews.ts', {
    require(id) {
      if (id === '@/utils/travelNews') return news;
      if (id.startsWith('@/')) return require('../src/' + id.slice(2));
      return require(id);
    },
  });
  const feed = { version: 1, items: [{
    title: 'New service at PIT', publisher: 'pit', url: story.source.href, category: story.category,
    date: story.source.date, checkedAt: now.toISOString(),
  }] };
  let current = [publication];
  const readEdition = inventory(async () => current);
  const edition = await readEdition(now);
  const report = archive.getReport(story.id, now, edition);
  assert.equal(report.description, details.description);
  assert.equal(report.story.autoPublished, true);
  assert.equal(archive.reportSchema(report).citation[0].url, story.source.href);
  const sister = travelNews.find(item => item.category === story.category);
  assert.ok(archive.getReport(sister.id, now, edition).related.some(item => item.id === story.id));
  assert.equal(selectNotices(feed, edition.stories, now).length, 0);
  assert.ok(news.currentNews(edition.stories, now).some(item => item.id === story.id));

  const later = new Date('2026-12-29T12:00:00Z');
  assert.ok(archive.getReport(story.id, later, edition).story.archived);
  assert.ok(!news.currentNews(edition.stories, later).some(item => item.id === story.id));

  current = [];
  const withdrawn = await readEdition(now);
  assert.equal(archive.getReport(story.id, now, withdrawn), undefined);
  assert.equal(selectNotices(feed, withdrawn.stories, now).length, 1);
  assert.equal(archive.details[story.id], undefined);
});

test('HTML and incremental pages share the desk edition across 21 + 50 + remaining stories', async () => {
  const published = Array.from({ length: 75 }, (_, i) => ({
    story: { ...story, id: storyId('https://blueskypit.com/route-' + i + '/'), title: story.title + ' route ' + i,
      source: { ...story.source, href: 'https://blueskypit.com/route-' + i + '/' } },
    details,
  }));
  const edition = inventory(async () => published);
  const { readNewsPage } = load('src/services/newsArchivePage.ts', {
    require(id) {
      if (id === '@/services/newsEdition') return { readEdition: () => edition(now) };
      if (id === '@/utils/travelNews') return news;
      if (id === '@/utils/newsPagination') return load('src/utils/newsPagination.ts');
      throw new Error(id);
    },
  });
  const address = { filter: 'Flights', page: 1 };
  const first = await readNewsPage(address);
  assert.equal(first.cards.length, 11);
  assert.equal(first.rows.length, 10);
  assert.ok(first.cards.every(card => card.automatic && card.photo === null));
  assert.equal(first.cards[0].description, details.description);
  const cursor = first.rows.at(-1).id;
  const next = await readNewsPage({ ...address, page: 2 }, cursor);
  assert.equal(next.rows.length, 50);
  assert.deepEqual(next.rows, (await readNewsPage({ ...address, page: 2 })).rows);
  const last = await readNewsPage({ ...address, page: 3 }, next.rows.at(-1).id);
  assert.equal(last.remaining, 0);
  const all = [...first.cards, ...first.rows, ...next.rows, ...last.rows];
  assert.equal(new Set(all.map(row => row.id)).size, all.length);
  assert.equal(all.filter(row => row.automatic).length, published.length);
  assert.ok(all.every(row => !('sections' in row || 'notice' in row || 'reason' in row)));
  published.splice(published.findIndex(entry => entry.story.id === cursor), 1);
  assert.equal(await readNewsPage({ ...address, page: 2 }, cursor), undefined);
});

test('a generic social card is a real PNG but not a photograph of the event', () => {
  const image = archive.heroImage(story);
  assert.equal(image.type, 'image/png');
  const bytes = fs.readFileSync(path.join(__dirname, '../public', new URL(image.url).pathname));
  assert.deepEqual(imageDimensions(bytes, image.type), [image.width, image.height]);
  assert.equal(news.hasNewsPhoto(story.photo), false);
  assert.equal(news.newsSection([story], 'https://www.thewandered.com/travel-resources').hasPart[0].image, undefined);
  assert.equal(archive.reportSchema({ story, ...details, actions: [] }).image, undefined);
});

test('new entries cannot replace a permanent route, duplicate a source or shadow an existing title', async () => {
  const old = travelNews[0];
  const colliding = [{ id: old.id }, { title: old.title.toUpperCase() }, { source: old.source }]
    .map(override => ({ story: { ...story, ...override }, details }));
  const edition = await inventory(async () => [...colliding, publication, publication])(now);
  assert.equal(edition.stories.length, travelNews.length + 1);
  assert.equal(edition.details[old.id], archive.details[old.id]);
  assert.equal(edition.stories.at(-1).id, story.id);
});

test('a storage failure retains the original edition without reporting private data', async () => {
  const messages = [];
  const edition = await inventory(async () => { throw new Error('private text'); }, { error: text => messages.push(text) })(now);
  assert.equal(edition.stories.length, travelNews.length);
  assert.equal(edition.details, archive.details);
  assert.ok(messages.length);
  assert.doesNotMatch(messages.join(' '), /private text/);
});

test('only a public uncredentialed GET can supply both publications and notices', async () => {
  const seen = [];
  const snapshot = { version: 1, items: [] };
  const read = inventory(null, console, async (url, options) => {
    seen.push({ url, options });
    return Response.json({ version: 1, published: [publication], snapshot });
  });
  const edition = await read(now);
  assert.equal(edition.complete, true);
  assert.equal(edition.snapshot.version, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://www.thewandered.com/blog/api/travel-news/public');
  assert.equal(seen[0].options.redirect, 'error');
  assert.equal(seen[0].options.cache, 'no-store');
  assert.equal(seen[0].options.credentials, 'omit');
  assert.ok(seen[0].options.signal instanceof AbortSignal);
  assert.deepEqual(Object.keys(seen[0].options.headers), ['Accept']);

  for (const url of ['https://example.org/blog/api/travel-news/desk', 'https://key@example.org/blog/api/travel-news/public']) {
    const bad = await inventory(null, { error() {} }, async () => seen.push('bad'), { TRAVEL_NEWS_PUBLIC_URL: url })(now);
    assert.equal(bad.complete, false);
  }
  assert.equal(seen.length, 1);
});

test('invalid responses leave the originals available and signal an incomplete edition', async () => {
  for (const response of [
    Response.json({ version: 1, published: [publication], snapshot: null }, { status: 503 }),
    Response.json({ version: 2, published: [publication], snapshot: null }),
    Response.json({ mode: 'manual', items: [publication] }),
    new Response('broken', { headers: { 'Content-Type': 'application/json' } }),
    new Response('<html>Redirect</html>'),
  ]) {
    const data = await inventory(null, { error() {} }, async () => response)(now);
    assert.equal(data.complete, false);
    assert.equal(data.stories.length, travelNews.length);
    assert.equal(data.snapshot, null);
  }
});

test('a bad row cannot suppress a valid story or introduce non-public fields, URLs or draft text', async () => {
  const rejected = [
    null, { ...publication, status: 'draft' }, { ...publication, status: 'withdrawn' },
    { ...publication, details: { ...details, sections: [null, null] } },
    ...[{ aiDrafted: false }, { published: '2026-12-28' }, { through: '2027-01-26' },
      { id: 'unmatched-0000000000' }, { title: 'Bad <script>story copied from outside</script>' },
      { source: { ...story.source, href: 'https://untrusted.example/news/' } }]
      .map(override => ({ story: { ...story, ...override }, details })),
  ];
  const row = {
    story: { ...story, reason: 'private reason', links: [{ href: 'https://other.invalid' }], photo: null },
    details: { ...details, references: [{ href: 'https://other.invalid' }] },
  };
  const data = await inventory(async () => [...rejected, row])(now);
  assert.equal(data.stories.length, travelNews.length + 1);
  assert.equal(data.complete, false);
  assert.equal(data.stories.at(-1).links[0].href, '/live-flights-map');
  assert.doesNotMatch(JSON.stringify(data), /other\.invalid|private reason|untrusted\.example/);
});

test('a newly registered publisher reaches the archive and detail page only on its own origin', async () => {
  const href = 'https://news.delta.com/seasonal-service';
  const source = { name: 'Delta Air Lines', date: story.source.date, href };
  const updated = { ...story, source, id: storyId(href) };
  const read = inventory(async () => [{ story: updated, details }]);
  const edition = await read(now);
  assert.equal(edition.complete, true);
  assert.ok(news.newsArchive(edition.stories, now).some(row => row.id === updated.id));
  const report = archive.getReport(updated.id, now, edition);
  assert.equal(report.story.autoPublished, true);
  assert.equal(report.story.source.href, href);
  for (const name of ['Unknown airline', 'Alaska Airlines']) {
    const invalid = { ...updated, source: { ...source, name } };
    const rejected = await inventory(async () => [{ story: invalid, details }])(now);
    assert.equal(rejected.complete, false);
    assert.equal(archive.getReport(updated.id, now, rejected), undefined);
  }
});
