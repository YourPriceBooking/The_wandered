const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { JSDOM } = require('jsdom');
const loadTs = require('./helpers/load-ts.cjs');
const { travelNews } = loadTs('src/defaultData/travelNews.ts');
const { newsArchive } = loadTs('src/utils/travelNews.ts');
const publishedNews = newsArchive(travelNews);
const newsHome = 'https://www.thewandered.com/travel-news';
let server, base, logPath, temp;
let newsServer, newsStatus = 200, newsRequests = 0;
const publicEdition = { version: 1, published: [], snapshot: null };
const firstPageCards = { '': 27, ukraine: 27, poland: 27, usa: 15, canada: 9, australia: 0, singapore: 27, 'uncharted-planet': 27 };

before(async () => {
  temp = fs.mkdtempSync(path.join(__dirname, '../.next/article-http-'));
  logPath = path.join(temp, 'lookups.log');
  require('./fixtures/guide-inventory.cjs')(path.join(temp, 'cache'));
  newsServer = require('node:http').createServer((req, res) => {
    assert.equal(req.url, '/blog/api/travel-news/public');
    assert.equal(req.method, 'GET');
    assert.equal(req.headers.authorization, undefined);
    assert.equal(req.headers.cookie, undefined);
    newsRequests++;
    res.writeHead(newsStatus, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(publicEdition));
  });
  await new Promise(resolve => newsServer.listen(0, '127.0.0.1', resolve));
  const newsUrl = 'http://127.0.0.1:' + newsServer.address().port + '/blog/api/travel-news/public';
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  base = `http://127.0.0.1:${port}`;
  const log = fs.openSync(path.join(temp, 'server.log'), 'w');
  server = spawn(process.execPath, ['--require', path.join(__dirname, 'fixtures/seo-api.cjs'), 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, ARTICLE_FIXTURE_LOG: logPath, SEO_FIXTURE_AUTHOR_DIRECTORY: '1', SEO_CACHE_DIRECTORY: path.join(temp, 'cache'), TRAVEL_NEWS_PUBLIC_URL: newsUrl }, stdio: ['ignore', log, log],
  });
  fs.closeSync(log);
  for (let attempt = 0; attempt < 80; attempt++) {
    try { if ((await fetch(`${base}/robots.txt`)).ok) return; } catch { /* Next may still be starting. */ }
    if (server.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(fs.readFileSync(path.join(temp, 'server.log'), 'utf8'));
});
after(async () => {
  newsServer?.close();
  if (server && server.exitCode === null) {
    const closed = new Promise((resolve) => server.once('exit', resolve));
    server.kill('SIGTERM');
    const force = setTimeout(() => server.kill('SIGKILL'), 5000);
    await closed; clearTimeout(force);
  }
  if (temp && !process.env.KEEP_ARTICLE_HTTP_LOGS) fs.rmSync(temp, { recursive: true, force: true });
});
async function page(url) {
  const response = await fetch(base + url, { signal: AbortSignal.timeout(60000) });
  const html = await response.text();
  if (response.status !== 200) console.log(`HTTP ${response.status}: ${url}`);
  fs.writeFileSync(path.join(temp, 'last-response.html'), html);
  return { response, html, dom: new JSDOM(html) }; // No JS execution or resource loading.
}

for (const country of ['', 'ukraine', 'poland', 'usa', 'canada', 'australia', 'singapore', 'uncharted-planet']) {
  test(`initial HTML contains visible article content: ${country || 'home'}`, async () => {
    const url = `/${country ? country + '/' : ''}fixture-special-&-${encodeURIComponent('подорож')}`;
    const { response, html, dom } = await page(url); const d = dom.window.document;
    assert.equal(response.status, 200);
    const canonical = d.querySelector('link[rel="canonical"]').href;
    assert.equal(canonical, 'https://www.thewandered.com' + url.replace('-&-', '-%26-'));
    assert.equal(d.querySelector('meta[property="og:type"]').content, 'article');
    assert.equal(d.querySelector('meta[property="og:url"]').content, canonical);
    assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
    assert.equal(d.querySelector('meta[name="twitter:image"]').content, d.querySelector('meta[property="og:image"]').content);
    assert.equal(d.querySelector('meta[property="article:published_time"]').content, '2026-10-17T07:00:00.000Z');
    const schemas = [...d.querySelectorAll('script[type="application/ld+json"]')].map((node) => JSON.parse(node.textContent));
    const articleSchema = schemas.find((value) => value['@type'] === 'BlogPosting');
    assert.ok(articleSchema); assert.equal(articleSchema.headline, d.querySelector('h1').textContent);
    assert.equal(articleSchema.url, canonical); assert.equal(articleSchema.mainEntityOfPage['@id'], canonical);
    assert.equal(articleSchema.author.name, 'Fixture Author'); assert.equal(articleSchema.author.url, undefined);
    assert.equal(d.querySelectorAll('h1').length, 1);
    const primary = d.querySelector('main > article');
    assert.equal(d.getElementById('section-highlights'), null);
    assert.equal(d.getElementById('highlight-resources'), null);
    assert.equal(d.querySelector('main aside nav[aria-label="Destinations"], main aside nav[aria-label="Напрямки"], main aside nav[aria-label="Kierunki"]'), null);
    const heroFigure = primary.querySelector('figure');
    assert.ok(primary.querySelector('h1').compareDocumentPosition(heroFigure) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok(heroFigure.querySelector('button[data-article-image]'));
    assert.ok(primary.querySelector('dialog'));
    assert.equal(primary.querySelector('header').textContent.includes('Fixture description'), false);
    const breadcrumbs = schemas.find((value) => value['@type'] === 'BreadcrumbList').itemListElement;
    const visible = [...d.querySelectorAll('nav[aria-label="Breadcrumbs"] li, nav[aria-label="Навігаційний шлях"] li, nav[aria-label="Ścieżka nawigacji"] li')];
    assert.equal(breadcrumbs.length, visible.length);
    breadcrumbs.forEach((crumb, index) => assert.equal(crumb.name, visible[index].textContent));
    assert.equal(breadcrumbs[breadcrumbs.length - 1].item, canonical);
    const related = d.querySelector('main aside article h3 a');
    if (country === 'australia') assert.equal(related, null, 'Empty section has no related stories');
    else {
      assert.ok(related);
      assert.equal(related.closest('[hidden]'), null);
    }
    assert.ok(!d.querySelector('main > article aside'), 'Promotions/recommendations are outside the primary article');

    const feed = d.querySelector('main > section[aria-labelledby="other-sections-heading"]');
    const heading = country === 'ukraine' ? 'З інших розділів' : country === 'poland' ? 'Z innych działów' : 'From other sections';
    assert.equal(feed.querySelector('h2').textContent, heading);
    const ads = feed.previousElementSibling;
    assert.deepEqual([...ads.querySelectorAll('a')].map(link => new URL(link.href).hostname), ['www.yourpricebooking.com', 'gptiti.com']);
    if (related) assert.equal(ads.previousElementSibling.querySelectorAll('article h3 a').length, 4);
    assert.ok(feed.compareDocumentPosition(d.querySelector('footer')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    const otherSections = Object.keys(firstPageCards).filter(section => section !== country && firstPageCards[section] > 0);
    const expectedLinks = otherSections.flatMap(section => [1, 2].map(i =>
      'https://www.thewandered.com/' + (section ? section + '/' : '') + 'fixture-archive-' + i));
    const rows = [...feed.querySelectorAll('ul > li > a')];
    assert.deepEqual(rows.map(link => link.href), expectedLinks);
    assert.equal(feed.querySelectorAll('a').length, rows.length);
    for (const [i, link] of rows.entries()) {
      const section = otherSections[Math.floor(i / 2)];
      const language = section === 'ukraine' ? 'uk' : section === 'poland' ? 'pl' : 'en';
      assert.equal(link.hreflang, language);
      const [title, label] = link.getAttribute('aria-labelledby').split(' ').map(id => d.getElementById(id));
      assert.equal(title, link.querySelector('h3'));
      assert.equal(title.lang, language);
      assert.equal(title.textContent, `Archive ${section || 'home'} record ${i % 2 + 1}`);
      assert.ok(label.textContent.includes(language.toUpperCase()));
      if (section === 'canada') assert.ok(label.textContent.includes(country === 'ukraine' ? 'Канада' : country === 'poland' ? 'Kanada' : 'Canada'));
      assert.equal(link.querySelector('p').lang, language);
      assert.equal(link.querySelector('img').getAttribute('loading'), 'lazy');
    }

    assert.equal(d.documentElement.lang, country === 'ukraine' ? 'uk' : country === 'poland' ? 'pl' : 'en');
    assert.ok(d.querySelector('h1').textContent.includes(country === 'ukraine' ? 'Серверна' : country === 'poland' ? 'Artykuł' : 'Server article'));
    assert.equal(d.querySelector('#fixture-body').textContent, 'Server rendered body with a real link.');
    assert.equal(d.querySelector('.ql-editor td').textContent, 'Table content');
    assert.ok(d.querySelector('time').dateTime);
    assert.ok(d.body.textContent.includes('Fixture Author'));
    assert.equal(d.querySelector('.ql-editor img').alt, 'Body photo');
    assert.equal(d.querySelector('.ql-editor img').getAttribute('loading'), 'lazy');
    assert.equal(d.querySelector('.ql-editor iframe').getAttribute('loading'), 'lazy');
    assert.equal(d.querySelector('.ql-editor iframe').title, country === 'ukraine' ? 'Вбудовані медіа' : country === 'poland' ? 'Osadzone multimedia' : 'Embedded media');
    assert.equal(d.querySelectorAll('.ql-editor script').length, 0);
    assert.ok(!html.includes('visibility:hidden'));
    const expected = `https://www.thewandered.com/${country ? country + '/' : ''}fixture-special-&-подорож`;
    const lookups = fs.readFileSync(logPath, 'utf8').trim().split('\n');
    assert.equal(lookups.filter((entry) => entry === expected).length, 1, `metadata and body must share one lookup: ${JSON.stringify(lookups)}`);
    dom.window.close();
  });
}
function flightText(document) {
  return [...document.querySelectorAll('script')].flatMap((script) => {
    const prefix = 'self.__next_f.push(';
    if (!script.textContent.startsWith(`${prefix}[1,`)) return [];
    return [JSON.parse(script.textContent.slice(prefix.length).replace(/\);?$/, ''))[1]];
  }).join('');
}
for (const [country, title] of [['usa', 'Page not found'], ['ukraine', 'Сторінку не знайдено'], ['poland', 'Nie znaleziono strony']]) {
  test(`missing article is HTTP 404 with localized Next fallback and noindex: ${country}`, async () => {
    const { response, dom } = await page(`/${country}/fixture-missing`); const d = dom.window.document;
    assert.equal(response.status, 404);
    // Next 14 emits error UI through its Flight fallback, not initial SSR DOM.
    const fallback = flightText(d);
    assert.ok(fallback.includes(`"children":"${title}"`));
    assert.ok(fallback.includes(`"href":"${country === 'usa' ? '/' : '/' + country}"`));
    assert.ok([...d.querySelectorAll('meta[name="robots"]')].some((m) => m.content.includes('noindex')));
    dom.window.close();
  });
}
test('delayed missing record does not stream an early HTTP 200', async () => {
  const { response, dom } = await page('/usa/fixture-delayed-missing');
  assert.equal(response.status, 404); dom.window.close();
});
for (const slug of ['fixture-unavailable', 'fixture-conflict', 'fixture-invalid', 'fixture-timeout']) {
  test(`service failure returns HTTP 500 instead of a false 404: ${slug}`, async () => {
    const { response, dom } = await page(`/usa/${slug}`);
    assert.equal(response.status, 500);
    assert.ok(!dom.window.document.querySelector('h1')?.textContent.includes('Page not found'));
    dom.window.close();
  });
}
test('article without images still renders its text', async () => {
  const { response, dom } = await page('/usa/fixture-empty');
  assert.equal(response.status, 200); assert.ok(dom.window.document.querySelector('#fixture-body'));
  dom.window.close();
});

const staticPages = ['/', '/ukraine', '/poland', '/usa', '/canada', '/australia', '/singapore', '/uncharted-planet', '/authors', '/ukraine/authors', '/poland/authors', '/daily-journal-of-your-price-booking-service-history', '/daily-journal-of-your-price-booking-service-history/new-episodes', '/travel-resources', '/private-policy', '/wandered-posts?search=travel'];
for (const url of staticPages) {
  test(`complete metadata in initial HTML: ${url}`, async () => {
    const { response, dom } = await page(url); const d = dom.window.document;
    assert.equal(response.status, 200);
    for (const field of ['title', 'description', 'type', 'url', 'site_name', 'locale', 'image', 'image:alt', 'image:width', 'image:height']) {
      assert.ok(d.querySelector(`meta[property="og:${field}"]`)?.content, `og:${field}: ${url}`);
    }
    for (const field of ['card', 'title', 'description', 'image', 'image:alt']) assert.ok(d.querySelector(`meta[name="twitter:${field}"]`)?.content, `twitter:${field}: ${url}`);
    assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
    const explore = d.querySelector('main aside[aria-label] nav');
    const destinations = Object.keys(firstPageCards).map(section => '/' + section);
    assert.equal(Boolean(d.getElementById('section-highlights')), destinations.includes(url), url);
    assert.equal(Boolean(d.getElementById('highlight-resources')), destinations.includes(url), url);
    if (url === '/travel-resources') {
      assert.equal(d.querySelector('main aside'), null);
      assert.ok(!d.querySelector('main').textContent.includes('Where to next?'));
    } else {
      assert.ok(explore, url);
      assert.equal(explore.querySelector('h2').textContent, url.startsWith('/ukraine') ? 'Куди далі?' : url.startsWith('/poland') ? 'Dokąd dalej?' : 'Where to next?');
      assert.deepEqual([...explore.querySelectorAll('a')].map(link => link.getAttribute('href')), destinations.filter(href => href !== url));
      assert.ok(explore.parentElement.querySelector('a[href="/travel-resources"]'));
    }
    assert.equal(d.querySelector('meta[property="og:locale"]').content, url.startsWith('/ukraine') ? 'uk_UA' : url.startsWith('/poland') ? 'pl_PL' : 'en_US');
    if (url === '/daily-journal-of-your-price-booking-service-history') assert.ok(d.querySelector('#game-zone iframe'));
    if (!url.startsWith('/wandered-posts')) assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com' + url);
    else {
      assert.ok(d.querySelector('meta[name="robots"]').content.includes('noindex'));
      assert.equal(d.querySelector('link[rel="canonical"]'), null);
    }
    const imageUrl = new URL(d.querySelector('meta[property="og:image"]').content);
    const imageResponse = await fetch(base + imageUrl.pathname); const bytes = Buffer.from(await imageResponse.arrayBuffer());
    assert.equal(imageResponse.status, 200); assert.ok(imageResponse.headers.get('content-type').includes('image/png'));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 1200); assert.equal(bytes.readUInt32BE(20), 630);
    if (url.endsWith('/authors')) {
      const main = d.querySelector('main');
      assert.equal(main.querySelector('h1').textContent, url.startsWith('/ukraine') ? 'Наші автори' : url.startsWith('/poland') ? 'Nasi autorzy' : 'Meet our authors');
      const cards = [...main.querySelectorAll('article')];
      assert.deepEqual(cards.map(card => card.querySelector('h2').textContent), ['Viacheslav Nikitenko', 'Andy Ray', 'New Contributor', 'Liza Nikitenko']);
      assert.ok([...cards[0].querySelectorAll('a')].some(link => link.href === 'https://x.com/mnogobitka'));
      assert.equal(cards[1].querySelector('a').href, 'https://x.com/X44JOJkiloVtSHV');
      assert.ok(cards[2].textContent.includes('Bio from the API.'));
      assert.equal(cards[2].querySelector('img').alt, 'New Contributor');
      assert.match(cards[2].querySelector('img').getAttribute('src'), /no-photo\.webp/);
      const social = cards[2].querySelector('a');
      assert.equal(social.href, 'https://x.com/fixture');
      assert.equal(social.getAttribute('target'), '_blank');
      assert.equal(social.getAttribute('rel'), 'noopener noreferrer');
      assert.match(social.getAttribute('aria-label'), /New Contributor/);
      const liza = cards[3];
      assert.equal(liza.getAttribute('aria-labelledby'), 'author-liza-nikitenko');
      assert.equal(liza.querySelector('a').href, 'https://x.com/Liza__Nikitenko');
      assert.match(liza.querySelector('img').getAttribute('src'), /no-photo\.webp/);
      const lizaBio = url.startsWith('/ukraine') ? /Карпенка-Карого.*документальними проєктами.*журналістика/
        : url.startsWith('/poland') ? /Karpenki-Karego.*projekty dokumentalne.*dziennikarstwie/
          : /I\. K\. Karpenko-Karyi.*documentary projects.*journalism/;
      assert.match(liza.textContent, lizaBio);
      const person = [...main.querySelectorAll('script[type="application/ld+json"]')]
        .map(script => JSON.parse(script.textContent))
        .find(schema => schema['@type'] === 'CollectionPage').mainEntity.itemListElement[3].item;
      assert.equal(person.name, 'Liza Nikitenko');
      assert.match(person.description, lizaBio);
      assert.equal(person.url, 'https://www.thewandered.com' + url + '#author-liza-nikitenko');
      assert.equal(person['@id'], undefined);
      assert.deepEqual(person.sameAs, ['https://x.com/Liza__Nikitenko']);
      assert.ok(main.querySelector('aside[aria-labelledby="behind-the-stories"] p').textContent);
      assert.ok(main.querySelector('#editorial-information'));
      const policy = main.querySelector('#travel-news-policy');
      assert.equal(policy.textContent, url.startsWith('/ukraine') ? 'Як ми готуємо Travel News'
        : url.startsWith('/poland') ? 'Jak przygotowujemy Travel News' : 'How we prepare Travel News');
      assert.match(policy.nextElementSibling.textContent, /Drafted with AI/);
      const covers = policy.nextElementSibling.nextElementSibling;
      assert.match(covers.textContent, /AI illustration/);
      assert.match(covers.nextElementSibling.textContent, /Travel Resources/);
      assert.doesNotMatch(d.querySelector('body > footer').textContent, /No claim to original/);
      assert.ok(main.querySelector('a[href="https://www.yourpricebooking.com/support"]'));
      assert.equal(d.querySelectorAll('link[rel="alternate"][hreflang]').length, 4);
      for (const [language, path] of [['en', '/authors'], ['uk', '/ukraine/authors'], ['pl', '/poland/authors'], ['x-default', '/authors']]) {
        assert.equal(d.querySelector(`link[hreflang="${language}"]`).href, 'https://www.thewandered.com' + path);
      }
    }
    dom.window.close();
  });
}
test('page two uses its own canonical and social URL without inheriting the homepage', async () => {
  for (const url of ['/?page=2', '/ukraine?page=2', '/daily-journal-of-your-price-booking-service-history/new-episodes?page=2']) {
    const { response, dom } = await page(url); const d = dom.window.document;
    assert.equal(response.status, 200);
    assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com' + url);
    assert.equal(d.querySelector('meta[property="og:url"]').content, 'https://www.thewandered.com' + url);
    dom.window.close();
  }
});

const journalArchivePath = '/daily-journal-of-your-price-booking-service-history/new-episodes';
test('journal pages contain disjoint SSR slices, last page has no next link, reload is stable', async () => {
  const identifiers = [];
  for (let number = 1; number <= 3; number++) {
    const url = journalArchivePath + (number > 1 ? `?page=${number}` : '');
    const { response, dom } = await page(url); const d = dom.window.document;
    assert.equal(response.status, 200);
    const titles = [...d.querySelectorAll('[data-journal-title]')].map((heading) => heading.textContent).filter((title) => title.startsWith('Journal record '));
    assert.equal(titles.length, number === 3 ? 5 : 10);
    assert.equal(titles[0], `Journal record ${String(25 - (number - 1) * 10).padStart(3, '0')}`);
    identifiers.push(...titles);
    assert.equal(Boolean(d.querySelector('a[rel="next"]')), number < 3);
    if (number > 1) assert.equal(d.querySelector('a[rel="prev"]').getAttribute('href'), journalArchivePath + (number > 2 ? `?page=${number - 1}` : ''));
    const again = await page(url);
    assert.equal(again.dom.window.document.querySelector('[data-journal-title]').textContent, titles[0]);
    again.dom.window.close(); dom.window.close();
  }
  assert.equal(new Set(identifiers).size, 25);
});
test('out-of-range article and journal pages return 404/noindex before streaming', async () => {
  for (const path of ['/', '/ukraine', '/poland', '/usa', '/canada', '/australia', '/singapore', '/uncharted-planet', journalArchivePath]) {
    const { response, dom } = await page(path + '?page=99');
    assert.equal(response.status, 404, path);
    assert.ok([...dom.window.document.querySelectorAll('meta[name="robots"]')].some((meta) => meta.content.includes('noindex')));
    dom.window.close();
  }
});
test('retired seven-card archive URLs lead to the batch containing their former first story', async () => {
  for (const [oldUrl, target] of [
    ['/?page=9', '/?page=3'], ['/ukraine?page=6', '/ukraine?page=2'],
    ['/poland?page=4', '/poland'], ['/usa?page=3', '/usa'], ['/canada?page=2', '/canada'],
  ]) {
    const response = await fetch(base + oldUrl, { redirect: 'manual' });
    assert.equal(response.status, 307, oldUrl);
    assert.equal(response.headers.get('location'), target);
  }
});

test('archive controls expose just the next HTML slice, with localized copy, including without JavaScript', async () => {
  for (const [path, label, next] of [
    ['/', 'Show more', '/?page=2'], ['/?page=2', 'Show more', '/?page=3'], ['/?page=3', '', null],
    ['/ukraine', 'Показати ще', '/ukraine?page=2'], ['/poland', 'Pokaż więcej', '/poland?page=2'],
    ['/singapore', '', null], ['/australia', '', null], ['/canada', '', null],
    ['/uncharted-planet?page=2', '', null],
  ]) {
    const { response, dom } = await page(path);
    const main = dom.window.document.querySelector('main');
    assert.equal(response.status, 200);
    assert.equal([...main.querySelectorAll('a')].some(a => /^\d+$/.test(a.textContent.trim())), false);
    const link = main.querySelector('a[rel="next"]');
    assert.equal(link?.getAttribute('href') ?? null, next, path);
    if (link) assert.equal(link.textContent.trim(), label);
    if (path.includes('?page=')) assert.ok(main.querySelector('a[rel="prev"]'));
    dom.window.close();
  }
});

test('incremental feed returns only card data in 27s, including the remainder, and validates the section and page', async () => {
  const ids = new Set();
  for (const [number, count] of [[1, 27], [2, 27], [3, 5]]) {
    const response = await fetch(base + '/api/article-feed?section=home&page=' + number);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex');
    const batch = await response.json();
    assert.equal(batch.total, 59);
    assert.equal(batch.result.length, count);
    for (const post of batch.result) {
      assert.equal(post.markup, '');
      assert.ok(post.imageUrl.length <= 1);
      ids.add(post._id);
    }
  }
  assert.equal(ids.size, 59);
  for (const query of ['section=other&page=1', 'section=home&page=0', 'section=home&page=0.5', 'section=home']) {
    assert.equal((await fetch(base + '/api/article-feed?' + query)).status, 400, query);
  }
});

test('aliases, repeated page values and tracking redirect to their normalized URLs', async () => {
  for (const path of ['/', '/ukraine', '/poland', '/usa', '/canada', '/australia', '/singapore', '/uncharted-planet', journalArchivePath]) {
    for (const [query, suffix] of [['?page=1',''], ['?page=0',''], ['?page=02',''], ['?page=2&page=3',''], ['?utm_source=test',''], ['?page=2&utm_source=test','?page=2']]) {
      const response = await fetch(base + path + query, { redirect: 'manual' });
      assert.equal(response.status, 308, path + query);
      const location = new URL(response.headers.get('location'), base);
      assert.equal(location.pathname + location.search, path + suffix);
    }
  }
  const main = '/daily-journal-of-your-price-booking-service-history';
  for (const [suffix, target] of [['?page=2', journalArchivePath + '?page=2'], ['?page=game-zone', main + '#game-zone']]) {
    const response = await fetch(base + main + suffix, { redirect: 'manual' });
    assert.equal(response.status, 308); assert.equal(response.headers.get('location'), target);
  }
});
test('sitemap is complete, same-origin, deduplicated and retains the verified archive', async () => {
  const response = await fetch(base + '/sitemap.xml');
  assert.equal(response.status, 200);
  assert.ok(response.headers.get('content-type').includes('application/xml'));
  assert.ok(['fresh-complete','stale-complete'].includes(response.headers.get('x-sitemap-status')));
  const dom = new JSDOM(await response.text(), { contentType: 'application/xml' });
  const locations = [...dom.window.document.querySelectorAll('url > loc')].map((node) => node.textContent);
  assert.equal(locations.length, Number(response.headers.get('x-sitemap-urls')));
  assert.equal(new Set(locations).size, locations.length);
  for (const route of resourcePages) assert.ok(locations.includes('https://www.thewandered.com' + route), route);
  assert.deepEqual(locations.filter(url => url.startsWith(newsHome)).sort(),
    [newsHome, ...publishedNews.map(story => newsHome + '/' + story.id)].sort());
  for (const path of ['/', '/ukraine','/poland','/usa','/canada','/australia','/singapore','/uncharted-planet','/travel-resources','/authors','/ukraine/authors','/poland/authors',journalArchivePath]) assert.ok(locations.includes('https://www.thewandered.com' + path));
  assert.ok(locations.every((url) => new URL(url).origin === 'https://www.thewandered.com' && !url.includes('wandered-posts')));
  assert.ok(locations.length > 15, 'Must include article archive, not only static pages');
  const unchanged = await fetch(base + '/sitemap.xml', { headers: { 'if-none-match': response.headers.get('etag') } });
  assert.equal(unchanged.status, 304);
  assert.equal((await fetch(base + '/sitemaps/2.xml')).status, 404);
  dom.window.close();
});

for (const country of ['', 'ukraine', 'poland', 'usa', 'canada', 'australia', 'singapore', 'uncharted-planet']) {
  test(`one H1 and canonical linked H2 cards in listing: ${country || 'home'}`, async () => {
    const { response, dom } = await page('/' + country); const d = dom.window.document;
    assert.equal(response.status, 200); assert.equal(d.querySelectorAll('h1').length, 1);
    const cards = [...d.querySelectorAll('main article')]; assert.equal(cards.length, firstPageCards[country]);
    for (const card of cards) {
      const title = card.querySelector('h2 a'); assert.ok(title);
      assert.ok(title.href.startsWith('https://www.thewandered.com/'));
      assert.equal(card.querySelector('a[aria-label]').href, title.href);
      assert.ok(card.querySelector('header').textContent.includes('Fixture Author'));
    }
    if (!country) {
      const graph = [...d.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent)).find(value => value['@graph'])['@graph'];
      const site = graph.find(value => value['@type'] === 'WebSite');
      assert.equal(site.name, 'The Wandered'); assert.equal(site.url, 'https://www.thewandered.com/');
      assert.ok(graph.some(value => value['@id'] === site.publisher['@id'] && value.name === 'Your Price Booking OÜ'));
    }
    dom.window.close();
  });
}
for (const [country, language, updated] of [['usa','en','Updated'],['ukraine','uk','Оновлено'],['poland','pl','Zaktualizowano']]) {
  test(`known byline, author directory and modified date agree: ${country}`, async () => {
    const { response, dom } = await page(`/${country}/fixture-known`); const d = dom.window.document;
    assert.equal(response.status, 200);
    const data = [...d.querySelectorAll('script[type="application/ld+json"]')].map(node=>JSON.parse(node.textContent)).find(value=>value['@type']==='BlogPosting');
    assert.equal(data.author.name, 'Viacheslav Nikitenko'); assert.equal(data.inLanguage, language);
    assert.ok([...d.querySelectorAll('a')].some(link=>link.href===data.author.url && link.textContent==='Viacheslav Nikitenko'));
    assert.equal(data.dateModified, '2026-10-18T08:00:00.000Z');
    assert.ok([...d.querySelectorAll('time')].some(time=>time.dateTime===data.dateModified && time.parentElement.textContent.includes(updated)));
    const path = new URL(data.author.url).pathname;
    const profile = await page(path); const authorNode = profile.dom.window.document.getElementById(new URL(data.author.url).hash.slice(1));
    assert.equal(authorNode.textContent, data.author.name);
    const directory = JSON.parse(profile.dom.window.document.querySelector('script[type="application/ld+json"]').textContent);
    assert.ok(directory.mainEntity.itemListElement.some(item=>item.item['@id']===data.author['@id']));
    assert.ok(profile.dom.window.document.getElementById('editorial-information'));
    dom.window.close(); profile.dom.window.close();
  });
}

const resourcePages = ['/live-flights-map', '/global-weather', '/travel-news', '/explore-world-map', '/travel-guides'];

test('footer offers every section and travel tool once, with localized labels and current location', async () => {
  const sections = ['/', '/ukraine', '/poland', '/usa', '/singapore', '/australia', '/canada', '/uncharted-planet'];
  const resources = ['/travel-resources', ...resourcePages];
  const { getHeaderCopy } = loadTs('src/defaultData/headerNavigation.ts');
  for (const path of ['/', '/ukraine', '/poland/fixture-known', ...resources, '/travel-news/' + publishedNews[0].id]) {
    const { dom, response } = await page(path);
    try {
      assert.equal(response.status, 200);
      const footer = dom.window.document.querySelector('body > footer');
      const copy = getHeaderCopy(path.split('/')[1]);
      const links = [...footer.querySelectorAll('a')];
      for (const href of [...sections, ...resources]) {
        assert.equal(links.filter(link => link.getAttribute('href') === href).length, 1, path + ' → ' + href);
      }
      const tools = footer.querySelector(`nav[aria-label="${copy.mobileTools}"]`);
      assert.equal(tools.lang, copy.lang);
      const buttons = [...tools.querySelectorAll('a')];
      assert.deepEqual(buttons.map(a => a.getAttribute('href')), resources);
      assert.deepEqual(buttons.slice(1).map(a => a.textContent.trim()), [...copy.toolNames]);
      assert.ok(buttons.every(a => a.querySelector('svg[aria-hidden="true"] path[d]') && !a.target));
      const current = buttons.filter(a => a.hasAttribute('aria-current'));
      const newsStory = path.startsWith('/travel-news/');
      if (resources.includes(path) || newsStory) {
        assert.equal(current.length, 1);
        assert.equal(current[0].getAttribute('href'), newsStory ? '/travel-news' : path);
        assert.equal(current[0].getAttribute('aria-current'), newsStory ? 'location' : 'page');
      } else assert.equal(current.length, 0);
    } finally { dom.window.close(); }
  }
});

function checkTripTools(d, current) {
  const blocks = d.querySelectorAll('main section[aria-labelledby="plan-trip"]');
  assert.equal(blocks.length, 1);
  const tools = blocks[0];
  assert.equal(tools.querySelector('h2#plan-trip').textContent, 'Plan your trip');
  const links = [...tools.querySelectorAll('nav[aria-label="Travel tools and guides"] a')];
  assert.deepEqual(links.map(link => link.getAttribute('href')), resourcePages.filter(path => path !== current));
  assert.ok(links.every(link => link.querySelector('b').textContent.trim()));
  assert.equal(tools.querySelectorAll('a[href="/travel-resources"]').length, current === '/travel-resources' ? 0 : 1);
  assert.equal(tools.querySelectorAll('a[href="https://api.met.no/"]').length, current === '/global-weather' ? 0 : 1);
  assert.equal(tools.querySelectorAll('a[href="https://ourairports.com/data/"]').length, current === '/live-flights-map' ? 0 : 1);
  assert.ok(tools.querySelector('#trip-search[hidden]'));
  const buttons = [...tools.querySelectorAll('button[aria-controls="trip-search"][aria-expanded="false"]')];
  assert.deepEqual(buttons.map(button => button.firstChild.textContent), [
    ...(current === '/live-flights-map' ? [] : ['Find airport']),
    ...(current === '/global-weather' ? [] : ['Find city']),
  ]);
}

test('each standalone resource has its own indexable page and share preview with a direct route back to the hub', async () => {
  const { canonicalArticleUrl } = loadTs('src/utils/articleUrl.ts');
  const headings = [
    ['Live Flight Tracker & Airport Delays', '?airport=yul', 'live-flights-map'],
    ['7-Day Weather Forecast by City', '?stop=mount-royal', 'global-weather'],
    ['Interactive World Map & Distance Calculator', '?map=montreal', 'explore-world-map'],
    ['Travel Guides by Destination', '?utm_source=travel', 'map-guides'],
  ];
  const paths = resourcePages.filter(path => path !== '/travel-news');
  const descriptions = new Set();
  for (const [index, path] of paths.entries()) {
    const [heading, query, section] = headings[index];
    const url = 'https://www.thewandered.com' + path;
    assert.equal(canonicalArticleUrl(url, 'home'), undefined);
    for (const suffix of ['', query]) {
      const { response, dom } = await page(path + suffix);
      try {
        const d = dom.window.document;
        assert.equal(response.status, 200);
        assert.equal(response.redirected, false);
        assert.deepEqual([...d.querySelectorAll('h1')].map(el => el.textContent), [heading]);
        assert.equal(d.title, heading + ' | The Wandered');
        assert.deepEqual([...d.querySelectorAll('link[rel="canonical"]')].map(link => link.href), [url]);
        assert.equal(d.querySelector('meta[name="robots"]').content, 'index, follow');
        assert.equal(d.querySelector('meta[property="og:url"]').content, url);
        const image = 'https://www.thewandered.com/social' + path + '.png';
        assert.equal(d.querySelector('meta[property="og:image"]').content, image);
        assert.equal(d.querySelector('meta[name="twitter:image"]').content, image);
        assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
        const nav = d.querySelector('main nav[aria-label="Breadcrumbs"]');
        assert.ok(nav.querySelector('a[href="/travel-resources"]'));
        const nodes = [...d.querySelectorAll('main script[type="application/ld+json"]')].map(el => JSON.parse(el.textContent));
        const web = nodes.find(node => node['@id'] === url);
        const trail = nodes.find(node => node['@type'] === 'BreadcrumbList');
        assert.equal(web.breadcrumb['@id'], trail['@id']);
        assert.equal(web.headline, heading);
        assert.equal(web.description, d.querySelector('meta[name="description"]').content);
        descriptions.add(web.description);
        assert.deepEqual(trail.itemListElement.map(el => el.item), ['https://www.thewandered.com/', 'https://www.thewandered.com/travel-resources', url]);
        checkTripTools(d, path);
        assert.ok(d.getElementById(section));
        for (const other of ['global-weather', 'live-flights-map', 'explore-world-map', 'travel-news-trends']) {
          if (other !== section) assert.equal(d.getElementById(other), null);
        }
        for (const a of d.querySelectorAll('main a[href^="#"]')) assert.ok(d.getElementById(a.hash.slice(1)), a.outerHTML);
        if (path === '/travel-guides') {
          assert.equal(web['@type'], 'CollectionPage');
          assert.equal(web.mainEntity['@id'], url + '#map-guides');
          assert.equal(d.querySelectorAll('#map-guides li h2').length, 7);
          const guideLinks = [...d.querySelectorAll('#map-guides h2 a')].map(a => a.getAttribute('href'));
          assert.equal(new Set(guideLinks).size, 7);
          assert.ok(!guideLinks.includes('/service-update'));
          assert.ok(guideLinks.includes('/lisbon-weekend'));
          assert.equal(d.querySelectorAll('main iframe').length, 0);
        }
        if (path === '/global-weather') {
          assert.match(d.querySelector('main iframe').title, suffix ? /Kondiaronk/ : /New York City/);
        }
        if (path === '/live-flights-map' && suffix) {
          assert.ok(d.querySelector('a[href="https://www.flightstats.com/v2/flight-tracker/arrivals/YUL"]'));
        }
      } finally { dom.window.close(); }
    }
  }
  assert.equal(descriptions.size, 4);
});

test('the catalog filters a server-rendered archive by destination, trip type and language, even without scripts', async () => {
  for (const [query, expected] of [
    ['?q=montreal&type=transit&country=CA', ['48 Hours in Montréal Without a Car']],
    ['?q=Lisbon', ['A weekend in Lisbon']],
    ['?country=UA&lang=pl', ['23 ciekawe miejsca w Kijowie']],
    ['?country=CA&lang=en&q=Kijowie', []],
    ['?country=MY&type=transit&q=Kuala+Lumpur', ['Singapore to Malaysia by Train: The 2026–2027 Travel Guide']],
    ['?lang=pl&type=outdoors', []],
  ]) {
    const { response, dom } = await page('/travel-guides' + query);
    try {
      const d = dom.window.document;
      const catalog = d.querySelector('#map-guides');
      assert.equal(response.status, 200);
      assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-guides');
      assert.equal(catalog.querySelector('form').method, 'get');
      assert.equal(catalog.querySelector('form').getAttribute('action'), '/travel-guides');
      assert.deepEqual([...catalog.querySelectorAll('form [name]')].map(el => el.name), ['q', 'country', 'type', 'lang']);
      const links = [...catalog.querySelectorAll('h2 a')];
      assert.deepEqual(links.map(a => a.textContent), expected, query);
      const list = JSON.parse(catalog.querySelector('script[type="application/ld+json"]').textContent);
      assert.equal(list.numberOfItems, links.length);
      assert.deepEqual(list.itemListElement.map(entry => entry.item.url), links.map(a => 'https://www.thewandered.com' + a.getAttribute('href')));
      assert.ok(catalog.querySelector('a[href="/travel-guides"]'));
      if (!expected.length) assert.match(catalog.textContent, /No guides match/);
      if (query.startsWith('?country=UA')) {
        assert.equal(links[0].hreflang, 'pl');
        assert.ok(catalog.querySelector('a[href="/global-weather?stop=703448"]'));
        assert.ok(catalog.querySelector('a[href="/live-flights-map"]'));
      }
      if (query.startsWith('?country=MY')) {
        assert.match(catalog.querySelector('h3').textContent, /Kuala Lumpur/);
        assert.ok(catalog.querySelector('a[href="/live-flights-map?airport=KUL"]'));
        assert.equal(catalog.querySelector('a[href="/explore-world-map?map=singapore"]'), null);
      }
    } finally { dom.window.close(); }
  }
});

test('new catalog cities pass the same location to weather, the map and airport boards', async () => {
  const { dom } = await page('/travel-guides?q=Lisbon');
  const card = dom.window.document.querySelector('#map-guides li');
  const paths = ['/explore-world-map?stop=2267057', '/global-weather?stop=2267057', '/live-flights-map?airport=LIS'];
  for (const href of paths) assert.ok(card.querySelector('a[href="' + href + '"]'), href);
  dom.window.close();
  for (const path of paths) {
    const { dom, response } = await page(path);
    try {
      const d = dom.window.document;
      assert.equal(response.status, 200);
      if (path.includes('world-map')) {
        assert.equal(d.querySelector('input[aria-label="From city"]').value, 'Lisbon');
        assert.ok(d.querySelector('a[href="' + paths[1] + '"]'));
        assert.ok(d.querySelector('a[href="' + paths[2] + '"]'));
      } else if (path.includes('weather')) assert.match(d.querySelector('main iframe').title, /Lisbon/);
      else assert.match(d.querySelector('main iframe').title, /near LIS/);
    } finally { dom.window.close(); }
  }
  const { dom: mixed } = await page('/explore-world-map?stop=2267057&map=montreal');
  assert.equal(mixed.window.document.querySelector('input[aria-label="From city"]').value, 'Montréal');
  mixed.window.close();
});

test('guide cards lead to a map with a working city forecast and relevant airport links', async () => {
  const { mapGuides } = loadTs('src/utils/mapGuides.ts');
  const airports = { 'new-york': 'JFK', montreal: 'YUL', shenandoah: 'IAD', uluru: 'AYQ', daintree: 'CNS', singapore: 'SIN' };
  const { dom } = await page('/travel-guides');
  try {
    for (const { id, article, place } of mapGuides) {
      const link = dom.window.document.querySelector('#map-guides a[href="/explore-world-map?map=' + id + '"]');
      assert.ok(link.closest('li').querySelector('a[href="' + article + '"]'));
      const map = await page(link.getAttribute('href'));
      try {
        const section = map.dom.window.document.getElementById('explore-world-map');
        assert.equal(section.querySelector('input[aria-label="From city"]').value, place.name);
        assert.ok(section.querySelector('a[href="/live-flights-map?airport=' + airports[id] + '"]'), id);
        const weather = section.querySelector('a[href="/global-weather?stop=' + place.id + '"]');
        const forecast = await page(weather.getAttribute('href'));
        try { assert.ok(forecast.dom.window.document.querySelector('main iframe').title.includes(place.name), id); }
        finally { forecast.dom.window.close(); }
      } finally { map.dom.window.close(); }
    }
  } finally { dom.window.close(); }
});

test('only Travel Resources advertises the dashboard install and its icons', async () => {
  const dashboard = '/travel-resources';
  const { dom } = await page(dashboard + '?airport=JFK&stop=mount-royal');
  try {
    const d = dom.window.document;
    const install = d.querySelector('main header nav button');
    assert.equal(install.textContent.trim(), 'Add to Home Screen');
    assert.equal(dom.window.getComputedStyle(install).display, 'none', 'hide the JS action when scripting is off');
    const links = d.querySelectorAll('link[rel="manifest"]');
    assert.equal(links.length, 1);
    const response = await fetch(new URL(links[0].href, base), { redirect: 'error' });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/manifest\+json/);
    const manifest = await response.json();
    assert.equal(manifest.id, dashboard);
    assert.equal(manifest.start_url, dashboard);
    assert.equal(manifest.scope, dashboard);
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.short_name, d.querySelector('meta[name="apple-mobile-web-app-title"]').content);
    const apple = d.querySelector('link[rel="apple-touch-icon"]');
    for (const size of [180, 192, 512]) {
      const icon = size === 180 ? apple.href : manifest.icons.find(item =>
        item.sizes === size + 'x' + size && !item.purpose).src;
      const url = new URL(icon, response.url);
      assert.equal(url.origin, base);
      const image = await fetch(url, { redirect: 'error' });
      assert.equal(image.status, 200);
      assert.equal(image.headers.get('content-type'), 'image/png');
      const png = Buffer.from(await image.arrayBuffer());
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
  } finally { dom.window.close(); }
  const other = await page('/global-weather');
  try { assert.equal(other.dom.window.document.querySelector('link[rel="manifest"]'), null); }
  finally { other.dom.window.close(); }
});

