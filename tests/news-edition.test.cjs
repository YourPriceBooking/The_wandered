const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { imageDimensions } = require('../scripts/lib/seo-release-audit.cjs');
const load = require('./helpers/load-ts.cjs');
const { travelNews } = load('src/defaultData/travelNews.ts');
const news = load('src/utils/travelNews.ts');
const archive = load('src/utils/newsArchive.ts');
const covers = load('src/utils/newsCovers.ts');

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
      if (id === '@/utils/newsTools') return load('src/utils/newsTools.ts');
      if (id === '@/utils/newsCovers') return covers;
      if (id === '@/defaultData/newsContextReferences.json') return require('../src/defaultData/newsContextReferences.json');
      if (id === '@/defaultData/newsPublishers.json') return require('../src/defaultData/newsPublishers.json');
      if (id === '@/defaultData/travelNews') return { travelNews };
      if (id === '@/utils/newsArchive') return archive;
      if (id === '@/utils/newsRules.js') return require('../src/utils/newsRules.js');
      if (id === '@/utils/newsReadingRules.js') return require('../src/utils/newsReadingRules.js');
      throw new Error(id);
    },
  }).readEdition;
}

test('optional reading stays in active report copy, outside actions, citations and the story brief', async () => {
  const reading = { postId: '6b01b410e75e067d2857903f', path: '/usa/new-york-city-in-a-day-a-free-statue-of-liberty-view',
    anchor: 'Statue of Liberty', section: 0, paragraph: 0 };
  const paragraph = 'In New York City, you can see the Statue of Liberty from the Staten Island Ferry.';
  const sections = [{ heading: 'Planning the boat trip', paragraphs: [paragraph] }, details.sections[1]];
  const read = (hint, override = {}) => inventory(async () => [{
    story: { ...story, ...override }, details: { ...details, sections, reading: hint },
  }])(now);
  const edition = await read(reading);
  const report = archive.getReport(story.id, now, edition);
  assert.deepEqual({ ...report.reading }, reading);
  assert.equal(report.sections[0].paragraphs[0], paragraph);
  assert.ok(!JSON.stringify(report.story).includes(reading.path));
  assert.ok(!JSON.stringify(archive.reportSchema(report)).includes(reading.path));
  for (const [hint, override] of [
    [reading, { autoPublished: false }], [reading, { category: 'Travel Alerts' }],
    [{ ...reading, path: '//example.org/trip' }], [{ ...reading, anchor: 'unrelated anchor' }],
    [{ ...reading, section: 9 }], [{ ...reading, postId: 'invalid' }], [null],
  ]) {
    const result = await read(hint, override);
    assert.equal(result.complete, true);
    const plain = archive.getReport(story.id, now, result);
    assert.equal(plain.reading, undefined);
    assert.equal(plain.sections[0].paragraphs[0], paragraph);
  }
});

