const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { collect, request } = require('../scripts/lib/collect-travel-news.cjs');
const { sources } = require('../scripts/lib/travel-news-sources.cjs');
const { refresh } = require('../scripts/refresh-travel-news.cjs');
const { timely } = require('../src/utils/newsRules.js');
const load = require('./helpers/load-ts.cjs');
const { selectNotices } = load('src/services/officialNews.ts', {
  require(id) {
    if (id === '@/utils/travelNews') return load('src/utils/travelNews.ts');
    if (id.startsWith('@/')) return require('../src/' + id.slice(2));
    return require(id);
  },
});
const { travelNews } = load('src/defaultData/travelNews.ts');
const now = new Date('2026-12-26T16:00:00Z');
const pit = sources.find(item => item.id === 'pit');
const mia = sources.find(item => item.id === 'mia');
const current = {
  title: 'New flights for winter', checkedAt: now.toISOString(), date: '2026-12-24',
  category: 'Flights', url: 'https://blueskypit.com/winter/', publisher: 'pit',
};
const feed = rows => '<rss><channel>' + rows.map(([title, date, target]) =>
  '<item><title>' + title + '</title><link>' + target + '</link><pubDate>' + date + '</pubDate></item>'
).join('') + '</channel></rss>';
function page(item) {
  return '<h1>' + item.title + '</h1><meta property="article:published_time" content="' + item.date + '">';
}

test('only recent, relevant, verified stories survive, including across syndication and tracking URLs', async () => {
  const seen = [];
  const result = await collect({ now, feeds: [pit, mia], makeReader: source => async url => {
    if (url === source.url) return { body: feed([
      [current.title, current.date, '/winter/?utm_source=test'],
      [current.title, current.date, '/winter/#story'],
      ['New flights in future', '2026-12-27', '/future/'],
      ['New flights too old', '2026-12-05', '/old/'],
      ['New flights to Boston', current.date, '/mismatch/'],
      ['Employee of the year', current.date, '/award/'],
    ]) };
    seen.push(url);
    return { url, body: page(current) };
  } });
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.items[0], current);
  assert.equal(seen.length, 4);
  assert.equal(result.sources.reduce((sum, stats) => sum + stats.duplicates, 0), 3);
  assert.ok(result.sources.every(stats => stats.failures === 1));
});

test('a failed feed can reuse its own last check, a withdrawn or unconfirmed page cannot', async () => {
  const other = { ...current, title: 'Flights at MIA', publisher: 'mia', url: 'https://news.miami-airport.com/test/' };
  const options = {
    previous: [current, other], feeds: [pit, mia],
    makeReader: source => async url => {
      if (source === pit) throw new Error('timeout');
      if (url === source.url) return { body: feed([[other.title, other.date, other.url]]) };
      return { url, body: '<h1>Notice withdrawn</h1>' };
    },
  };
  assert.deepEqual((await collect({ ...options, now })).items, [current]);
  assert.deepEqual((await collect({ ...options, now: new Date('2026-12-27T16:00:00Z') })).items, []);
});

test('the shared snapshot is unchanged on total failure and a valid empty edition clears it', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'travel-news-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'verified.json');
  const good = { version: 1, sources: [{ id: 'pit' }], items: [current] };
  await refresh(dir, async () => good);
  await assert.rejects(refresh(dir, async ({ previous }) => {
    assert.deepEqual(previous, good.items);
    return { sources: [{ error: 'outage' }], items: [] };
  }), /No source/);
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), good);
  await refresh(dir, async () => ({ ...good, items: [] }));
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')).items, []);
  assert.deepEqual(await fs.readdir(dir), ['verified.json']);
});

test('limits apply to bodies with or without a declared length', async () => {
  for (const headers of [{ 'content-length': '5000000' }, {}]) {
    await assert.rejects(request(pit, pit.url, () => new Response('x'.repeat(2100000), { headers })), /size/);
  }
  await assert.rejects(request(pit, pit.url, () => new Response('unavailable', { status: 503 })), /503/);
});

test('server rejects corrupt, expired, future, off-site and duplicate rows, including a second publisher of a manual story', () => {
  const snapshot = { version: 1, items: [current, current,
    { ...current, url: 'https://example.org/fake', title: 'Fake' },
    { ...current, title: 'Fake airport', publisher: 'mia', url: 'https://blueskypit.com/fake/' },
    { ...current, title: 'Bad date', date: '2026-12-27', url: 'https://blueskypit.com/future/' },
    { ...current, title: 'Bad category', category: 'Sports', url: 'https://blueskypit.com/sport/' },
    { ...current, title: 'Same story elsewhere', publisher: 'downeaster',
      url: 'https://www.nnepra.com/amtrak-downeaster-celebrates-25-years-of-service/' }, null,
  ] };
  const selected = selectNotices(snapshot, travelNews, now);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].href, current.url);
  assert.equal(selected[0].publisher, pit.name);
  assert.equal(selectNotices(snapshot, travelNews, new Date('2026-12-27T16:00:00Z')).length, 0);
  for (const value of [null, {}, [], { version: 2, items: [current] }]) assert.equal(selectNotices(value, [], now).length, 0);
});

test('dated status notices, event headlines and regular news have distinct cutoffs', () => {
  for (const [title, last, expired] of [
    ['Ground stop', '2026-12-02', '2026-12-03'],
    ['Special trains to the stadium', '2026-12-07', '2026-12-08'],
    ['New winter service', '2026-12-14', '2026-12-15'],
  ]) {
    const item = { title, date: '2026-12-01' };
    assert.ok(timely(item, last));
    assert.equal(timely(item, expired), false);
  }
});
