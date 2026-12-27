const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { gzipSync, gunzipSync } = require('node:zlib');
const load = require('./helpers/load-ts.cjs');

const origin = 'https://www.thewandered.com';
const countries = ['home', 'ukraine', 'poland', 'usa', 'canada', 'australia', 'singapore', 'uncharted-planet'];
function card(country, id, overrides = {}) {
  return {
    country, _id: country + id, heading: 'Guide ' + id, publicationDate: '2026-01-01',
    articleUrl: origin + '/' + (country === 'home' ? '' : country + '/') + id,
    markup: 'Private body must never be cached', ...overrides,
  };
}

async function fixture(t, archives) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wandered-guides-'));
  t.after(() => fs.rm(dir, { force: true, recursive: true }));
  const file = path.join(dir, 'guide-inventory.json.gz');
  const requests = [];
  let now = Date.parse('2026-02-01T08:00:00Z');
  let active = 0, peak = 0;
  const restart = () => load('src/services/guideInventory.ts', {
    Date: class extends Date { static now() { return now; } },
    process: { env: { SEO_CACHE_DIRECTORY: dir } }, console: { warn() {} },
    fetch: async (url, options) => {
      const section = url.searchParams.get('typeOfPage');
      const page = Number(url.searchParams.get('page'));
      requests.push([section, page]);
      assert.equal(url.origin + url.pathname, origin + '/blog/api/post/get-all');
      assert.equal(url.searchParams.get('limit'), '27');
      assert.equal(options.cache, 'no-store');
      assert.ok(options.signal instanceof AbortSignal);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      const rows = archives[section] ?? [];
      if (typeof rows === 'function') return rows(page);
      return Response.json({ total: rows.length, result: rows.slice((page - 1) * 27, page * 27) });
    },
  }).guideInventory;
  return { read: restart(), restart, file, requests, peak: () => peak, advance(ms) { now += ms; } };
}

test('guide inventory walks all public pages once, limits concurrency, and survives process restart', async t => {
  const data = Object.fromEntries(countries.map(c => [c, [card(c, 'guide')]]));
  data.home = Array.from({ length: 55 }, (_, i) => card('home', String(i)));
  const f = await fixture(t, data);
  const [a, b] = await Promise.all([f.read(), f.read()]);
  assert.equal(a, b);
  assert.equal(a.length, 62);
  assert.ok(a.some(article => article.articleUrl === origin + '/54'));
  assert.equal(f.peak(), 3);
  assert.equal(f.requests.length, 10);
  assert.deepEqual(new Set(f.requests.map(([key]) => key)), new Set(countries));
  const disk = gunzipSync(await fs.readFile(f.file)).toString();
  assert.ok(!disk.includes('Private body'));
  f.advance(15 * 60_000 - 1);
  assert.equal(await f.read(), a);
  assert.equal((await f.restart()()).length, 62);
  assert.equal(f.requests.length, 10);
  data.canada.push(card('canada', 'new'));
  f.advance(1);
  const fresh = await f.read();
  assert.ok(fresh.some(article => article.articleUrl === origin + '/canada/new'));
  assert.equal(f.requests.length, 20);
});

test('only canonical, published cards survive deduplication, preserving compact image credits', async t => {
  const url = 'https://res.cloudinary.com/your-price-booking/image/upload/hero.jpg';
  const f = await fixture(t, {
    home: [card('home', 'travel-guides'), card('home', 'id-reused')],
    usa: [
      card('usa', 'nyc', { articleUrl: 'http://thewandered.com/usa/nyc?ad=123#top',
        imageUrl: [{ url, context: { alt: 'A train', caption: 'Photo by John', other: 'unneeded' } }, '/second.jpg'] }),
      card('usa', 'also-nyc', { articleUrl: origin + '/usa/nyc' }),
      card('usa', 'same-id', { _id: 'homeid-reused' }),
      card('usa', 'unpublished', { publicationDate: '' }), card('usa', 'future', { publicationDate: '2026-02-01T08:00:01Z' }),
      card('usa', 'malformed', { publicationDate: '2025-02-29' }), card('usa', 'empty-heading', { heading: ' ' }),
      card('usa', 'mismatch', { country: 'canada' }), card('usa', 'external', { articleUrl: 'https://example.org/usa/external' }),
      card('usa', 'wrong-path', { articleUrl: origin + '/canada/wrong-path' }), card('usa', 'bad-id', { _id: '   ' }), null,
    ],
  });
  const result = await f.read();
  assert.deepEqual(Array.from(result, post => post.articleUrl), [origin + '/id-reused', origin + '/usa/nyc']);
  assert.equal(result[1].markup, '');
  assert.deepEqual(JSON.parse(JSON.stringify(result[1].imageUrl)), [{ url, id: null, context: { alt: 'A train', caption: 'Photo by John' } }]);
});

test('a changed or incomplete page retains the previous complete inventory with backoff and recovery', async t => {
  const data = { usa: [card('usa', 'one')] };
  const f = await fixture(t, data);
  const first = await f.read();
  const disk = await fs.readFile(f.file);
  data.usa.push(card('usa', 'two'));
  data.poland = page => Response.json({ total: page === 1 ? 28 : 29,
    result: Array.from({ length: page === 1 ? 27 : 2 }, (_, i) => card('poland', page + '-' + i)) });
  f.advance(15 * 60_000);
  assert.equal(await f.read(), first);
  const calls = f.requests.length;
  assert.equal(await f.read(), first);
  assert.equal(f.requests.length, calls);
  data.poland = () => Response.json({ total: 27, result: [] });
  const restarted = f.restart();
  assert.equal((await restarted()).length, 1);
  assert.deepEqual(await fs.readFile(f.file), disk);
  data.poland = [];
  f.advance(60_000);
  assert.equal((await restarted()).length, 2);
});

test('cold failure and invalid disk data reject without overwriting the cache or retrying on every request', async t => {
  const data = { home: () => new Response(null, { status: 503 }) };
  const f = await fixture(t, data);
  const invalid = gzipSync(JSON.stringify({ version: 1, generatedAt: '2026-02-01T07:59:59Z',
    data: { cards: [card('home', 'wrong')], totals: { home: 1 }, excluded: 0 } }));
  await fs.writeFile(f.file, invalid);
  await assert.rejects(f.read());
  const calls = f.requests.length;
  await assert.rejects(f.read());
  assert.equal(f.requests.length, calls);
  assert.deepEqual(await fs.readFile(f.file), invalid);
  data.home = [card('home', 'back')];
  f.advance(60_000);
  assert.equal((await f.read())[0].articleUrl, origin + '/back');
});
