const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { JSDOM } = require('jsdom');
const { createRoot } = require('react-dom/client');
const load = require('./helpers/load-ts.cjs');
const covers = load('src/utils/newsCovers.ts');

const subject = { id: 'other', source: { name: 'Example', href: 'https://example.org/' }, category: 'Travel Deals', summary: '' };

function checkFile(file, width = 1200) {
  const bytes = fs.readFileSync(path.join(__dirname, '../public', file));
  assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8 ');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  assert.equal(bytes.readUInt16LE(26), width);
  assert.equal(bytes.readUInt16LE(28), width * 9 / 16);
}

test('legacy WebPs remain valid assets but no story is assigned a generic illustration', () => {
  for (const [name, title] of Object.entries({
    flight: 'New flights', rail: 'Extra trains', bus: 'Free city bus service', ferry: 'Water taxi resumes',
    park: 'National park entry', hotel: 'New resort opening', city: 'Museum opening', journey: 'A holiday deal',
  })) {
    const cover = covers.primaryCover({ ...subject, title });
    const src = '/travel-news/covers/' + name + '.webp';
    assert.equal(cover, null);
    assert.equal(covers.primaryCover({ ...subject, title }, { provider: 'illustration', src }), null);
    assert.equal(covers.coverChoices({ ...subject, title, photo: { src } }).length, 0);
    checkFile(src);
  }
  checkFile('/travel-news/covers/trimet.webp');
  checkFile('/travel-news/covers/trimet-768.webp', 768);
});

function loadComponents() {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/travel-news/NewsPhoto.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  const news = load('src/utils/travelNews.ts');
  vm.runInNewContext(compiled, { exports, URL, require: id => id === '@/utils/travelNews' ? news : require(id) });
  return exports;
}