test('travel shortcuts, named sections and practical answers are usable without JavaScript', async () => {
  const { dom } = await page('/travel-resources');
  try {
    const d = dom.window.document;
    const expected = [
      ['live-flights-map', 'H2', 'Live Flight Tracker & Airport Delays'],
      ['global-weather', 'H2', '7-Day Weather Forecast by City'],
      ['travel-news-trends', 'H2', 'Latest Travel News & Updates'],
      ['explore-world-map', 'H2', 'Interactive World Map & Distance Calculator'],
      ['map-guides', 'H3', 'Explore Destinations & Travel Guides'],
    ];
    // The page shortcuts replace the desktop strip here. Keep the mobile menu available.
    assert.equal(d.querySelectorAll('[class*="toolLinks"] a').length, 0);
    assert.ok(d.querySelector('#mobile-navigation a[href="/live-flights-map"]'));
    const shortcuts = d.querySelector('main header nav[aria-label]');
    const links = [...shortcuts.querySelectorAll('a[href]')];
    assert.deepEqual(links.map(a => a.getAttribute('href')), resourcePages);
    checkTripTools(d, '/travel-resources');
    for (const [id, tag, title] of expected) {
      const sections = d.querySelectorAll('#' + id);
      assert.equal(sections.length, 1);
      const heading = d.getElementById(sections[0].getAttribute('aria-labelledby'));
      assert.ok(sections[0].contains(heading));
      assert.equal(heading.tagName, tag);
      assert.equal(heading.textContent, title);
    }
    assert.ok([...d.querySelectorAll('main h2, main h3, footer h2')].every(el => el.textContent.trim()));
    assert.ok(d.querySelector('footer h2'));
    const faq = d.querySelector('main section[aria-labelledby="travel-faq-title"]');
    assert.equal(faq.querySelectorAll('details').length, 5);
    for (const row of faq.querySelectorAll('details')) {
      assert.match(row.querySelector('summary').textContent, /\?$/);
      assert.ok(row.querySelector('p').textContent.trim().length > 50);
    }
    for (const link of d.querySelectorAll('main a[href^="#"]')) {
      assert.ok(d.getElementById(link.getAttribute('href').slice(1)), link.outerHTML);
    }
  } finally { dom.window.close(); }
});