test('the same published edition drives reports, related links, feed and official deduplication until withdrawal', async () => {
  const { selectNotices } = load('src/services/officialNews.ts', {
    require(id) {
      if (id === '@/utils/travelNews') return news;
      if (id === '@/utils/newsCovers') return covers;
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
      if (id === '@/services/travelWindows') return load('src/services/travelWindows.ts', {
        require(name) {
          if (name === '@/utils/newsRules.js') return require('../src/utils/newsRules.js');
          if (name === '@/defaultData/newsPublishers.json') return require('../src/defaultData/newsPublishers.json');
          throw new Error(name);
        },
      });
      if (id === '@/services/newsEdition') return { readEdition: () => edition(now) };
      if (id === '@/utils/travelNews') return news;
      if (id === '@/utils/newsCovers') return covers;
      if (id === '@/utils/newsPagination') return load('src/utils/newsPagination.ts');
      throw new Error(id);
    },
  });
  const address = { filter: 'Flights', page: 1 };
  const first = await readNewsPage(address);
  assert.equal(first.cards.length, 11);
  assert.equal(first.rows.length, 10);
  assert.ok(first.cards.every(card => card.automatic && card.covers.length === 0));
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
  assert.equal(data.stories.at(-1).links[0].href, '/live-flights-map?airport=PIT');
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

const approvedPhoto = {
  provider: 'commons', src: '/travel-news/photos/' + 'ab'.repeat(32) + '.webp',
  width: 1200, height: 675, title: 'Pittsburgh from above',
  alt: 'Pittsburgh airport terminal seen from the air', caption: 'An earlier view of the airport terminal.',
  credit: 'Example photographer', href: 'https://commons.wikimedia.org/wiki/File:Pittsburgh_from_above.jpg',
  license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
};

function photoEdition(photo) {
  return inventory(async () => [{ story: { ...story, photo }, details }])(now);
}

test('a later photo update preserves the report and uses one licensed hero for sharing, schema and travel tools', async () => {
  const { pageMetadata } = load('src/utils/seoMetadata.ts');
  const source = 'https://www.thewandered.com';
  const before = archive.getReport(story.id, now, await photoEdition(null));
  for (const photo of [
    approvedPhoto,
    { ...approvedPhoto, href: story.source.href, provider: 'publisher', license: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  ]) {
    const edition = await photoEdition({ ...photo, privateNote: 'Do not publish', originalBytes: 'private' });
    assert.ok(edition.complete);
    const report = archive.getReport(story.id, now, edition);
    assert.equal(report.story.id, before.story.id);
    assert.equal(report.story.published, before.story.published);
    assert.deepEqual(structuredClone(report.sections), structuredClone(before.sections));
    assert.deepEqual({ ...report.story.photo }, photo);
    const image = archive.heroImage(report.story);
    assert.deepEqual({ ...image }, { url: source + photo.src, width: 1200, height: 675, type: 'image/webp', alt: photo.alt });
    const metadata = pageMetadata({ title: story.title, description: report.description, path: news.newsHref(report.story), image });
    assert.equal(metadata.openGraph.images[0].url, image.url);
    assert.equal(metadata.twitter.images[0].url, image.url);
    const [linked] = archive.reportSchema(report).image;
    assert.equal(linked['@type'], 'ImageObject');
    assert.equal(linked.contentUrl, image.url);
    assert.equal(linked.license, photo.licenseUrl);
    assert.equal(linked.isBasedOn, photo.href);
    assert.equal(linked.name, photo.title);
    assert.equal(linked.caption, photo.caption);
    assert.ok(linked.creditText.includes(photo.credit));
    assert.match(linked.creditText, /Cropped/);
    assert.equal(news.newsSection([report.story], source + '/travel-resources').hasPart[0].image.contentUrl, image.url);
    assert.doesNotMatch(JSON.stringify(report), /privateNote|originalBytes|Do not publish/);
  }
});

test('incomplete attribution, spoofed origins and unsafe image paths discard only the photo', async () => {
  for (const override of [
    { alt: '' }, { credit: ' ' }, { credit: 'private@example.com' }, { title: undefined }, { caption: '<script>' }, { title: 'x'.repeat(181) },
    { width: 1199 }, { height: 630 }, { license: 'CC BY-NC 4.0' }, { license: 'CC BY 4.0' },
    { licenseUrl: approvedPhoto.licenseUrl + '?tracking=1' }, { provider: 'unknown' },
    { src: 'https://untrusted.example/cover.webp' }, { src: '/travel-news/large/file.jpg' },
    { src: approvedPhoto.src.replace('.webp', '-768.webp') }, { src: approvedPhoto.src + '?next=secret' },
    { href: 'https://commons.wikimedia.org@untrusted.example/wiki/File:A.jpg' },
    { href: 'https://commons.wikimedia.org/wiki/File:%2e%2e%2fA.jpg' },
    { href: 'https://commons.wikimedia.org/wiki/File:Bad%Z0.png' },
    { provider: 'publisher', href: story.source.href + 'unapproved' },
  ]) {
    const edition = await photoEdition({ ...approvedPhoto, ...override });
    assert.ok(edition.complete);
    const report = archive.getReport(story.id, now, edition);
    assert.equal(report.story.photo, null);
    assert.equal(archive.reportSchema(report).image, undefined);
    assert.equal(archive.heroImage(report.story), undefined);
  }
});

const drawing = {
  provider: 'illustration', src: '/travel-news/photos/' + '8a'.repeat(32) + '.webp',
  width: 1200, height: 675, alt: 'A passenger jet flying over the city.',
  caption: 'An illustration of air travel.', credit: 'The Wandered', href: news.newsPolicyPath,
};

test('story-specific illustrations are disclosed on every surface and never represented as licensed photos', async () => {
  const edition = await photoEdition({ ...drawing, internalPrompt: 'private' });
  const report = archive.getReport(story.id, now, edition);
  const cover = report.story.photo;
  assert.equal(cover.src, drawing.src);
  assert.match(cover.alt, /^AI illustration/);
  assert.equal(archive.heroImage(report.story).alt, cover.alt);
  assert.equal(news.licensedPhoto(cover), false);
  const image = archive.reportSchema(report).image[0];
  assert.equal(image.contentUrl, 'https://www.thewandered.com' + drawing.src);
  assert.equal(image.creditText, 'AI illustration · The Wandered');
  assert.equal(image.license, undefined);
  assert.equal(image.isBasedOn, undefined);
  assert.equal(news.newsSection([report.story], 'https://www.thewandered.com/travel-resources').hasPart[0].image.creditText,
    image.creditText);
  assert.doesNotMatch(JSON.stringify(report), /internalPrompt|private/);
  for (const invalid of [null, story.photo, ...[
    { width: 768 }, { src: '/travel-news/covers/hotel.webp' }, { caption: '<script>' }, { alt: '' },
    { href: 'https://example.org/' }, { credit: 'Not the publisher' }, { license: 'CC0 1.0' },
  ].map(override => ({ ...drawing, ...override }))]) {
    const fallback = archive.getReport(story.id, now, await photoEdition(invalid));
    assert.equal(fallback.story.photo, null);
  }
});

test('the reviewed Portland photo is pinned to one verified source and takes precedence over drawings', async () => {
  const id = 'to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-year-acf65f4a75';
  const source = { name: 'TriMet', date: '2026-12-29',
    href: 'https://news.trimet.org/2026/12/to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-years-eve/' };
  const item = { ...story, id, source, title: 'TriMet offers free New Year’s Eve rides and later MAX service',
    category: 'Travel Deals', summary: 'In Portland, TriMet will offer rides on buses, MAX trains and other services on New Year’s Eve.',
    published: '2026-12-30', through: '2026-12-31' };
  const date = new Date('2026-12-30T12:00:00Z');
  for (const photo of [null, story.photo, drawing]) {
    const edition = await inventory(async () => [{ story: { ...item, photo }, details }])(date);
    const report = archive.getReport(id, date, edition);
    assert.equal(report.story.photo.src, '/travel-news/covers/trimet.webp');
    const image = archive.reportSchema(report).image[0];
    assert.equal(image.license, 'https://creativecommons.org/licenses/by/4.0/');
    assert.match(image.creditText, /Truflip99/);
    assert.equal(archive.heroImage(report.story).url, image.contentUrl);
  }
  for (const change of [{ id: story.id }, { source: story.source }]) {
    assert.equal(covers.primaryCover({ ...item, ...change }), null);
  }
  const options = covers.coverChoices({ ...item, photo: approvedPhoto });
  assert.deepEqual(Array.from(options, p => p.src), [approvedPhoto.src, '/travel-news/covers/trimet.webp']);
});

test('secondary sources require an approved topic, publisher, exact URL and label in both HTML data and schema', async () => {
  const rows = require('../src/defaultData/newsContextReferences.json');
  const { href, label } = rows.find(r => r.href.startsWith('https://flypittsburgh.com/'));
  const match = { ...story, title: 'New flights from Pittsburgh International Airport to Sample Bay' };
  const read = async (references, candidate = match) => {
    const edition = await inventory(async () => [{ story: candidate, details: { ...details, references } }])(now);
    const result = archive.getReport(story.id, now, edition);
    assert.ok(result);
    return result;
  };
  const approved = await read([{ href, label, privateData: 'omit' }]);
  assert.deepEqual(structuredClone(approved.references), [{ label, href }]);
  assert.ok(archive.reportSchema(approved).citation.some(c => c.url === href));
  for (const refs of [[{ href: href + '?x', label }], [{ href, label: 'Promotion' }], [{ href: 'javascript:alert(1)', label }],
    [{ href, label }, { href, label }], [null], [rows[0]], 'invalid']) {
    const result = await read(refs);
    assert.equal(result.references, undefined);
    assert.equal(archive.reportSchema(result).citation.length, 1);
  }
  assert.equal((await read([{ href, label }], story)).references, undefined);
  assert.equal((await read([{ href, label }], { ...match, category: 'Travel Alerts' })).references, undefined);
});

test('all newly verified regional publishers can reach the public archive but a substituted origin cannot', async () => {
  const publishers = require('../src/defaultData/newsPublishers.json').filter(p => p.country);
  assert.equal(publishers.length, 20);
  const records = publishers.map((p, i) => {
    const href = new URL('public-news-' + p.id + '/', p.url).href;
    return { story: { ...story, id: storyId(href), title: 'Visitor transport changes for route ' + i,
      country: p.country, source: { ...story.source, name: p.name, href } }, details };
  });
  const edition = await inventory(async () => records)(now);
  for (const record of records) {
    const article = archive.getReport(record.story.id, now, edition);
    assert.equal(article.story.source.href, record.story.source.href);
    assert.equal(archive.reportSchema(article).citation[0].url, record.story.source.href);
  }
  const bad = structuredClone(records[0]);
  bad.story.source.name = records[1].story.source.name;
  const rejected = await inventory(async () => [bad])(now);
  assert.equal(archive.getReport(bad.story.id, now, rejected), undefined);
});

test('SMRT publication keeps its encoded source and citation only with the matching URL hash and publisher', async () => {
  const href = 'https://www.smrt.com.sg/news-publications/newsroom/service-announcements/last-bus-train-timings-extension-for-christmas-eve-and-new-year%E2%80%99s-eve-2026/';
  const id = 'last-bus-train-timings-extension-for-christmas-eve-and-new-years-32a20285b6';
  const at = new Date('2026-12-11T16:00:00Z');
  const source = { name: 'SMRT Singapore', date: '2026-12-11', href };
  const valid = { ...story, id, title: 'Singapore extends Christmas Eve and New Year’s Eve services',
    category: 'Destinations', country: 'Singapore', published: source.date, through: '2026-12-12', source };
  const read = candidate => inventory(async () => [{ story: candidate, details }])(at);
  const report = archive.getReport(id, at, await read(valid));
  assert.equal(report.story.source.href, href);
  assert.equal(archive.reportSchema(report).citation[0].url, href);
  const other = href.replace('.sg/', '.sg.example/');
  for (const bad of [
    { ...valid, id: id.slice(0, -1) + '0' },
    { ...valid, source: { ...source, href: href.replace('2026/', '2027/') } },
    { ...valid, source: { ...source, name: 'SBS Transit' } },
    { ...valid, id: storyId(other), source: { ...source, href: other } },
  ]) assert.equal(archive.getReport(bad.id, at, await read(bad)), undefined);
});

const asiaPublishers = require('../src/defaultData/newsPublishers.json');
const asiaCheck = '2026-12-31T17:10:00.000Z';
const asiaTimes = [new Date(asiaCheck), new Date('2027-01-01T04:59:59.999Z'), new Date('2027-01-01T05:00:00.000Z')];
const asiaCards = [
  ['sgsmrt', 'https://www.smrt.com.sg/news-publications/newsroom/service-announcements/new-bus-route/', '2026-12-31T17:05:00Z'],
  ['beritajakarta', 'https://www.beritajakarta.id/en/read/63123/holiday-service', '2026-12-31T17:00:00.5Z'],
  ['tat', 'https://www.tatnews.org/2027/01/holiday-updates/'],
].map(([publisher, url, exactAt]) => ({
  publisher, url, category: 'Destinations', title: 'New holiday routes from ' + publisher,
  date: '2027-01-01', checkedAt: asiaCheck, ...(exactAt && { exactAt }),
}));
const crossReport = ({ publisher, url, date, title, category, checkedAt, exactAt }) => {
  const { name, country } = asiaPublishers.find(p => p.id === publisher);
  return { story: { ...story, id: storyId(url), published: '2026-12-31', through: '2027-01-03', title, category, country,
    source: { name, href: url, date, checkedAt, exactAt } }, details };
};

test('Singapore, Jakarta and Thailand survive local New Year through NY midnight, with original citation days', async () => {
  const entries = asiaCards.map(crossReport);
  const read = inventory(async () => entries);
  for (const at of asiaTimes) {
    const edition = await read(at);
    assert.equal(edition.complete, true);
    for (const { story: item } of entries) {
      const report = archive.getReport(item.id, at, edition);
      assert.equal(report.story.published, '2026-12-31');
      assert.equal(report.story.source.date, '2027-01-01');
      assert.ok(news.currentNews(edition.stories, at).some(r => r.id === item.id));
      const schema = archive.reportSchema(report);
      assert.equal(schema.datePublished, '2026-12-31');
      assert.equal(schema.citation[0].datePublished, '2027-01-01');
      assert.doesNotMatch(JSON.stringify(schema), /exactAt|checkedAt|localDateCheckedAt|T17:05/);
    }
  }
  const beforeCheck = new Date(Date.parse(asiaCheck) - 1);
  assert.equal((await read(beforeCheck)).complete, false);
  const { stories } = await read(asiaTimes[0]);
  assert.ok(!news.newsArchive(stories, beforeCheck).some(r => entries.some(p => p.story.id === r.id)));
  const later = new Date('2027-01-04T05:00:00Z');
  assert.ok(archive.getReport(entries[0].story.id, later, await read(later)).story.archived);
});

test('a cross-day report needs UTC proof for that issuer, even after New York catches up', async () => {
  const changes = [
    { checkedAt: undefined, localDateCheckedAt: 1 }, { checkedAt: '2027-01-01T05:00:00Z' },
    { checkedAt: '2026-12-31T17:10:00' }, { checkedAt: '2026-12-31T24:00:00Z' },
    { exactAt: '2026-12-31T17:10:00.001Z' }, { exactAt: '2026-12-31T15:59:59.999Z', zone: 'Asia/Tokyo' },
    { date: '2027-01-02' }, { exactAt: null }, { exactAt: '2026-12-31T17:05:00+00:00' },
    { exactAt: undefined, checkedAt: '2026-12-31T15:59:59.999Z' },
  ];
  const batch = changes.map(change => {
    const entry = crossReport(asiaCards[0]);
    Object.assign(entry.story.source, change);
    return entry;
  });
  const sameDay = crossReport(asiaCards[0]);
  sameDay.story.published = '2027-01-01';
  sameDay.story.source.exactAt = '2027-01-01T05:00:01Z';
  batch.push(sameDay);
  const read = inventory(async () => [...batch, publication]);
  for (const at of [asiaTimes[0], asiaTimes[2]]) {
    const edition = await read(at);
    assert.equal(edition.complete, false);
    assert.equal(edition.stories.length, travelNews.length + 1);
    assert.equal(edition.stories.at(-1).id, story.id);
  }
});

test('official notices cross New Year without a guessed hour and retain the 24h TTL and URL deduplication', () => {
  const { selectNotices } = load('src/services/officialNews.ts', {
    require(id) {
      if (id === '@/utils/travelNews') return news;
      if (id.startsWith('@/')) return require('../src/' + id.slice(2));
      return require(id);
    },
  });
  const list = (items, at, stories = []) => selectNotices({ version: 1, items }, stories, at);
  const bad = [
    { ...asiaCards[0], exactAt: '2026-12-31T17:10:00.001Z' },
    { ...asiaCards[1], exactAt: '2026-12-31T16:59:59Z' },
    { ...asiaCards[2], checkedAt: '2026-12-31T16:59:59Z' },
    { ...asiaCards[2], publisher: 'pit', url: story.source.href },
  ];
  for (const at of asiaTimes) {
    assert.equal(list(asiaCards, at).length, 3);
    assert.equal(list(asiaCards, at, [crossReport(asiaCards[0]).story]).length, 2);
    assert.equal(list(bad, at).length, 0);
  }
  assert.equal(list(asiaCards, new Date(Date.parse(asiaCheck) + 86400000)).length, 0);
});

test('all publisher clocks resolve and NY midnight follows both DST changes', () => {
  const zones = require('../src/defaultData/newsZones.json');
  assert.deepEqual(Object.keys(zones).sort(), asiaPublishers.map(p => p.id).sort());
  for (const zone of new Set(Object.values(zones))) assert.ok(new Intl.DateTimeFormat('sv-SE', { timeZone: zone }));
  for (const [usDay, singapore, midnight] of [
    ['2027-03-14', '2027-03-15', '2027-03-15T04:00:00Z'],
    ['2027-11-07', '2027-11-08', '2027-11-08T05:00:00Z'],
  ]) {
    const check = ms => news.localDateCheck('sgsmrt', singapore, { checkedAt: new Date(ms).toISOString() }, usDay, new Date(ms));
    const boundary = Date.parse(midnight);
    assert.equal(check(boundary - 1), boundary - 1);
    assert.equal(check(boundary), undefined);
  }
});

test('verified timetable citation requires the same operator, unambiguous route, safe path and exact label', async () => {
  const href = 'https://wwww.septa.org/winter-route-12a/';
  const trip = { ...story, source: { href, date: '2026-12-26', name: 'SEPTA' }, id: storyId(href),
    category: 'Travel Alerts', title: 'SEPTA changes the timetable for Route 12A' };
  const ref = { label: 'Official timetable · Route 12A', href: 'https://wwww.septa.org/route-12a-timetable/' };
  const lookup = async (references, value = trip) => {
    const data = await inventory(async () => [{ story: value, details: { ...details, references } }])(now);
    const report = archive.getReport(value.id, now, data);
    assert.ok(report);
    return report;
  };
  const actual = await lookup([{ ...ref, private: 'never exposed' }]);
  assert.deepEqual(structuredClone(actual.references), [ref]);
  assert.equal(archive.reportSchema(actual).citation.filter(r => r.url === ref.href).length, 1);
  for (const change of [
    { href: 'https://wwww.septa.org/route-112a/' }, { href: 'https://wwww.septa.org/route-12/' },
    { href: 'https://wwww.septa.org/route-12a/?affiliate' }, { href: ref.href.replace('septa.org', 'septa.org.evil') },
    { href }, { href: href.slice(0, -1) }, { label: 'Buy tickets now' }, { label: 'Official timetable · Route 12' },
  ]) assert.equal((await lookup([{ ...ref, ...change }])).references, undefined);
  assert.equal((await lookup([ref, ref])).references, undefined);
  assert.equal((await lookup([ref], { ...trip, title: trip.title + ' and bus 99' })).references, undefined);
  assert.equal((await lookup([{ ...ref, href: 'https://blueskypit.com/route-12a/' }], { ...story, title: trip.title })).references, undefined);
});

test('Yosemite and SMRT 968 stay text-only for old placeholders, missing and invalid covers with unchanged copy and dates', async () => {
  const reports = require('./fixtures/desk-covered.json');
  const clock = new Date('2027-01-01T14:00:00Z');
  const { pageMetadata } = load('src/utils/seoMetadata.ts');
  for (const mode of ['legacy', 'absent', 'pending', 'forged']) {
    const rows = structuredClone(reports);
    for (const item of rows) {
      if (mode === 'absent') delete item.story.photo;
      if (mode === 'pending') Object.assign(item.story, { photo: null, coverPending: true });
      if (mode === 'forged') item.story.photo = { ...approvedPhoto, credit: 'Uncredited' };
    }
    const edition = await inventory(async () => rows)(clock);
    assert.equal(edition.complete, true);
    for (const row of reports) {
      const report = archive.getReport(row.story.id, clock, edition);
      assert.equal(report.story.photo, null);
      assert.equal(report.story.autoPublished, false);
      assert.equal(report.story.published, row.story.published);
      assert.deepEqual(structuredClone(report.sections), row.details.sections);
      assert.equal(covers.coverChoices(report.story).length, 0);
      assert.equal(archive.reportSchema(report).image, undefined);
      const metadata = pageMetadata({ title: report.story.title, description: report.description,
        path: news.newsHref(report.story), image: archive.heroImage(report.story) });
      assert.equal(metadata.openGraph.images.length, 0);
      assert.equal(metadata.twitter.images.length, 0);
      assert.equal(metadata.twitter.card, 'summary');
      assert.doesNotMatch(JSON.stringify([report, metadata]), /(?:park|bus)\.webp/);
    }
  }
});

test('reviewed archive WebPs are bound to their exact story ID, source, rights and credit', async () => {
  const reports = require('./fixtures/desk-covered.json');
  const reviewed = require('../src/defaultData/newsArchivePhotos.json');
  const clock = new Date('2027-01-01T14:00:00Z');
  for (const item of reports) {
    const pin = reviewed.find(p => p.storyId === item.story.id);
    assert.ok(pin);
    const other = reviewed.find(p => p !== pin);
    const photo = { ...approvedPhoto, src: pin.src, credit: pin.credit, href: pin.href, license: pin.license,
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', caption: 'Archive photo — a view of the site in 2021.' };
    const get = async override => {
      const data = await inventory(async () => [{ ...item, story: { ...item.story, photo: { ...photo, ...override } } }])(clock);
      return archive.getReport(item.story.id, clock, data).story.photo;
    };
    assert.equal((await get({})).src, pin.src);
    for (const change of [{ src: other.src, href: other.href, credit: other.credit }, { caption: 'Current conditions.' },
      { credit: 'Other photographer' }, { href: other.href },
      { license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' }]) {
      assert.equal(await get(change), null);
    }
    assert.equal(await get({ src: pin.src, provider: 'illustration' }), null);
    const replacement = await get({ ...approvedPhoto });
    assert.equal(replacement.src, approvedPhoto.src);
  }
});

test('the six pre-existing API paths survive edits and restoration while a new same-day report gets a headline URL', async () => {
  const existing = [
    ['yosemite-national-park-reopens-following-winter-storm-closure-2d05b86ce8', 'National Park Service',
      'https://www.nps.gov/yose/learn/news/yosemite-national-park-reopens-following-winter-storm-closure.htm'],
    ['introduction-of-bus-service-968-e992fbdd99', 'SMRT Singapore',
      'https://www.smrt.com.sg/news-publications/newsroom/service-announcements/introduction-of-bus-service-968/'],
    ['port-everglades-has-strong-fiscal-year-with-new-cruise-and-cargo-26a8656297', 'Port Everglades',
      'https://www.porteverglades.net/articles/post/port-everglades-has-strong-fiscal-year-2026/'],
    ['to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-year-acf65f4a75', 'TriMet',
      'https://news.trimet.org/2026/12/to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-years-eve/'],
    ['hyatt-regency-penang-opens-in-the-northern-peninsular-of-malaysi-70c7a58d2e', 'Hyatt Newsroom',
      'https://newsroom.hyatt.com/2026_12_29_Hyatt_Regency_Penang_Opens_In_Northern_Peninsular_Of_Malaysia'],
    ['vashon-will-return-to-seven-day-a-week-water-taxi-service-in-spr-2f19d7e073', 'King County Metro',
      'https://kingcountymetro.blog/2026/12/28/vashon-will-return-to-seven-day-a-week-water-taxi-service-in-spring-2027/'],
  ].map(([id, name, href]) => ({
    story: { ...story, id, title: 'Revised report from ' + name, source: { ...story.source, href, name } }, details,
  }));
  for (const rows of [existing, [], [...existing].reverse()]) {
    const edition = await inventory(async () => [...rows, publication])(now);
    assert.equal(edition.complete, true);
    assert.equal(news.newsHref(archive.getReport(story.id, now, edition).story), '/travel-news/new-flights-out-of-pittsburgh');
    for (const { story: original } of existing) {
      const report = archive.getReport(original.id, now, edition);
      if (!rows.length) {
        assert.equal(report, undefined);
        continue;
      }
      const path = '/travel-news/' + original.id;
      assert.equal(news.newsHref(report.story), path);
      assert.equal(archive.reportSchema(report).url, 'https://www.thewandered.com' + path);
    }
  }
});

test('published headline owns the public URL while old ID, dates and source stay intact', async () => {
  for (const [title, slug] of [
    ['Singapore’s bus 968 starts January 31', 'singapores-bus-968-starts-january-31'],
    ['Montréal–Québec: New Year’s trains in 2027', 'montreal-quebec-new-years-trains-in-2027'],
    ['Weekend flights to Sample Bay — Chat_GPT', 'weekend-flights-to-sample-bay'],
    ['Weekend flights to Sample Bay via ChatGPT.com', 'weekend-flights-to-sample-bay'],
    ['Weekend flights to Sample Bay ?utm_source=ChatGPT.com', 'weekend-flights-to-sample-bay'],
    ['Weekend flights to Sample Bay — 東京', 'weekend-flights-to-sample-bay-東京'],
  ]) {
    const row = { ...publication, story: { ...story, title, slug: '../bad?ref=untrusted' } };
    const edition = await inventory(async () => [row])(now);
    const report = archive.getReport(slug, now, edition);
    assert.equal(report.story.id, story.id);
    assert.equal(report.story.title, title);
    assert.equal(report.story.published, story.published);
    assert.equal(report.story.source.href, story.source.href);
    assert.ok(report.related.every(other => other.id !== story.id));
    const path = '/travel-news/' + encodeURIComponent(slug);
    assert.equal(news.newsHref(archive.getReport(story.id, now, edition).story), path);
    const url = 'https://www.thewandered.com' + path;
    assert.equal(archive.reportSchema(report).url, url);
    assert.equal(archive.archiveSchema([report.story]).mainEntity.itemListElement[0].url, url);
    const part = news.newsSection([report.story], 'https://www.thewandered.com/travel-resources').hasPart[0];
    assert.equal(part.url, url);
    assert.ok(part['@id'].endsWith('#news-' + slug));
    assert.equal(archive.getReport(slug, new Date('2027-01-01T12:00:00Z'), edition).story.archived, true);
  }
});

test('headline collisions keep distinct destinations across API order and protect handwritten paths', async () => {
  const row = (path, title) => {
    const href = 'https://blueskypit.com/' + path + '/';
    return { story: { ...story, id: storyId(href), title, source: { ...story.source, href } }, details };
  };
  const first = row('alpha', 'New service to Montréal!');
  const second = row('beta', 'New service to Montreal');
  const other = row('another', 'Badwater Road December 2026');
  for (const batch of [[first, second, other], [other, second, first]]) {
    const edition = await inventory(async () => batch)(now);
    const paths = new Set(edition.stories.map(news.newsHref));
    assert.equal(paths.size, edition.stories.length);
    for (const item of batch) {
      const { slug } = archive.getReport(item.story.id, now, edition).story;
      assert.doesNotMatch(slug, /-[0-9a-f]{10}$|chat[-_]?gpt|[?#]/i);
      assert.equal(archive.getReport(slug, now, edition).story.id, item.story.id);
    }
    assert.equal(archive.getReport('new-service-to-montreal', now, edition).story.id, first.story.id);
    assert.equal(archive.getReport('badwater-road-december-2026', now, edition).story.id, 'badwater-road-december-2026');
  }
});