test('a broken small WebP retries only the matching original, then hides image, alt and credit without a loop', () => {
  const { Cover, ReportPhoto, CardPhoto, CardCredit } = loadComponents();
  const h = React.createElement;
  const dom = new JSDOM('<main></main>');
  global.window = dom.window;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const main = dom.window.document.querySelector('main');
  const root = createRoot(main);
  try {
    const photo = { ...require('../src/defaultData/triMetCover.json'), src: '/travel-news/photos/' + 'a'.repeat(64) + '.webp' };
    const choices = covers.coverChoices({ ...subject, title: 'Local train service', photo });
    for (const view of ['archive', 'report']) {
      const content = view === 'report' ? h(ReportPhoto, { hero: { url: 'https://example.org/hero' } }) :
        h('a', null, h(CardPhoto, { placement: 'feature' }), h(CardCredit));
      React.act(() => root.render(h(Cover, { choices, key: view }, content)));
      const first = main.querySelector('img');
      assert.equal(first.getAttribute('src'), photo.src);
      assert.match(first.srcset, /-768\.webp 768w/);
      assert.match(main.textContent, /Truflip99/);
      Object.defineProperty(first, 'currentSrc', { value: 'https://www.thewandered.com' + photo.src.replace('.webp', '-768.webp') });
      React.act(() => first.dispatchEvent(new window.Event('error')));
      const next = main.querySelector('img');
      assert.equal(next.getAttribute('src'), photo.src);
      assert.equal(next.srcset, '');
      assert.equal(next.alt, photo.alt);
      assert.match(main.textContent, /Truflip99/);
      React.act(() => next.dispatchEvent(new window.Event('error')));
      assert.equal(main.querySelector('img'), null);
      assert.equal(main.querySelector('figure'), null);
      assert.doesNotMatch(main.textContent, /Truflip99|Cropped|Photo by|CC BY|AI illustration/);
      assert.equal(main.querySelector('a[rel~=license]'), null);
    }
  } finally {
    React.act(() => root.unmount());
    dom.window.close();
    delete global.window;
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

// The same report may be read by an older frontend before cover enrichment.
// Keep the source, ID and article fixed; only the optional cover changes.
const clock = new Date('2027-01-01T07:00:00Z');
const ship = {
  provider: 'commons', width: 1200, height: 675,
  src: '/travel-news/photos/a25861425b57a531d4990932925a8760e3940b8eaf229ddc951258c0ae941775.webp',
  title: 'Legend of the Seas in Barcelona', credit: 'Fudebnt07',
  href: 'https://commons.wikimedia.org/wiki/File:Legend_of_the_Seas_in_Barcelona.jpg',
  license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  alt: 'A side view of the Legend of the Seas cruise ship on the water in Barcelona.',
  caption: 'Context photo — Royal Caribbean’s Legend of the Seas leaving Barcelona on September 6, 2026.',
};
const port = {
  id: 'port-everglades-has-strong-fiscal-year-with-new-cruise-and-cargo-26a8656297',
  title: 'Port Everglades upgrades Terminal 18 for Legend of the Seas', category: 'Destinations',
  summary: 'Planning a cruise from Port Everglades? Check your departure details with Royal Caribbean before you travel to the port.',
  country: 'United States', published: '2026-12-31', through: '2027-01-13', format: 'news',
  aiDrafted: true, autoPublished: true,
  source: { name: 'Port Everglades', date: '2026-12-31',
    href: 'https://www.porteverglades.net/articles/post/port-everglades-has-strong-fiscal-year-2026/' },
};
const reportDetails = {
  description: 'See what to check before traveling to Port Everglades for a Royal Caribbean cruise.',
  sections: [
    { heading: 'Terminal changes', paragraphs: ['Port Everglades has upgraded Terminal 18 for Legend of the Seas.'] },
    { heading: 'Before you leave', paragraphs: ['Check your cruise documents for departure and terminal information.'] },
  ],
};
const archive = load('src/utils/newsArchive.ts');
const news = load('src/utils/travelNews.ts');
function loadDependency(id) {
  if (id === 'server-only') return {};
  if (id === '@/utils/newsArchive') return archive;
  if (id === '@/utils/newsCovers') return covers;
  if (id === '@/utils/travelNews') return news;
  if (!id.startsWith('@/')) return require(id);
  if (/\.(js|json)$/.test(id)) return require('../src/' + id.slice(2));
  return load('src/' + id.slice(2) + '.ts', { require: loadDependency });
}
function readShip(photo) {
  const { readEdition } = load('src/services/newsEdition.ts', {
    process: { env: {} },
    fetch: async () => Response.json({ version: 1, snapshot: null,
      published: [{ story: { ...port, photo }, details: reportDetails }] }),
    require: loadDependency,
  });
  return readEdition(clock);
}

test('Port Everglades keeps one report, licensed context, hero, social images, archive card and resources', async () => {
  const local = archive.getReport(port.id, clock, await readShip(null));
  assert.equal(local.story.photo, null);
  const edition = await readShip({ ...ship, searchState: 'private-job', identity: { imo: 'private-evidence' } });
  const report = archive.getReport(port.id, clock, edition);
  assert.equal(edition.complete, true);
  assert.equal(edition.stories.filter(s => s.id === port.id).length, 1);
  assert.equal(report.story.id, local.story.id);
  assert.equal(report.story.published, local.story.published);
  assert.deepEqual(structuredClone(report.sections), structuredClone(local.sections));
  assert.deepEqual({ ...report.story.photo }, ship);
  const slug = 'port-everglades-upgrades-terminal-18-for-legend-of-the-seas';
  assert.equal(news.newsHref(report.story), '/travel-news/' + slug);
  assert.equal(archive.getReport(slug, clock, edition).story.id, port.id);
  assert.equal(archive.reportSchema(report).url, 'https://www.thewandered.com/travel-news/' + slug);
  const image = archive.heroImage(report.story);
  const { pageMetadata } = load('src/utils/seoMetadata.ts');
  const tags = pageMetadata({ title: port.title, description: report.description, path: news.newsHref(report.story), image });
  for (const alt of [image, tags.openGraph.images[0], tags.twitter.images[0]]) {
    assert.equal(alt.url, 'https://www.thewandered.com' + ship.src);
    assert.equal(alt.alt, ship.alt);
    assert.equal(alt.type, 'image/webp');
  }
  const tools = news.newsSection([report.story], 'https://www.thewandered.com/travel-resources');
  for (const linked of [archive.reportSchema(report).image[0], tools.hasPart[0].image]) {
    assert.equal(linked.contentUrl, image.url);
    assert.equal(linked.caption, ship.caption);
    assert.equal(linked.isBasedOn, ship.href);
    assert.equal(linked.license, ship.licenseUrl);
    assert.match(linked.creditText, /Fudebnt07 .* CC0 1.0/);
  }
  const { readNewsPage } = load('src/services/newsArchivePage.ts', {
    require(id) {
      if (id === '@/services/newsEdition') return { readEdition: async () => edition };
      return loadDependency(id);
    },
  });
  const first = await readNewsPage({ page: 1, filter: 'All News' });
  const card = first.cards.find(c => c.id === port.id);
  assert.equal(news.newsHref(card), '/travel-news/' + slug);
  assert.equal(card.covers.length, 1);
  assert.deepEqual({ ...card.covers[0] }, ship);
  assert.equal(archive.heroImage(local.story), undefined);
  assert.doesNotMatch(JSON.stringify([report, card, tags]), /private-job|private-evidence/);
});

test('a Barcelona context caption and CC0 attribution are visible once on report, archive and resource cards', () => {
  const { Cover, ReportPhoto, CardPhoto, CardCredit, PhotoCredit } = loadComponents();
  const { renderToStaticMarkup } = require('react-dom/server');
  const h = React.createElement;
  const choices = covers.coverChoices({ ...port, photo: ship });
  for (const view of ['article', 'archive', 'resources']) {
    const children = view === 'article' ? h(ReportPhoto, { hero: archive.heroImage({ photo: ship }) }) :
      h('div', null, h(CardPhoto, { placement: 'card' }), h(view === 'archive' ? CardCredit : PhotoCredit));
    const html = renderToStaticMarkup(h(Cover, { choices }, children));
    const owner = JSDOM.fragment(html);
    const image = owner.querySelector('img');
    assert.equal(image.getAttribute('src'), ship.src);
    assert.ok(image.srcset.includes(ship.src.replace('.webp', '-768.webp') + ' 768w'));
    assert.equal(image.alt, ship.alt);
    assert.equal(owner.textContent.split(ship.caption).length, 2);
    assert.match(owner.textContent, /Fudebnt07/);
    assert.match(owner.textContent, /CC0 1.0/);
    assert.doesNotMatch(owner.textContent, /Terminal 18|Fort Lauderdale|AI illustration/);
    if (view !== 'archive') {
      assert.equal(owner.querySelector('a[rel~=license]').href, ship.licenseUrl);
      assert.equal(owner.querySelector('a').href, ship.href);
      assert.match(owner.textContent, /Cropped and optimized by The Wandered/);
    }
  }
});

test('invalid photo credits fall back safely and generated art is distinguished from both CC0 and local fallback', async () => {
  for (const bad of [{ credit: 'Unknown' }, { alt: 'AI illustration for a cruise' }, { credit: 'Anonymous' },
    { license: 'CC BY-SA 4.0' }, { href: 'https://www.porteverglades.net/asset-request/' }]) {
    const report = archive.getReport(port.id, clock, await readShip({ ...ship, ...bad }));
    assert.equal(report.story.photo, null);
    assert.equal(archive.heroImage(report.story), undefined);
    assert.equal(archive.reportSchema(report).image, undefined);
  }
  const drawing = { provider: 'illustration', src: '/travel-news/photos/' + 'a'.repeat(64) + '.webp',
    width: 1200, height: 675, credit: 'The Wandered', href: news.newsPolicyPath,
    caption: 'A stylized view of a cruise ship approaching a port.', alt: 'A cruise ship in a harbor.' };
  const report = archive.getReport(port.id, clock, await readShip(drawing));
  const linked = archive.reportSchema(report).image[0];
  assert.equal(report.story.photo.src, drawing.src);
  assert.match(report.story.photo.alt, /^AI illustration/);
  assert.equal(linked.creditText, 'AI illustration · The Wandered');
  assert.equal(linked.license, undefined);
  assert.equal(linked.isBasedOn, undefined);
  assert.doesNotMatch(JSON.stringify(linked), /Fudebnt07|Barcelona|CC0/);
});