test('travel metadata and breadcrumbs share a single canonical page across tool selections', async () => {
  const canonical = 'https://www.thewandered.com/travel-resources';
  for (const query of ['', '?map=daintree&airport=JFK&stop=mount-royal']) {
    const { response, dom } = await page('/travel-resources' + query);
    try {
      const d = dom.window.document;
      assert.equal(response.status, 200);
      assert.equal(d.querySelectorAll('link[rel="canonical"]').length, 1);
      assert.equal(d.querySelector('link[rel="canonical"]').href, canonical);
      assert.equal(d.querySelector('meta[property="og:url"]').content, canonical);
      assert.equal(d.querySelector('meta[name="robots"]').content, 'index, follow');
      assert.equal(d.title, 'Travel Tools: Flight Status, Weather & World Map | The Wandered');
      const description = d.querySelector('meta[name="description"]').content;
      assert.ok(description.startsWith('Check flight status and airport delays'));
      for (const [attr, prefix] of [['property', 'og'], ['name', 'twitter']]) {
        assert.equal(d.querySelector('meta[' + attr + '="' + prefix + ':title"]').content, d.title);
        assert.equal(d.querySelector('meta[' + attr + '="' + prefix + ':description"]').content, description);
      }
      const nodes = [...d.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
      const one = type => {
        const matches = nodes.filter(n => n['@type'] === type);
        assert.equal(matches.length, 1, type);
        return matches[0];
      };
      const web = one('WebPage'), trail = one('BreadcrumbList'), places = one('ItemList');
      assert.equal(web.url, canonical);
      assert.equal(web['@id'], canonical);
      assert.equal(web.name, d.title);
      assert.equal(web.description, description);
      assert.equal(web.headline, d.querySelector('main h1').textContent);
      assert.equal(web.inLanguage, d.documentElement.lang);
      assert.equal(web.breadcrumb['@id'], trail['@id']);
      assert.equal(web.mentions['@id'], places['@id']);
      assert.equal(places.name, d.getElementById('map-guides-title').textContent);
      const nav = d.querySelector('main nav[aria-label="Breadcrumbs"]');
      assert.equal(nav.querySelector('a').href, 'https://www.thewandered.com/');
      assert.equal(nav.querySelector('[aria-current="page"]').textContent, 'Travel Resources');
      assert.deepEqual(trail.itemListElement, [...nav.querySelectorAll('li')].map((item, i) => ({
        '@type': 'ListItem', position: i + 1, name: item.textContent, item: item.querySelector('a')?.href ?? canonical,
      })));
    } finally { dom.window.close(); }
  }
});

test('the news feed and its citations share server-rendered content, including the native disclosure', async () => {
  const { currentNews } = loadTs('src/utils/travelNews.ts');
  const stories = currentNews(travelNews);
  const { dom } = await page('/travel-resources');
  try {
    const d = dom.window.document;
    const feed = d.getElementById('travel-news-trends');
    const cards = [...feed.querySelectorAll('article')];
    const canonical = 'https://www.thewandered.com/travel-resources';
    const web = [...d.querySelectorAll('script[type="application/ld+json"]')]
      .map(node => JSON.parse(node.textContent)).find(node => node['@type'] === 'WebPage');
    assert.doesNotMatch(d.documentElement.outerHTML, /rss\.bloople\.net|news\.google\.com/);
    assert.equal(feed.querySelector('iframe'), null);
    assert.ok(feed.querySelector('a[href="/travel-news"]'), 'The archive stays accessible when all briefs expire');
    assert.match(d.querySelector('body > footer').textContent, /No claim to original U.S. Government works/);
    assert.equal(cards.length, stories.length);
    if (!stories.length) {
      assert.match(feed.textContent, /No current updates/);
      assert.equal(web.hasPart, undefined);
      return;
    }
    assert.ok(feed.querySelector('a[href="/authors#travel-news-policy"]'));
    assert.equal(web.hasPart['@id'], canonical + '#' + feed.id);
    assert.equal(web.hasPart.name, feed.querySelector('h2').textContent);
    assert.equal(web.hasPart.hasPart.length, cards.length);
    assert.deepEqual([...feed.querySelectorAll('button[aria-pressed]')].map(node => node.textContent),
      ['All News', 'Flights', 'Travel Alerts', 'Destinations', 'National Parks', 'Travel Deals']);
    assert.equal(feed.querySelector('button[aria-pressed="true"]').textContent, 'All News');
    const details = feed.querySelector('details');
    if (stories.length > 6) {
      assert.equal(details.open, false);
      assert.match(details.querySelector('summary').textContent, /Show more news/);
    } else assert.equal(details, null);
    cards.forEach((card, i) => {
      const story = stories[i];
      const item = web.hasPart.hasPart[i];
      assert.equal(Boolean(card.closest('details')), i >= 6);
      assert.equal(card.id, 'news-' + story.id);
      assert.equal(item['@id'], canonical + '#' + card.id);
      const headline = card.querySelector('h3 > a');
      assert.equal(headline.textContent, story.title);
      assert.equal(headline.getAttribute('href'), '/travel-news/' + story.id);
      assert.equal(item.url, newsHome + '/' + story.id);
      assert.equal(item.name, headline.textContent);
      assert.equal(item.text, card.querySelector('p').textContent);
      assert.equal(item.citation.url, story.source.href);
      assert.equal(card.querySelector('time').dateTime, story.source.date);
      assert.ok(card.querySelector('time').textContent.startsWith(story.source.updated ? 'Source updated' : 'Source published'));
      assert.ok(card.textContent.includes(story.photo.credit));
      assert.equal(card.querySelector('strong').textContent.endsWith('· Guide'), story.format === 'guide');
      const img = card.querySelector('img');
      assert.equal(img.getAttribute('loading'), 'lazy');
      assert.equal(img.alt, story.photo.alt);
      assert.equal(new URL(item.image).pathname, img.getAttribute('src'));
      const links = [...card.querySelectorAll('a')];
      assert.deepEqual(links.map(a => a.getAttribute('href')),
        ['/travel-news/' + story.id, ...story.links.map(link => link.href), story.source.href, story.photo.href]);
      for (const link of links.filter(a => /^(https:\/\/|\/travel-resources)/.test(a.getAttribute('href')))) {
        assert.equal(link.target, '_blank');
        assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'));
      }
    });
  } finally { dom.window.close(); }
});

function checkNewsPage(d, canonical, type) {
  assert.equal(d.querySelectorAll('h1').length, 1);
  assert.equal(d.querySelectorAll('link[rel="canonical"]').length, 1);
  assert.equal(d.querySelector('link[rel="canonical"]').href, canonical);
  assert.ok(!d.querySelector('meta[name="robots"][content*="noindex"]'));
  assert.equal(d.querySelector('meta[property="og:url"]').content, canonical);
  assert.equal(d.querySelector('meta[property="og:type"]').content, type);
  const description = d.querySelector('meta[name="description"]').content;
  assert.ok(d.title.trim() && description.trim());
  assert.equal(d.querySelector('meta[property="og:title"]').content, d.title);
  assert.equal(d.querySelector('meta[property="og:description"]').content, description);
  assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
  assert.equal(d.querySelector('meta[name="twitter:image"]').content, d.querySelector('meta[property="og:image"]').content);
  const { inspectPage } = require('../scripts/lib/seo-release-audit.cjs');
  assert.deepEqual(inspectPage(d.documentElement.outerHTML, canonical).errors, []);
  const schemas = [...d.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
  const trail = schemas.find(node => node['@type'] === 'BreadcrumbList').itemListElement;
  assert.equal(trail.at(-1).item, canonical);
  assert.ok(trail.some(crumb => crumb.item === newsHome && crumb.name === 'Travel News'));
  return schemas;
}

test('Travel News HTML, archive links and structured data agree on each slice without JavaScript', async () => {
  const seen = [];
  let path = '/travel-news';
  for (let i = 1; path; i++) {
    const { response, dom } = await page(path);
    try {
      assert.equal(response.status, 200);
      const d = dom.window.document;
      const canonical = new URL(path, newsHome).href;
      const schemas = checkNewsPage(d, canonical, 'website');
      assert.equal(d.querySelector('main h1').textContent, i === 1 ? 'Travel News' : 'Travel News · Page ' + i);
      assert.ok(d.querySelector('main a[href="/authors#travel-news-policy"]'));
      const links = [...d.querySelectorAll('main ol a[href^="/travel-news/"]')];
      const expected = publishedNews.slice(seen.length, seen.length + (i === 1 ? 21 : 50));
      assert.deepEqual(links.map(link => link.getAttribute('href')), Array.from(expected, story => '/travel-news/' + story.id));
      const collection = schemas.find(node => node['@type'] === 'CollectionPage');
      assert.equal(collection.url, canonical);
      assert.equal(collection.mainEntity['@type'], 'ItemList');
      const entries = collection.mainEntity.itemListElement;
      assert.equal(entries.length, expected.length);
      entries.forEach((entry, n) => {
        assert.equal(entry.position, n + 1);
        assert.equal(links[n].querySelector(i === 1 && n < 11 ? 'h2' : 'h3').textContent, entry.name);
        if (expected[n].id === 'badwater-road-december-2026') {
          assert.equal(entry.name, 'All Death Valley park roads closed as of January 2, 2027');
          assert.doesNotMatch(links[n].textContent, /Death Valley reopens/);
        }
        assert.equal(links[n].querySelector('strong').textContent.endsWith('· Guide'), expected[n].format === 'guide');
        assert.equal(entry.url ?? entry.item?.url ?? entry.item, new URL(links[n].getAttribute('href'), newsHome).href);
      });
      seen.push(...expected);
      assert.equal(d.querySelectorAll('main #archive-rows li').length, Math.max(0, expected.length - (i === 1 ? 11 : 0)));
      assert.equal(d.querySelectorAll('main #archive-rows img, main iframe').length, 0);
      assert.equal(d.querySelector('main a[rel="prev"]')?.getAttribute('href'),
        i === 1 ? undefined : i === 2 ? '/travel-news' : '/travel-news?page=' + (i - 1));
      path = d.querySelector('main a[rel="next"]')?.getAttribute('href');
      assert.equal(path, seen.length < publishedNews.length ? '/travel-news?page=' + (i + 1) : undefined);
      checkTripTools(d, '/travel-news');
    } finally { dom.window.close(); }
  }
  assert.equal(seen.length, publishedNews.length);
});

test('Travel News filters and numbered page boundaries work before hydration', async () => {
  const { response, dom } = await page('/travel-news?category=flights');
  try {
    assert.equal(response.status, 200);
    const d = dom.window.document;
    assert.ok(d.querySelector('meta[name="robots"][content*="noindex"]'));
    assert.equal(d.querySelector('main a[aria-current="page"]').textContent, 'Flights');
    const hrefs = [...d.querySelectorAll('main ol a[href^="/travel-news/"]')].map(a => a.getAttribute('href'));
    assert.deepEqual(hrefs, Array.from(publishedNews.filter(s => s.category === 'Flights').slice(0, 21), s => '/travel-news/' + s.id));
  } finally { dom.window.close(); }
  for (const suffix of ['page=0', 'page=99999999', 'page=1&page=2', 'category=undefined', 'category=flights&category=flights']) {
    const bad = await fetch(base + '/travel-news?' + suffix);
    assert.equal(bad.status, 404, suffix);
  }
  const alias = await fetch(base + '/travel-news?category=flights&page=1', { redirect: 'manual' });
  assert.equal(alias.status, 308);
  assert.equal(new URL(alias.headers.get('location'), base).search, '?category=flights');
});

test('Travel News continuation sends compact rows and rejects invalid requests or missing cursors', async () => {
  const url = base + '/api/travel-news-archive?page=2';
  for (const suffix of ['', '&after=../bad', '&page=3&after=test', '&after=a&after=b', '&category=bad&after=x']) {
    assert.equal((await fetch(url + suffix)).status, 400);
  }
  assert.equal((await fetch(url + '&after=withdrawn-id')).status, 409);
  const response = await fetch(url + '&after=' + publishedNews[0].id);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { rows, remaining } = await response.json();
  assert.deepEqual(rows.map(s => s.id), Array.from(publishedNews.slice(1, 51), s => s.id));
  assert.equal(remaining, Math.max(0, publishedNews.length - 51));
  assert.ok(rows.every(s => !('photo' in s || 'links' in s || 'source' in s || 'summary' in s || 'description' in s)));
});

for (const story of publishedNews) {
  test('Travel News story HTML, attribution and citations match the article schema for ' + story.id, async () => {
    const { response, dom } = await page('/travel-news/' + story.id);
    try {
      assert.equal(response.status, 200);
      const d = dom.window.document;
      const canonical = newsHome + '/' + story.id;
      const schemas = checkNewsPage(d, canonical, 'article');
      const article = d.querySelector('main article');
      assert.equal(article.querySelector('h1').textContent, story.title);
      assert.ok(article.textContent.includes(story.summary));
      assert.ok([...article.querySelectorAll('time')].some(t => t.dateTime === story.published));
      assert.equal(article.querySelector('img').alt, story.photo.alt);
      const links = [...article.querySelectorAll('a[href]')].filter(link => !link.closest('[hidden]'));
      for (const href of [story.source.href, story.photo.href]) assert.ok(links.some(link => link.href === href), href);
      const articles = schemas.filter(node => ['Article', 'NewsArticle'].includes(node['@type']));
      assert.equal(articles.length, 1);
      const [schema] = articles;
      assert.equal(schema['@type'], story.format === 'guide' ? 'Article' : 'NewsArticle');
      assert.equal(article.querySelector('header strong').textContent.endsWith('· Guide'), story.format === 'guide');
      const disclosure = article.querySelector('header a[href="/authors#travel-news-policy"]');
      assert.equal(disclosure?.textContent, story.aiDrafted ? 'Drafted with AI' : undefined);
      assert.equal(article.querySelector('header time').dateTime, story.published);
      assert.equal(article.querySelector('#sources time').dateTime, story.source.date);
      assert.match(article.querySelector('#sources').textContent, story.source.updated ? /Source updated/ : /Source published/);
      assert.equal(schema.author.name, article.querySelector('header a[href="/authors#editorial-information"]').textContent);
      assert.equal(schema.author.url, 'https://www.thewandered.com/authors#editorial-information');
      assert.ok(article.querySelector('figcaption').textContent.includes(story.photo.credit));
      assert.match(d.querySelector('body > footer').textContent, /No claim to original U.S. Government works/);
      assert.deepEqual(schema.citation.map(c => c.url).sort(),
        links.filter(link => link.closest('aside') && link.href.startsWith('https://')).map(link => link.href).sort());
      const closure = article.querySelector('[role="note"][aria-label="Death Valley road closures"]');
      if (story.id === 'badwater-road-december-2026') {
        assert.ok(closure);
        assert.equal(article.querySelector('header').nextElementSibling, closure);
        assert.equal(closure.querySelector('time').dateTime, '2027-01-02T10:26:00-08:00');
        assert.match(closure.textContent, /January 2, 2027, 10:26 a.m. PT/);
        assert.match(closure.textContent, /all park roads were closed/);
        assert.match(closure.textContent, /shelter in place/);
        assert.match(closure.textContent, /Badwater Road closed again on January 1/);
        const caltrans = 'https://roads.dot.ca.gov/?roadnumber=190';
        assert.deepEqual([...closure.querySelectorAll('a')].map(a => a.href), [
          'https://www.nps.gov/deva/planyourvisit/conditions.htm#npmap_4280097e-4545-4e0e-bf36-5f5129b007e7',
          caltrans,
        ]);
        assert.match(story.summary, /State Route 190 was closed between US 395 and SR 127/);
        assert.ok(d.title.includes('All Death Valley park roads closed as of January 2, 2027'));
        assert.match(schema.description, /January 2, 2027.*all roads in Death Valley National Park closed/);
        assert.equal(d.querySelector('meta[name="description"]').content, schema.description);
        assert.equal(d.querySelector('meta[name="twitter:title"]').content, d.title);
        assert.equal(d.querySelector('meta[name="twitter:description"]').content, schema.description);
        assert.equal(schema.datePublished, '2026-12-26');
        assert.equal(schema.dateModified, '2027-01-02');
        assert.equal(d.querySelector('meta[property="article:published_time"]').content, schema.datePublished);
        assert.equal(d.querySelector('meta[property="article:modified_time"]').content, schema.dateModified);
        assert.equal(schema.citation[0].url, 'https://www.nps.gov/deva/learn/news/12-9-2026.htm');
        assert.equal(schema.citation[1].dateModified, '2027-01-02');
        assert.ok(schema.citation.some(ref => ref.url === caltrans));
        assert.ok(article.querySelector('aside time[datetime="2027-01-02"]'));
        assert.match(article.textContent, /Original report from December 26, 2026/);
        assert.match(article.textContent, /crews had reopened the first 17 miles of Badwater Road/);
        assert.match(article.textContent, /December 17 report still listed the southern section to Shoshone as closed/);
      } else {
        assert.equal(closure, null);
      }
      assert.equal(schema.url, canonical);
      assert.equal(schema.headline, story.title);
      assert.equal(schema.datePublished, story.published);
      assert.equal(schema.author['@type'], 'Organization');
      assert.ok(schema.author.name);
      const photo = '/travel-news/large/' + path.basename(story.photo.src, '.webp') + '.jpg';
      assert.ok(Array.isArray(schema.image));
      assert.equal(schema.image[0], new URL(photo, newsHome).href);
      assert.equal(d.querySelector('meta[property="og:image"]').content, schema.image[0]);
      const image = await fetch(base + photo);
      assert.equal(image.status, 200);
      assert.match(image.headers.get('content-type'), /^image\/jpeg/);
      assert.equal(Buffer.from(await image.arrayBuffer()).subarray(0, 3).toString('hex'), 'ffd8ff');
    } finally { dom.window.close(); }
  });
}

test('Travel News query variants stay canonical and unknown slugs return 404 with noindex', async () => {
  for (const route of ['/travel-news', ...publishedNews.slice(0, 1).map(story => '/travel-news/' + story.id)]) {
    const { response, dom } = await page(route + '?utm_source=fixture&ref=test');
    try {
      assert.equal(response.status, 200);
      const d = dom.window.document;
      const canonical = new URL(route, newsHome).href;
      assert.equal(d.querySelector('link[rel="canonical"]').href, canonical);
      assert.equal(d.querySelector('meta[property="og:url"]').content, canonical);
    } finally { dom.window.close(); }
  }
  const { response, dom } = await page('/travel-news/fixture-unknown-news-story');
  try {
    assert.equal(response.status, 404);
    assert.ok(dom.window.document.querySelector('meta[name="robots"][content*="noindex"]'));
  } finally { dom.window.close(); }
});

test('verified notices and their citations appear and expire without a rebuild', async () => {
  const now = new Date();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(now);
  const notice = {
    title: 'New flights to Montréal', publisher: 'pit', date: today, checkedAt: now.toISOString(),
    category: 'Flights', url: 'https://blueskypit.com/fixture-nonstop/',
  };
  const items = [notice, notice, { ...notice, url: 'https://untrusted.example/example/' },
    ...[1, 2, 3].map(i => ({ ...notice, title: 'New flight ' + i, url: notice.url + i }))];
  function write(data) {
    publicEdition.snapshot = {
      version: 1, items: data, generatedAt: notice.checkedAt,
      sources: [{ id: 'state', unavailable: true, error: 'private error details' }, { id: 'nps', failures: 2 },
        { id: 'faa', error: 'private error details' }, { id: 'pit', verified: 4 }, { id: 'untrusted', failures: 1 }],
    };
  }
  async function verify(expected) {
    const { dom } = await page('/travel-resources');
    try {
      const d = dom.window.document;
      const feed = d.querySelector('#travel-news-trends');
      const links = [...feed.querySelectorAll('section[aria-labelledby="official-news-title"] li a')];
      const web = [...d.querySelectorAll('script[type="application/ld+json"]')]
        .map(node => JSON.parse(node.textContent)).find(node => node['@type'] === 'WebPage');
      const cited = web.hasPart?.citation || [];
      assert.equal(links.length, expected);
      assert.deepEqual(cited.map(item => item.url), links.map(link => link.href));
      assert.doesNotMatch(feed.outerHTML, /untrusted\.example/);
      if (expected) {
        assert.equal(links[0].target, '_blank');
        assert.ok(links[0].relList.contains('noopener'));
        assert.equal(links[0].querySelector('time').dateTime, today);
        assert.equal(links[0].closest('li').dataset.checkedAt, notice.checkedAt);
        assert.equal(feed.dataset.newsScan, notice.checkedAt);
        assert.equal(feed.dataset.newsIssues, 'state-unavailable nps-unconfirmed faa-invalid');
        assert.doesNotMatch(d.documentElement.outerHTML, /private error details/);
        assert.ok(links[0].textContent.includes(notice.title));
        assert.equal(cited[0].name, notice.title);
        assert.equal(cited[0].datePublished, today);
        assert.ok(links[3].closest('details'));
      } else assert.equal(feed.querySelector('#official-news-title'), null);
    } finally { dom.window.close(); }
  }
  try {
    write(items);
    await verify(4);
    write([{ ...notice, checkedAt: new Date(now.getTime() - 86400000).toISOString() }]);
    await verify(0);
    publicEdition.snapshot = 'broken';
    await verify(0);
  } finally { publicEdition.snapshot = null; }
});

test('travel resources open New York City with a worldwide search and an embedded Windy map', async () => {
  const { response, dom } = await page('/travel-resources');
  const d = dom.window.document;
  assert.equal(response.status, 200);
  assert.equal(d.querySelectorAll('h1').length, 1);
  const expected = [
    ['live-flights-map', 'https://globe.adsbexchange.com/', 'https://globe.adsbexchange.com/'],
  ];
  const weather = d.getElementById('global-weather');
  assert.ok(weather);
  assert.equal(weather.getAttribute('aria-labelledby'), weather.querySelector('h2').id);
  assert.equal(weather.querySelector('h2').textContent, '7-Day Weather Forecast by City');
  assert.match(weather.querySelector('p').textContent, /local to your destination/);
  assert.ok(weather.querySelector('form[role="search"] input[role="combobox"][aria-label]'));
  assert.ok(weather.querySelector('button[type="submit"]'));
  assert.ok(weather.querySelector('button[aria-pressed="true"]').textContent.includes('°F'));
  assert.ok(weather.querySelector('a[href="https://api.met.no/"]'));
  assert.ok(weather.querySelector('a[href="https://www.geonames.org/"]'));
  assert.ok(weather.querySelector('a[href="https://creativecommons.org/licenses/by/4.0/"]'));
  const active = weather.querySelectorAll('[aria-label="Quick destinations"] button[aria-pressed="true"]');
  assert.equal(active.length, 1);
  assert.equal(active[0].textContent, 'New York City');
  const frame = weather.querySelector('iframe');
  assert.match(frame.title, /New York City/);
  assert.equal(frame.getAttribute('loading'), 'lazy');
  assert.equal(frame.closest('a'), null);
  const src = new URL(frame.src);
  assert.equal(src.origin, 'https://embed.windy.com');
  assert.equal(src.searchParams.get('overlay'), 'temp');
  assert.equal(src.searchParams.get('metricTemp'), '°F');
  assert.equal(src.searchParams.get('lat'), '40.7143');
  assert.equal(src.searchParams.get('lon'), '-74.0060');
  const map = weather.querySelector('a[href^="https://www.windy.com/"]');
  assert.equal(map.target, '_blank');
  assert.ok(map.relList.contains('noopener') && map.relList.contains('noreferrer'));
  assert.equal(d.querySelector('a[href="/travel-resources/global-weather"]'), null);
  assert.equal(d.querySelectorAll('main iframe').length, expected.length + 1);
  const titles = [frame.title];
  for (const [id, src, sourceUrl] of expected) {
    const section = d.getElementById(id); assert.ok(section);
    const heading = section.querySelector('h2'); assert.ok(heading);
    assert.equal(section.getAttribute('aria-labelledby'), heading.id);
    assert.ok(section.querySelector('p').textContent.length > 80, 'Original explanation outside iframe');
    const frame = section.querySelector('iframe');
    assert.equal(frame.getAttribute('src'), src, 'Existing embed URL preserved exactly');
    assert.equal(frame.closest('a'), null);
    assert.equal(heading.closest('a'), null);
    assert.equal(frame.getAttribute('loading'), 'lazy');
    assert.ok(frame.title.length > 20); titles.push(frame.title);
    assert.ok(Number(frame.getAttribute('width')) > 0);
    assert.ok(Number(frame.getAttribute('height')) > 0);
    assert.equal(frame.hasAttribute('sandbox'), false, 'No new sandbox restrictions on existing providers');
    const link = section.querySelector('a'); assert.equal(link.href, sourceUrl);
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'));
    assert.ok(link.textContent.includes('new tab'));
    assert.equal(d.querySelector(`a[href="/travel-resources/${id}"]`), null);
  }
  assert.equal(new Set(titles).size, expected.length + 1);
  assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-resources');
  assert.ok(d.querySelector('meta[property="og:image"]').content.startsWith('https://'));
  assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
  assert.ok(d.querySelector('meta[name="twitter:image"]').content.startsWith('https://'));
  dom.window.close();
});

test('world map renders independent city searches and useful New York links before map tiles load', async () => {
  const { dom } = await page('/travel-resources');
  try {
    const d = dom.window.document;
    const section = d.getElementById('explore-world-map');
    const heading = section.querySelector('h2');
    assert.equal(heading.textContent, 'Interactive World Map & Distance Calculator');
    assert.equal(section.getAttribute('aria-labelledby'), heading.id);
    assert.equal(heading.closest('a'), null);
    assert.equal(section.querySelector('iframe'), null);
    assert.equal(d.querySelector('img[src*="tile.openstreetmap.org"], link[rel="preload"][href*="tile.openstreetmap.org"]'), null);
    assert.equal(d.querySelector('a[href="/travel-resources/explore-world-map"]'), null);
    assert.match(section.textContent, /New York City/);

    const lists = new Set([d.querySelector('#global-weather [role="combobox"]').getAttribute('aria-controls')]);
    for (const label of ['From city', 'To city']) {
      const input = section.querySelector(`input[role="combobox"][aria-label="${label}"]`);
      assert.ok(input, label);
      const id = input.getAttribute('aria-controls');
      const list = d.getElementById(id);
      assert.ok(section.contains(list) && list.getAttribute('role') === 'listbox');
      assert.equal(lists.has(id), false, 'Each search must control its own list');
      lists.add(id);
    }

    for (const code of ['JFK', 'LGA', 'EWR']) {
      const link = section.querySelector(`a[href="/travel-resources?airport=${code}#live-flights-map"]`);
      assert.ok(link, code);
      assert.ok(link.textContent.includes(code));
    }
    const map = section.querySelector('a[href^="https://www.openstreetmap.org/"]');
    assert.equal(map.target, '_blank');
    assert.ok(map.relList.contains('noopener') && map.relList.contains('noreferrer'));
  } finally { dom.window.close(); }
});

test('map guides link to the articles and describe the same six places in structured data', async () => {
  const { mapGuides } = require('./helpers/load-ts.cjs')('src/utils/mapGuides.ts');
  const { dom } = await page('/travel-resources');
  try {
    const d = dom.window.document;
    const cards = d.querySelectorAll('#map-guides li');
    assert.equal(cards.length, 6);
    assert.equal(cards.length, mapGuides.length);
    const list = [...d.querySelectorAll('script[type="application/ld+json"]')]
      .map(script => JSON.parse(script.textContent)).find(value => value['@id'] === 'https://www.thewandered.com/travel-resources#map-guides');
    assert.equal(list['@type'], 'ItemList');
    assert.equal(list.itemListElement.length, cards.length);
    for (const [index, guide] of mapGuides.entries()) {
      const card = cards[index];
      assert.equal(card.querySelector('h4').textContent, guide.label);
      assert.equal(card.querySelectorAll('a[href="' + guide.article + '"]').length, 1);
      assert.equal(card.querySelectorAll('a[href="/travel-resources?map=' + guide.id + '#explore-world-map"]').length, 1);
      assert.equal(card.querySelector('img').alt, guide.imageAlt);
      assert.equal(card.querySelector('a[href="' + guide.article + '"]').textContent.trim(), guide.linkText);
      assert.ok(card.querySelector('a[href*="?map="]').textContent.includes(guide.label));
      const { position, item } = list.itemListElement[index];
      assert.equal(position, index + 1);
      assert.equal(item['@type'], 'Place');
      assert.equal(item.name, guide.label);
      assert.deepEqual(item.geo, { '@type': 'GeoCoordinates', latitude: guide.place.lat, longitude: guide.place.lon });
      assert.deepEqual(item.subjectOf, {
        '@type': 'BlogPosting', url: 'https://www.thewandered.com' + guide.article, headline: guide.title,
      });
    }
  } finally { dom.window.close(); }
});

test('map links preselect a place, its nearby airports and weather in the initial HTML', async () => {
  const { mapGuides, mapHref } = require('./helpers/load-ts.cjs')('src/utils/mapGuides.ts');
  const airports = { 'new-york': 'JFK', montreal: 'YUL', shenandoah: 'IAD', uluru: 'AYQ', daintree: 'CNS', singapore: 'SIN' };
  for (const { id, place } of mapGuides) {
    const { response, dom } = await page(mapHref(id));
    try {
      const d = dom.window.document;
      assert.equal(response.status, 200, id);
      assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-resources');
      const section = d.getElementById('explore-world-map');
      assert.equal(section.querySelector('input[aria-label="From city"]').value, place.name, id);
      const map = new URL(section.querySelector('a[href^="https://www.openstreetmap.org/"]').href);
      assert.equal(map.searchParams.get('mlat'), String(place.lat), id);
      assert.equal(map.searchParams.get('mlon'), String(place.lon), id);
      assert.ok(section.querySelector('a[href="/travel-resources?airport=' + airports[id] + '#live-flights-map"]'), id);
      const weather = new URL(d.querySelector('#global-weather iframe').src);
      assert.equal(weather.searchParams.get('lat'), place.lat.toFixed(4), id);
      assert.equal(weather.searchParams.get('lon'), place.lon.toFixed(4), id);
    } finally { dom.window.close(); }
  }
});

test('invalid map IDs fall back to New York and explicit airport and weather selections take priority', async () => {
  for (const query of ['map=unknown', 'map=montreal&map=uluru']) {
    const { dom } = await page('/travel-resources?' + query);
    try {
      const d = dom.window.document;
      assert.equal(d.querySelector('#explore-world-map input[aria-label="From city"]').value, 'New York City');
      assert.match(d.querySelector('#global-weather iframe').title, /New York City/);
      assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-resources');
    } finally { dom.window.close(); }
  }
  const { dom } = await page('/travel-resources?map=singapore&airport=JFK&stop=mount-royal');
  try {
    const d = dom.window.document;
    assert.equal(d.querySelector('#explore-world-map input[aria-label="From city"]').value, 'Singapore');
    assert.ok(d.querySelector('#explore-world-map a[href="/travel-resources?airport=SIN#live-flights-map"]'));
    assert.ok(d.querySelector('#live-flights-map a[href="https://www.flightstats.com/v2/flight-tracker/arrivals/JFK"]'));
    assert.match(d.querySelector('#global-weather iframe').title, /Kondiaronk/);
    assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-resources');
  } finally { dom.window.close(); }
});

test('flight checks work in the initial HTML, independently of the aircraft map', async () => {
  const { dom } = await page('/travel-resources');
  try {
    const { document, FormData } = dom.window;
    const section = document.getElementById('live-flights-map');
    const frame = section.querySelector('iframe');
    const map = section.querySelector('a[href="https://globe.adsbexchange.com/"]');
    const form = section.querySelector('form');
    for (const item of [form, map]) {
      assert.ok(item.compareDocumentPosition(frame) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
      assert.equal(item.target, '_blank');
      assert.match(item.getAttribute('rel'), /noopener/);
    }
    assert.equal(form.method, 'get');
    assert.equal(form.action, 'https://www.fly.faa.gov/fly/flyfaa/flyfaaindex');
    const field = form.querySelector('select[name="ARPT"]');
    assert.equal(field.labels[0].textContent, 'U.S. airport delays');
    assert.equal(field.value, '');
    assert.equal(form.checkValidity(), false);
    const codes = Array.from(field.options, option => option.value).filter(Boolean);
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(codes.every(code => /^[A-Z]{3}$/.test(code)));
    for (const code of ['JFK', 'LGA', 'ORD', 'MDW', 'LAX']) {
      field.value = code;
      assert.ok(form.checkValidity());
      assert.equal(new URLSearchParams(new FormData(form)).toString(), 'ARPT=' + code + '&p=1');
    }
    assert.ok(section.querySelector('a[href="https://nasstatus.faa.gov/"]'));
    const carriers = [...section.querySelectorAll('li a')];
    assert.deepEqual(carriers.map(link => new URL(link.href).hostname), [
      'www.aa.com', 'www.delta.com', 'www.flyfrontier.com', 'www.jetblue.com', 'www.southwest.com', 'www.united.com',
    ]);
    for (const link of section.querySelectorAll('a')) {
      assert.equal(link.protocol, 'https:');
      assert.equal(link.target, '_blank');
      assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'));
    }
  } finally { dom.window.close(); }
});

test('worldwide airport directory has searchable codes and routes to airport-specific links', async () => {
  const { airportIndex, searchAirports, flightLinks } = require('./helpers/load-ts.cjs')('src/utils/airports.ts');
  const response = await fetch(base + '/data/airports-v1.json');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /json/);
  const airports = airportIndex(await response.json());
  assert.ok(airports.length > 3900);
  assert.equal(new Set(airports.map(a => a.code)).size, airports.length);
  assert.ok(new Set(airports.map(a => a.country)).size >= 230);
  const hosts = new Set(['www.flightstats.com', 'www.fids.live', 'airportinfo.live', 'www.flightview.com', 'ourairports.com']);
  for (const item of airports) {
    const { delay, boards } = flightLinks(item);
    assert.ok(boards.length >= 1);
    if (item.backup) assert.equal(boards.at(-1).url, 'https://www.flightview.com/airport/' + item.code);
    for (const board of boards) {
      const url = new URL(board.url);
      assert.equal(url.protocol, 'https:');
      assert.ok(hosts.has(url.hostname));
      assert.ok(url.pathname.toUpperCase().split('/').includes(item.board === 'our' ? item.slug : item.code));
    }
    if (item.faa) {
      assert.equal(item.country, 'United States');
      assert.equal(delay.url, 'https://www.fly.faa.gov/fly/flyfaa/flyfaaindex?ARPT=' + item.code + '&p=1');
    } else if (item.board === 'stats') {
      assert.equal(delay.url, 'https://www.flightstats.com/v2/airport-conditions/' + item.code);
    } else assert.equal(delay, null);
  }
  assert.ok(airports.filter(a => a.faa).length > 250);
  const find = text => searchAirports(airports, text);
  for (const [query, code] of [['phl', 'PHL'], ['EGLL', 'LHR'], ['montreal', 'YUL'], ['Warszawa', 'WAW'],
    ['Rzeszow', 'RZE'], ['Singapore', 'SIN'], ['東京', 'HND'], ['sao paulo', 'GRU'], ['Paris France', 'CDG']]) {
    assert.ok(find(query).slice(0, 5).some(item => item.code === code), query);
  }
  for (const code of ['JFK', 'LGA', 'EWR']) assert.ok(find('new york').some(a => a.code === code));
  assert.equal(flightLinks(find('PHL')[0]).delay.label, 'Check FAA');
  assert.equal(flightLinks(find('LHR')[0]).delay.label, 'Check delays');
  assert.equal(find('nonexistentairport12345').length, 0);
  assert.ok(!airports.some(a => a.code === 'XXX' || a.code === 'PFN'));
});

test('airport links render the correct board and map before hydration without changing the canonical', async () => {
  for (const [query, code, lat, lon] of [
    ['JFK', 'JFK', '40.63945', '-73.77932'],
    ['YUL', 'YUL', '45.46784', '-73.74229'],
    ['lhr', 'LHR', '51.47075', '-0.45991'],
    ['XXX'], ['JFK&airport=YUL'], ['JFK%2Fdetails'],
  ]) {
    const { dom } = await page('/travel-resources?airport=' + query + '&stop=mount-royal');
    try {
      const d = dom.window.document;
      assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com/travel-resources');
      assert.match(d.querySelector('#global-weather iframe').title, /Kondiaronk/);
      const section = d.getElementById('live-flights-map');
      const frame = section.querySelector('iframe');
      const globe = 'https://globe.adsbexchange.com/';
      if (!code) {
        assert.equal(frame.src, globe);
        assert.ok(section.querySelector('select[name="ARPT"]'));
        assert.equal(section.querySelector('a[href*="/arrivals/"]'), null);
        continue;
      }
      assert.equal(frame.src, globe + '?lat=' + lat + '&lon=' + lon + '&zoom=11');
      assert.equal(section.querySelector('a').href, frame.src);
      assert.equal(section.querySelector('select[name="ARPT"]'), null);
      for (const direction of ['arrivals', 'departures']) {
        const url = 'https://www.flightstats.com/v2/flight-tracker/' + direction + '/' + code;
        assert.equal(section.querySelectorAll('a[href="' + url + '"]').length, 1);
      }
      const delay = code === 'JFK' ? 'https://www.fly.faa.gov/fly/flyfaa/flyfaaindex?ARPT=JFK&p=1'
        : 'https://www.flightstats.com/v2/airport-conditions/' + code;
      assert.ok(section.querySelector('a[href="' + delay + '"]'));
    } finally { dom.window.close(); }
  }
});

test('airline search supports flight numbers and distinguishes shared airline codes', async () => {
  const { airlineIndex, airlineLinks, searchAirlines, sharedCode, unlistedFlight, routeSearch } =
    require('./helpers/load-ts.cjs')('src/utils/airlines.ts');
  const response = await fetch(base + '/data/airlines-v1.json');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /json/);
  const index = airlineIndex(await response.json());
  assert.ok(index.length >= 700);
  assert.equal(new Set(index.map(item => item.code)).size, index.length);
  assert.ok(new Set(index.map(item => item.country)).size >= 170);

  const find = text => searchAirlines(index, text);
  for (const airline of index) {
    assert.equal(find(airline.name)[0], airline, airline.name);
    for (const code of [airline.iata, airline.icao].filter(Boolean)) {
      assert.ok(find(code + '0026').includes(airline), code);
    }
  }
  for (const [brand, code] of [['Fly91', 'IC'], ['fly9', 'IC'], ['Fly 91', 'IC'], ['Fly2', 'F6'], ['Jet2', 'LS']]) {
    const airline = find(brand)[0];
    assert.equal(airline?.code, code, brand);
    assert.equal(airlineLinks(airline, brand).tracker, null, 'Brand digits must not prefill a flight');
  }
  assert.equal(find('ZZZ123').length, 0);
  assert.equal(unlistedFlight('ZZZ123').url, 'https://www.flightradar24.com/data/flights/zzz123');
  for (const [query, code] of [['aa100', 'AA'], ['AAL 100', 'AA'], ['delta', 'DL'], ['jet blue', 'B6'],
    ['lot', 'LO'], ['aeromexico', 'AM'], ['6e-17', '6E'], ['U21234', 'U2'], ['FTR102', 'FTR'],
    ['日本航空', 'JL'], ['wizzair', 'W6'], ['sky up', 'PQ'], ['turk hava', 'TK'], ['AN', 'AN']]) {
    assert.equal(find(query)[0]?.code, code, query);
  }
  const stats = 'https://www.flightstats.com/v2/flight-tracker/';
  const lot = find('LO')[0];
  for (const query of ['26', 'lo 0026', 'LOT-26']) {
    assert.equal(airlineLinks(lot, query).tracker, stats + 'LO/26');
  }
  for (const bad of ['', '0', '0000', '12345', '-5', '1.5', 'AA26', 'LO26/1', '26#', 'LO#26']) {
    assert.equal(airlineLinks(lot, bad).tracker, null, bad);
  }
  assert.equal(find('zzzz-no-such-airline').length, 0);
  assert.equal(unlistedFlight('ZZ0007').url, stats + 'ZZ/7');
  for (const bad of ['0001', 'ZZ000', 'ZZ/1', 'ZZ1?x', 'javascript:1']) assert.equal(unlistedFlight(bad), null);
  assert.equal(airlineLinks(find('FTR')[0], '102').tracker, 'https://www.flightradar24.com/data/flights/ftr102');
  assert.equal(airlineLinks(find('AN')[0], '').board.url, 'https://www.flightaware.com/live/fleet/WSN');
  assert.equal(airlineLinks(find('6L')[0], '').board.url, routeSearch);
  assert.equal(sharedCode(find('AA100'), 'AA100'), false);
  assert.equal(sharedCode(find('Q9123'), 'Q9123'), true);
  assert.deepEqual(Array.from(find('Q9123'), a => a.code).sort(), ['GWG', 'LSJ']);
  assert.throws(() => airlineIndex([['AA', 'A/A', 'American', 'United States', '', 'aware']]));
  assert.throws(() => airlineIndex([['AA', 'AAL', 'American', 'United States', '', 'https://other.org']]));

  const official = require('../src/utils/airlineStatus.json');
  const checked = new Set();
  for (const item of index) {
    const { tracker, board, airline } = airlineLinks(item, '123');
    const key = item.iata + '-' + item.icao;
    assert.ok(find(item.code + '123').includes(item), key);
    if (item.shared) {
      assert.equal(tracker, 'https://www.flightaware.com/live/flight/' + item.icao + '123');
      assert.ok(sharedCode(find(item.iata), item.iata));
    } else if (item.iata) assert.equal(tracker, stats + item.iata + '/123');
    else assert.equal(tracker, 'https://www.flightradar24.com/data/flights/' + item.icao.toLowerCase() + '123');
    if (item.board === 'aware') assert.equal(board.url, 'https://www.flightaware.com/live/fleet/' + item.icao);
    else if (item.board) assert.equal(board.url, 'https://www.flightradar24.com/data/airlines/' +
      (item.board === 'radar' ? key : item.icao).toLowerCase());
    else assert.equal(board.url, routeSearch);
    if (airline) {
      assert.equal(airline, official[key]);
      assert.equal(new URL(airline).protocol, 'https:');
      checked.add(key);
    }
  }
  assert.equal(checked.size, Object.keys(official).length);
  assert.ok(checked.size >= 60);
  assert.ok(index.filter(item => item.board).length >= 680);
});

test('the first forecast and map honor guide links, with New York as the fallback', async () => {
  for (const [stop, label, name, lat] of [
    ['big-meadows', 'Shenandoah', 'Big Meadows', '38.5177'],
    ['mount-royal', 'Mount Royal', 'Kondiaronk Lookout', '45.5034'],
    ['unknown', 'New York City', 'New York City', '40.7143'],
  ]) {
    const { dom } = await page('/travel-resources?stop=' + stop);
    const section = dom.window.document.getElementById('global-weather');
    const button = section.querySelector('[aria-label="Quick destinations"] button[aria-pressed="true"]');
    assert.equal(button.textContent, label);
    assert.ok(section.textContent.includes('Loading forecast for ' + name));
    assert.equal(new URL(section.querySelector('iframe').src).searchParams.get('lat'), lat);
    dom.window.close();
  }
});

test('production city lookup distinguishes locations without contacting the forecast service', async () => {
  for (const [name, country, region] of [['Paris, TX', 'US', 'Texas'], ['Paris, France', 'FR'], ['東京', 'JP'], ['Київ', 'UA']]) {
    const response = await fetch(base + '/api/travel-weather?q=' + encodeURIComponent(name));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex');
    const cities = await response.json();
    assert.ok(cities.length > 0 && cities.length <= 8);
    assert.equal(cities[0].code, country);
    if (region) assert.equal(cities[0].region, region);
  }
  const invalid = await fetch(base + '/api/travel-weather?lat=1&lon=2');
  assert.equal(invalid.status, 400);
});

test('retired travel tool URLs redirect permanently to their matching dashboard sections', async () => {
  const dashboard = await page('/travel-resources');
  try {
    for (const [tool, control] of [
      ['live-flights-map', 'iframe'], ['travel-news-trends', '#travel-news-trends-title'],
      ['global-weather', '[role=combobox]'], ['explore-world-map', '[role=combobox]'],
    ]) {
      assert.ok(dashboard.dom.window.document.getElementById(tool)?.querySelector(control));
      for (const query of ['', '?utm_source=legacy']) {
        const response = await fetch(`${base}/travel-resources/${tool}${query}`, { redirect: 'manual' });
        assert.equal(response.status, 308);
        assert.equal(response.headers.get('location'), `https://www.thewandered.com/travel-resources${query}#${tool}`);
      }
    }
  } finally { dashboard.dom.window.close(); }
  const missing = await fetch(base + '/travel-resources/nonexistent-tool', { redirect: 'manual' });
  assert.equal(missing.status, 404, 'Unknown resources still return a real 404');
});

test('misplaced support URL redirects permanently to the actual English Help Center', async () => {
  const response = await fetch(base + '/en/support', { redirect: 'manual' });
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), 'https://www.yourpricebooking.com/en/support');
  const missing = await fetch(base + '/en/nonexistent-page', { redirect: 'manual' });
  assert.equal(missing.status, 404, 'Other English paths are not redirected to another site');
});

test('legacy user terms URL redirects permanently to its matching publisher document', async () => {
  for (const query of ['', '?utm_source=legacy']) {
    const response = await fetch(base + '/terms-conditions-users' + query, { redirect: 'manual' });
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), 'https://www.yourpricebooking.com/en/terms-conditions-users' + query);
  }
  const missing = await fetch(base + '/terms-conditions-users/other', { redirect: 'manual' });
  assert.equal(missing.status, 404, 'No broad terms-prefix redirect');
});

test('listing images prioritize only the first card and keep lower cards lazy', async () => {
  for (const route of ['/', '/ukraine', '/poland', '/usa', '/canada', '/australia', '/singapore', '/uncharted-planet']) {
    const { response, dom } = await page(route); const d = dom.window.document;
    assert.equal(response.status, 200);
    const images = [...d.querySelectorAll('main article a[aria-label] img[data-nimg]')];
    assert.equal(images.length, firstPageCards[route.slice(1)], route);
    if (images.length) assert.notEqual(images[0].getAttribute('loading'), 'lazy');
    for (const image of images.slice(1)) assert.equal(image.getAttribute('loading'), 'lazy');
    images.forEach((image, index) => {
      const featured = index === 0;
      assert.equal(image.getAttribute('sizes'), featured
        ? '(max-width: 640px) calc(100vw - 32px), (max-width: 900px) calc(100vw - 48px), 570px'
        : '(max-width: 640px) calc(100vw - 32px), (max-width: 808px) calc(100vw - 48px), 760px');
    });
    dom.window.close();
  }
});

test('article hero is responsive while related images and promotion remain lazy', async () => {
  const { response, dom } = await page('/usa/fixture-known'); const d = dom.window.document;
  assert.equal(response.status, 200);
  const hero = d.querySelector('main > article figure img[data-nimg]'); assert.ok(hero);
  assert.notEqual(hero.getAttribute('loading'), 'lazy');
  assert.ok(hero.getAttribute('sizes').includes('1040px'));
  const deferred = [...d.querySelectorAll('main > aside img[data-nimg]')];
  assert.equal(deferred.length, 5);
  for (const image of deferred) assert.equal(image.getAttribute('loading'), 'lazy');
  const banner = deferred.find(image => image.alt === 'Banner image Your Price Booking');
  assert.ok(banner.getAttribute('sizes').includes('510px'));
  dom.window.close();
});

test('non-article routes omit editor CSS and load compressed fonts; articles retain editor formatting', async () => {
  for (const [route, editor] of [['/', false], ['/travel-resources', false], ['/usa/fixture-known', true]]) {
    const { response, dom } = await page(route); assert.equal(response.status, 200);
    const sheets = [...new Set([...dom.window.document.querySelectorAll('link[rel="stylesheet"]')].map(sheet => sheet.getAttribute('href')))];
    let css = '';
    for (const sheet of sheets) {
      const asset = await fetch(new URL(sheet, base)); assert.equal(asset.status, 200);
      css += await asset.text();
    }
    assert.equal(css.includes('.ql-editor'), editor, route);
    assert.ok(css.includes('.woff2')); assert.equal(css.includes('.ttf'), false);
    if (!editor) assert.ok(Buffer.byteLength(css) < 75_000, `Non-article initial CSS budget: ${route}, ${Buffer.byteLength(css)} bytes from ${JSON.stringify(sheets)}`);
    for (const name of new Set([...css.matchAll(/url\([^)]*?([^/()'"\s]+\.woff2)['"]?\)/g)].map(match => match[1]))) {
      const font = await fetch(base + '/_next/static/media/' + name); assert.equal(font.status, 200);
      const bytes = Buffer.from(await font.arrayBuffer());
      assert.equal(bytes.subarray(0, 4).toString(), 'wOF2');
    }
    dom.window.close();
  }
});

test('bare production host redirects permanently to HTTPS www while preserving path and query', async () => {
  // Node fetch strips the forbidden Host header; use HTTP transport to exercise vhost routing.
  const hostRequest = (path, host) => new Promise((resolve, reject) => {
    require('node:http').get(base + path, { headers: { host } }, response => {
      response.on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode, location: response.headers.location }));
      response.resume();
    }).on('error', reject);
  });
  for (const path of ['/', '/ukraine/authors?source=test', '/usa/nature-%26-%D0%BF%D0%BE%D0%B4%D0%BE%D1%80%D0%BE%D0%B6?x=1&x=2', '/robots.txt', '/favicon.ico']) {
    const response = await hostRequest(path, 'thewandered.com');
    assert.equal(response.status, 308, path);
    const actual = new URL(response.location);
    const expected = new URL('https://www.thewandered.com' + path);
    assert.equal(actual.origin, expected.origin);
    assert.equal(decodeURIComponent(actual.pathname), decodeURIComponent(expected.pathname));
    assert.deepEqual([...actual.searchParams], [...expected.searchParams]);
  }
  const canonicalHost = await hostRequest('/', 'www.thewandered.com');
  assert.equal(canonicalHost.status, 200, 'No canonical-host redirect loop');
  for (const host of ['thewandered.com', 'www.thewandered.com']) {
    const tool = await hostRequest('/travel-resources/live-flights-map?utm_source=legacy', host);
    assert.equal(tool.status, 308);
    assert.equal(tool.location, 'https://www.thewandered.com/travel-resources?utm_source=legacy#live-flights-map', 'Legacy redirects avoid an extra host-normalization hop');
    const support = await hostRequest('/en/support', host);
    assert.equal(support.status, 308);
    assert.equal(support.location, 'https://www.yourpricebooking.com/en/support');
    const terms = await hostRequest('/terms-conditions-users', host);
    assert.equal(terms.status, 308);
    assert.equal(terms.location, 'https://www.yourpricebooking.com/en/terms-conditions-users');
  }
});


test('the lead counts toward the first 27 stories and later archive pages start with an ordinary card', async () => {
  for (const [url, featured, first, count] of [
    ['/', 1, 1, 27], ['/?page=2', 0, 28, 27], ['/?page=3', 0, 55, 5],
    ['/ukraine', 1, 1, 27], ['/ukraine?page=2', 0, 28, 15],
    ['/poland', 1, 1, 27], ['/poland?page=2', 0, 28, 1],
    ['/uncharted-planet?page=2', 0, 28, 27],
  ]) {
    const { response, dom } = await page(url);
    const d = dom.window.document;
    assert.equal(response.status, 200);
    const cards = [...d.querySelectorAll('main article')];
    assert.equal(cards.length, count);
    assert.equal(cards.filter((card) => card.className.includes('featured')).length, featured);
    if (url.includes('?page=')) {
      assert.equal(d.getElementById('section-highlights'), null, url);
      assert.equal(d.getElementById('highlight-resources'), null, url);
    }
    const urls = cards.map((card) => card.querySelector('h2 a').href);
    assert.equal(new Set(urls).size, count);
    assert.ok(urls[0].endsWith(`fixture-archive-${first}`));
    assert.equal(d.querySelector('link[rel="canonical"]').href, 'https://www.thewandered.com' + url);
    assert.equal(d.querySelectorAll('main h1').length, 1);
    for (const card of cards) {
      assert.ok(card.querySelector('p[class*="description"]').textContent);
      assert.equal(card.querySelectorAll('a[aria-label]').length, 2);
    }
    dom.window.close();
  }
});


for (const section of ['', 'ukraine', 'poland', 'usa', 'canada', 'australia', 'singapore', 'uncharted-planet']) {
  test(`editorial landing keeps one title, destinations, paired highlights and illustrated resource links: ${section || 'home'}`, async () => {
    const { response, dom } = await page('/' + section);
    const d = dom.window.document;
    assert.equal(response.status, 200);
    assert.equal(d.querySelectorAll('main h1').length, 1);
    assert.equal(d.querySelectorAll('hotfx-shy-header').length, 1);
    const highlights = d.querySelector('main aside section[aria-labelledby="section-highlights"]');
    assert.ok(highlights.previousElementSibling.querySelector('a[href="/travel-resources"]'));
    assert.equal(highlights.querySelector('h2').textContent, section === 'ukraine' ? 'Головне з розділів' : section === 'poland' ? 'Z innych działów' : 'Section highlights');
    const others = Object.keys(firstPageCards).filter(other => other !== section && firstPageCards[other] > 0);
    const groups = [...highlights.querySelectorAll('li')];
    assert.equal(groups.length, others.length);
    groups.forEach((group, i) => {
      const other = others[i];
      const label = other ? d.querySelector(`main aside nav a[href="/${other}"]`).textContent
        : section === 'poland' ? 'Historie z podróży' : section === 'ukraine' ? 'Історії подорожей' : 'Travel stories';
      assert.equal(group.querySelector('h3').textContent, label);
      const rows = [...group.querySelectorAll('a')];
      assert.equal(rows.length, Math.min(2, firstPageCards[other]));
      rows.forEach((row, j) => {
        assert.equal(row.href, `https://www.thewandered.com/${other ? other + '/' : ''}fixture-archive-${j + 1}`);
        assert.equal(row.querySelector('span').textContent, `Archive ${other || 'home'} record ${j + 1}`);
        assert.equal(row.lang, other === 'ukraine' ? 'uk' : other === 'poland' ? 'pl' : 'en');
        assert.equal(row.hreflang, row.lang);
        assert.equal(row.querySelector('img').getAttribute('loading'), 'lazy');
      });
    });
    const resources = highlights.nextElementSibling;
    assert.equal(resources.getAttribute('aria-labelledby'), 'highlight-resources');
    assert.equal(resources.querySelector('h2').textContent, section === 'ukraine' ? 'Сервіси для подорожей' : section === 'poland' ? 'Narzędzia podróżne' : 'Travel resources');
    assert.equal(resources.querySelector('h2 a').getAttribute('href'), '/travel-resources');
    const shortcuts = [...resources.querySelectorAll(':scope > div > a')];
    assert.equal(shortcuts.length, 5);
    const game = shortcuts.at(-1);
    assert.equal(game.getAttribute('href'), '/daily-journal-of-your-price-booking-service-history#game-zone');
    assert.ok(game.textContent.includes('Game Zone'));
    assert.ok(game.textContent.includes(section === 'ukraine' ? 'Ігри онлайн без завантаження' : section === 'poland' ? 'Gry online bez pobierania' : 'Online games, no download required'));
    for (const link of shortcuts) {
      const scene = ['live-flights-map', 'global-weather', 'travel-news-trends', 'explore-world-map', 'game-zone'][shortcuts.indexOf(link)];
      assert.equal(link.querySelector('picture').dataset.scene, scene);
      assert.equal(link.querySelector('source').media, '(max-width: 900px)');
      const image = link.querySelector('img');
      assert.equal(image.getAttribute('loading'), 'lazy');
      assert.equal(image.alt, '');
      assert.match(image.src, /travel-cards\..+\.webp$/);
    }
    const cards = [...d.querySelectorAll('main article')];
    assert.equal(cards.length, firstPageCards[section]);
    assert.equal(cards.filter(card => card.className.includes('featured')).length, cards.length ? 1 : 0);
    if (cards.length) {
      assert.ok(cards[0].className.includes('featured'));
      assert.equal(cards[0].querySelector('h2 a').getAttribute('href'), `https://www.thewandered.com/${section ? section + '/' : ''}fixture-archive-1`);
      assert.equal(new Set(cards.map(card => card.querySelector('h2 a').href)).size, cards.length);
    } else {
      assert.equal(d.querySelector('#latest-stories'), null);
      assert.ok(d.querySelector('main').textContent.includes('There are no stories in this section yet.'));
    }
    const pinned = d.querySelector('hotfx-shy-header');
    assert.equal(pinned.dataset.pinned, 'true');
    assert.equal(pinned.querySelector('[class*="toolLinks"]'), null, 'The desktop resource strip remains in document flow');
    assert.equal(pinned.querySelector('[class*="desktopNav"]'), null, 'Desktop navigation remains in document flow');
    assert.equal(d.querySelectorAll('[class*="countryPanel"] a').length, 6);
    const tools = [...d.querySelectorAll('[class*="toolLinks"] a')];
    assert.deepEqual(tools.map(a => a.getAttribute('href')), resourcePages);
    assert.equal(tools.at(-1).querySelector('span').textContent,
      section === 'ukraine' ? 'Путівники' : section === 'poland' ? 'Przewodniki' : 'Travel Guides');
    // The illustrated sidebar has four travel scenes and one Game Zone card.
    tools.slice(0, 4).forEach((tool, i) => {
      assert.equal(shortcuts[i].getAttribute('href'), tool.getAttribute('href'));
      assert.equal(shortcuts[i].querySelector('span > span').textContent, tool.querySelector('span').textContent);
    });
    const mobile = pinned.querySelector('#mobile-navigation');
    assert.equal(mobile.querySelector('a').href, 'https://www.yourpricebooking.com/');
    assert.deepEqual([...mobile.querySelectorAll('[class*="mobileToolGrid"] a')].map(a => a.getAttribute('href')), tools.map(a => a.getAttribute('href')));
    const forms = [...d.querySelectorAll('form[role="search"]')];
    assert.ok(forms.length);
    forms.forEach(form => { assert.equal(form.getAttribute('action'), '/wandered-posts'); assert.equal(form.method, 'get'); });
    assert.equal(d.querySelector('[class*="headerShell"]').lang, section === 'ukraine' ? 'uk' : section === 'poland' ? 'pl' : 'en');
    dom.window.close();
  });
}

test('verified historical edits and explicit same-day edits show an update without overwriting publication date', async () => {
  const cases = [
    ['/ukraine/etias-oboviazkovyi-dlia-hromadian-yaki-khochut-vidvidaty-krainy-yes-bez-vizy', 'Оновлено', '2024-10-18T21:22:24.319Z', '2026-11-21T12:36:47.996Z'],
    ['/poland/jak-wystawi%C4%87-wiz%C4%99-do-wietnamu-dla-obywateli-rp', 'Zaktualizowano', '2024-12-15T19:58:33.598Z', '2026-11-21T12:39:02.206Z'],
    ['/usa/fixture-same-day', 'Updated', '2026-10-17T07:00:00.000Z', '2026-10-17T08:00:00.000Z'],
  ];
  for (const [url, label, published, modified] of cases) {
    const { response, dom } = await page(url);
    const d = dom.window.document;
    assert.equal(response.status, 200);
    const times = [...d.querySelector('main h1').closest('header').querySelectorAll('time')];
    assert.ok(times.some(time => time.dateTime === published));
    assert.ok(times.some(time => time.dateTime === modified && time.parentElement.textContent.includes(label)));
    assert.equal(d.querySelector('meta[property="article:modified_time"]').content, modified);
    const article = [...d.querySelectorAll('script[type="application/ld+json"]')].map(el => JSON.parse(el.textContent)).find(value => value['@type'] === 'BlogPosting');
    assert.equal(article.datePublished, published);
    assert.equal(article.dateModified, modified);
    dom.window.close();
  }
});

test('a generic database update is not presented as an editorial update', async () => {
  const { response, dom } = await page('/usa/fixture-db-touch');
  assert.equal(response.status, 200);
  const times = [...dom.window.document.querySelector('main h1').closest('header').querySelectorAll('time')];
  assert.ok(times.some(time => time.dateTime === '2024-10-18T21:22:24.319Z'));
  assert.ok(!times.some(time => time.parentElement.textContent.includes('Updated')));
  assert.ok(!times.some(time => time.dateTime === '2025-11-28T08:49:43.644Z'));
  dom.window.close();
});

test('NYC guide has only the 2027 public address with one unchanged backend record', async () => {
  const oldPath = '/usa/public-transport-in-new-york-city-a-2023-travelq-guide';
  const newPath = '/usa/public-transport-in-new-york-city-2027';
  const newUrl = 'https://www.thewandered.com' + newPath;
  const lookups = () => fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').split('\n').filter((line) => line.endsWith(oldPath)).length : 0;
  const previous = lookups();
  for (const path of [oldPath, oldPath + '?utm_source=test', oldPath.replace('public-', '%70ublic-')]) {
    const retired = await fetch(base + path, { redirect: 'manual' });
    assert.equal(retired.status, 410);
    assert.equal(retired.headers.get('location'), null);
    assert.equal(retired.headers.get('x-robots-tag'), 'noindex');
  }
  assert.equal(lookups(), previous);
  const { response, dom } = await page(newPath);
  assert.equal(response.status, 200);
  const d = dom.window.document;
  assert.equal(d.querySelector('h1').textContent, 'Public Transport in New York City: 2027 Guide');
  assert.equal(d.querySelector('link[rel="canonical"]').href, newUrl);
  assert.equal(d.querySelector('meta[property="og:url"]').content, newUrl);
  const schema = [...d.querySelectorAll('script[type="application/ld+json"]')]
    .map((node) => JSON.parse(node.textContent)).find((value) => value['@type'] === 'BlogPosting');
  assert.equal(schema.url, newUrl);
  assert.equal(schema.headline, d.querySelector('h1').textContent);
  assert.equal(d.querySelector('.ql-editor p').textContent, 'Archive body');
  assert.equal(d.querySelectorAll('.ql-editor a[href="/travel-resources?airport=JFK#live-flights-map"]').length, 1);
  assert.equal(d.querySelectorAll('.ql-editor a[href="/travel-resources?map=new-york#explore-world-map"]').length, 1);
  assert.equal(lookups(), previous + 1);
  dom.window.close();
  for (const path of ['/usa', '/wandered-posts?search=nyc-transport-fixture', '/usa/fixture-archive-6']) {
    const { dom: listing } = await page(path);
    const links = [...listing.window.document.querySelectorAll('main a')].map((node) => node.href);
    assert.ok(links.includes(newUrl), path);
    assert.ok(!links.some((href) => href.endsWith(oldPath)), path);
    listing.window.close();
  }
  const sitemap = await fetch(base + '/sitemap.xml');
  const xml = await sitemap.text();
  assert.ok(xml.includes('<loc>' + newUrl + '</loc>'));
  assert.ok(!xml.includes(oldPath));
});

test('USA archive cards show a real update separately, and hide missing or earlier dates', async () => {
  const { response, dom } = await page('/usa');
  assert.equal(response.status, 200);
  const cards = [...dom.window.document.querySelectorAll('main article')];
  const findCard = (index) => cards.find(card => card.querySelector('h2')?.textContent === 'Archive usa record ' + index);
  const edited = findCard(1);
  assert.ok(edited);
  assert.deepEqual([...edited.querySelectorAll('time')].map(time => time.getAttribute('datetime')), [
    '2026-10-17T07:00:00.000Z', '2026-11-30T09:00:00.000Z',
  ]);
  assert.match(edited.textContent, /Updated:/);
  for (const index of [2, 3]) {
    const unedited = findCard(index);
    assert.ok(unedited);
    assert.equal(unedited.querySelectorAll('time').length, 1);
    assert.doesNotMatch(unedited.textContent, /Updated:/);
  }
  dom.window.close();
});

test('Montréal retains separate arrival, map and forecast links in the article body', async () => {
  const { dom } = await page('/canada/48-hours-in-montreal-without-a-car');
  try {
    const d = dom.window.document;
    assert.equal(d.querySelectorAll('.ql-editor a[href="/travel-resources?airport=YUL#live-flights-map"]').length, 1);
    assert.equal(d.querySelectorAll('.ql-editor a[href="/travel-resources?map=montreal#explore-world-map"]').length, 1);
    assert.equal(d.querySelectorAll('.ql-editor a[href="/travel-resources?stop=mount-royal#global-weather"]').length, 1);
  } finally { dom.window.close(); }
});

test('Blog API publication and withdrawal update article, feed, archive and sitemap together', async () => {
  const now = new Date();
  const { title, country, summary, description, sections } = require('./fixtures/news-copy.cjs');
  const notice = {
    publisher: 'pit', category: 'Flights', title: 'New nonstop service to Sample Bay starts in May',
    url: 'https://blueskypit.com/fixture-season/', checkedAt: now.toISOString(),
    date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(now),
  };
  publicEdition.snapshot = {
    version: 1, generatedAt: notice.checkedAt, sources: [{ id: 'pit' }], items: [notice],
  };
  const id = 'new-nonstop-service-' + require('node:crypto').createHash('sha256').update(notice.url).digest('hex').slice(0, 10);
  const oldPath = '/travel-news/' + id;
  const slug = '/travel-news/pittsburgh-travelers-get-a-weekend-flight-to-sample-bay';
  const cleanUrl = new URL(slug, newsHome).href;
  const publication = {
    story: {
      title, summary, country, id, category: notice.category, published: notice.date, through: notice.date,
      format: 'news', aiDrafted: true, autoPublished: true,
      source: { name: 'Pittsburgh International Airport', href: notice.url, date: notice.date },
    },
    details: { description, sections },
  };
  const checkVisibility = async visible => {
    const beforeArticle = newsRequests;
    const article = await fetch(base + slug);
    assert.equal(article.status, visible ? 200 : 404);
    const html = await article.text();
    assert.equal(newsRequests, beforeArticle + 1, 'metadata and page share one fetch');
    assert.equal(html.includes(title), visible);
    assert.equal(html.includes(description), visible);
    assert.equal(html.includes(sections[1].paragraphs[0]), visible);
    if (visible) {
      assert.ok(html.includes('"@type":"NewsArticle"'));
      assert.ok(html.includes('rel="canonical" href="' + cleanUrl + '"'));
      assert.ok(html.includes(notice.url));
      assert.ok(html.includes('Drafted with AI · Published automatically'));
      // A missing cover stays text-only. A later verified photo or
      // individual illustration must reach all server-rendered surfaces.
      const cover = new JSDOM(html);
      try {
        const d = cover.window.document;
        const schema = [...d.querySelectorAll('script[type="application/ld+json"]')]
          .map(node => JSON.parse(node.textContent)).find(node => node['@type'] === 'NewsArticle');
        assert.equal(schema.url, cleanUrl);
        assert.equal(schema['@id'], cleanUrl + '#article');
        assert.equal(schema.mainEntityOfPage['@id'], cleanUrl);
        assert.equal(d.querySelector('meta[property="og:url"]').content, cleanUrl);
        const trail = [...d.querySelectorAll('script[type="application/ld+json"]')]
          .map(node => JSON.parse(node.textContent)).find(node => node['@type'] === 'BreadcrumbList');
        assert.equal(trail.itemListElement.at(-1).item, cleanUrl);
        assert.equal(d.querySelector('a[href="' + slug + '"]'), null, 'related stories exclude this report');
        const photo = publication.story.photo;
        if (!photo) {
          assert.equal(d.querySelector('article figure, article figcaption'), null);
          assert.equal(d.querySelector('meta[property="og:image"], meta[name="twitter:image"]'), null);
          assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary');
          assert.equal(Object.hasOwn(schema, 'image'), false);
        } else {
          const image = d.querySelector('article figure img');
          const caption = d.querySelector('article figcaption');
          const url = new URL(photo.src, newsHome).href;
          assert.equal(image.getAttribute('src'), photo.src);
          assert.equal(image.alt, photo.alt);
          assert.ok(caption.textContent.includes(photo.caption));
          assert.equal(d.querySelector('meta[property="og:image"]').content, url);
          assert.equal(d.querySelector('meta[name="twitter:image"]').content, url);
          assert.equal(d.querySelector('meta[name="twitter:card"]').content, 'summary_large_image');
          assert.equal(schema.image[0].contentUrl, url);
          if (photo.provider === 'illustration') {
            assert.match(caption.textContent, /AI illustration · The Wandered/);
            assert.equal(caption.querySelector('a[rel~="license"]'), null);
            assert.equal(Object.hasOwn(schema.image[0], 'license'), false);
          } else {
            assert.ok(caption.textContent.includes(photo.credit));
            assert.equal(caption.querySelector('a[rel~="license"]').href, photo.licenseUrl);
            assert.equal(schema.image[0].license, photo.licenseUrl);
          }
        }
        // A known airport now takes the reader directly to that airport.
        const target = 'a[href="/live-flights-map?airport=PIT"]';
        const inline = d.querySelector('article section p ' + target);
        assert.match(inline.textContent, /^PIT flight status/);
        assert.equal(d.querySelectorAll('article ' + target).length, 1);
        assert.ok(d.querySelector('article aside a[href="/global-weather?stop=5206379"]'));
        assert.ok(d.querySelector('article aside a[href="/explore-world-map?stop=5206379"]'));
        assert.equal(d.querySelector('article #sources a').href, notice.url);
      } finally { cover.window.close(); }
    }
    for (const route of ['/travel-news', '/travel-news?category=flights', '/travel-resources', '/sitemap.xml']) {
      const count = newsRequests;
      const body = await (await fetch(base + route)).text();
      assert.equal(newsRequests, count + 1, route);
      assert.equal(body.includes(slug), visible, route);
      assert.equal(body.includes(oldPath), false, 'old path emitted on ' + route);
      if (route !== '/sitemap.xml') assert.equal(body.includes(title), visible, route);
      if (route === '/travel-resources') assert.equal(body.includes(notice.title), !visible);
    }
  };
  try {
    await checkVisibility(false);
    const [existing] = structuredClone(require('./fixtures/desk-covered.json'));
    existing.story.source.date = existing.story.published = existing.story.through = notice.date;
    const original = '/travel-news/' + existing.story.id;
    publicEdition.published = [existing, publication];
    const current = await fetch(base + original, { redirect: 'manual' });
    assert.equal(current.status, 200);
    assert.equal(current.headers.get('location'), null);
    const originalUrl = new URL(original, newsHome).href;
    const existingPage = new JSDOM(await current.text());
    try {
      const d = existingPage.window.document;
      assert.equal(d.querySelector('link[rel="canonical"]').href, originalUrl);
      assert.equal(d.querySelector('meta[property="og:url"]').content, originalUrl);
    } finally { existingPage.window.close(); }
    const tagged = await fetch(base + original + '?utm_source=chatgpt.com', { redirect: 'manual' });
    assert.equal(tagged.status, 308);
    assert.equal(tagged.headers.get('location'), original);
    const xml = await (await fetch(base + '/sitemap.xml')).text();
    assert.ok(xml.includes(originalUrl) && xml.includes(cleanUrl));
    publicEdition.published = [publication];
    for (const from of [oldPath, oldPath + '?utm_source=chatgpt.com', slug + '?utm_source=chatgpt.com&ref=chat_gpt',
      slug + '-chat_gpt', oldPath + '_ChatGPT', slug + '-via-chat-gpt.com', slug + '?next=https://example.org']) {
      const response = await fetch(base + from, { redirect: 'manual' });
      assert.equal(response.status, 308, from);
      assert.equal(response.headers.get('location'), slug, from);
    }
    const unicodeTitle = 'Pittsburgh adds a weekend flight to 東京';
    const unicodePath = '/travel-news/pittsburgh-adds-a-weekend-flight-to-' + encodeURIComponent('東京');
    publication.story.title = unicodeTitle;
    const moved = await fetch(base + oldPath, { redirect: 'manual' });
    assert.equal(moved.status, 308);
    assert.equal(moved.headers.get('location'), unicodePath);
    const unicode = await page(unicodePath);
    try {
      assert.equal(unicode.response.status, 200);
      assert.equal(unicode.response.redirected, false);
      const d = unicode.dom.window.document;
      assert.equal(d.querySelector('h1').textContent, unicodeTitle);
      assert.equal(d.querySelector('link[rel="canonical"]').href, new URL(unicodePath, newsHome).href);
    } finally { unicode.dom.window.close(); }
    publication.story.title = title;
    await checkVisibility(true);
    publication.story.photo = {
      provider: 'illustration', src: '/travel-news/photos/' + 'ac'.repeat(32) + '.webp',
      width: 1200, height: 675, alt: 'AI illustration of a jet on the Sample Bay route.',
      credit: 'The Wandered', href: '/authors#travel-news-policy', caption: 'Illustrated route to Sample Bay.',
    };
    await checkVisibility(true);
    publication.story.photo = {
      provider: 'publisher', src: '/travel-news/photos/' + 'ab'.repeat(32) + '.webp',
      width: 1200, height: 675, alt: 'Pittsburgh airport terminal viewed from above.',
      credit: 'Example photographer', title: 'Pittsburgh terminal', caption: 'An earlier view of the terminal.',
      href: notice.url, license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    };
    await checkVisibility(true);
    delete publication.story.photo;
    // The existing words become a link only while the public CMS record still matches.
    const paragraph = 'For views of the Statue of Liberty, take the Staten Island Ferry in New York City.';
    const reading = { postId: '6b01b410e75e067d2857903f', path: '/usa/new-york-city-in-a-day-a-free-statue-of-liberty-view',
      anchor: 'Statue of Liberty', section: 0, paragraph: 1 };
    const body = structuredClone(sections);
    body[0].paragraphs.push(paragraph);
    for (const matches of [true, false]) {
      publication.details = { description, sections: body, reading: { ...reading, postId: matches ? reading.postId : 'a'.repeat(24) } };
      const { response, dom } = await page(slug);
      try {
        assert.equal(response.status, 200);
        const d = dom.window.document;
        const paragraphs = [...d.querySelectorAll('article section p')].filter(p => p.textContent === paragraph);
        assert.equal(paragraphs.length, 1);
        const target = 'a[href="' + reading.path + '"]';
        assert.equal(d.querySelectorAll('article ' + target).length, matches ? 1 : 0);
        if (matches) {
          const link = paragraphs[0].querySelector(target);
          assert.equal(link.textContent, reading.anchor);
          assert.equal(link.hasAttribute('target'), false);
        } else assert.equal(paragraphs[0].querySelector('a'), null);
        assert.deepEqual([...d.querySelectorAll('article #sources a')].map(a => a.href), [notice.url]);
        for (const node of d.querySelectorAll('script[type="application/ld+json"]')) {
          assert.equal(node.textContent.includes(reading.path), false);
        }
      } finally { dom.window.close(); }
    }
    publication.details = { description, sections };
    newsStatus = 503;
    // A temporary API failure is not evidence that an article was withdrawn.
    assert.ok((await fetch(base + slug)).status >= 500);
    assert.ok((await fetch(base + oldPath, { redirect: 'manual' })).status >= 500);
    assert.equal((await fetch(base + '/travel-news')).status, 200);
    assert.equal((await fetch(base + '/travel-news/' + publishedNews[0].id)).status, 200);
    newsStatus = 200;
    publicEdition.published = [];
    assert.equal((await fetch(base + oldPath, { redirect: 'manual' })).status, 404);
    await checkVisibility(false);
  } finally {
    publicEdition.published = [];
    publicEdition.snapshot = null;
    newsStatus = 200;
  }
});
