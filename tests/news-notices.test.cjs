const assert = require('node:assert/strict');
const test = require('node:test');
const sources = require('../src/defaultData/newsPublishers.json');
const { timely } = require('../src/utils/newsRules.js');
const load = require('./helpers/load-ts.cjs');
const { selectNotices, readNotices } = load('src/services/officialNews.ts', {
  require(id) {
    if (id === '@/utils/travelNews') return load('src/utils/travelNews.ts');
    if (id.startsWith('@/')) return require('../src/' + id.slice(2));
    return require(id);
  },
});
const { travelNews } = load('src/defaultData/travelNews.ts');
const now = new Date('2026-12-26T16:00:00Z');
const pit = sources.find(item => item.id === 'pit');
const current = {
  title: 'New flights for winter', checkedAt: now.toISOString(), date: '2026-12-24',
  category: 'Flights', url: 'https://blueskypit.com/winter/', publisher: 'pit',
};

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

test('the 60-publisher registry admits full snapshots and keeps source diagnostics for partial outages', () => {
  assert.equal(sources.length, 60);
  for (const key of [s => s.id, s => s.name, s => new URL(s.url).origin]) {
    assert.equal(new Set(sources.map(key)).size, sources.length);
  }
  const items = sources.flatMap(s => Array.from({ length: 5 }, (_, n) => ({
    ...current, publisher: s.id, title: 'Travel notice ' + s.id + ' ' + n,
    url: new URL('fixture-' + s.id + '-' + n + '/', s.url).href,
  })));
  const snapshot = {
    version: 1, generatedAt: now.toISOString(),
    sources: sources.map(({ id }) => ({ id, unavailable: id === 'faa' })),
  };
  for (const count of [101, 200, 201, 300]) {
    const result = readNotices({ ...snapshot, items: items.slice(0, count) }, travelNews, now);
    assert.equal(result.scan, snapshot.generatedAt);
    assert.equal(result.issues, 'faa-unavailable');
    assert.equal(result.notices.length, count);
    assert.ok(result.notices.some(n => n.href === items[count - 1].url));
  }
  assert.equal(selectNotices({ ...snapshot, items: [...items, current] }, travelNews, now).length, 0);
});

test('SMRT notices accept the exact encoded apostrophe, preserve the canonical ID and still expire', () => {
  const { storyUrl } = require('../src/utils/newsRules.js');
  const smrt = sources.find(s => s.id === 'sgsmrt');
  const url = 'https://www.smrt.com.sg/news-publications/newsroom/service-announcements/last-bus-train-timings-extension-for-christmas-eve-and-new-year%E2%80%99s-eve-2026/';
  const at = new Date('2026-12-11T16:00:00Z');
  const item = { title: 'Last Bus & Train Timings Extension for Christmas Eve and New Year’s Eve 2026',
    checkedAt: at.toISOString(), date: '2026-12-11', publisher: smrt.id, category: 'Destinations', url };
  const select = items => selectNotices({ version: 1, items }, [], at);
  assert.equal(storyUrl(smrt, url.replace('%E2%80%99', '’')), url);
  assert.equal(storyUrl(smrt, url.replace('%E2', '%e2')), url);
  assert.equal(storyUrl(pit, '/new-year%E2%80%99s/'), null);
  const notices = select([item, item]);
  assert.deepEqual(Array.from(notices, n => [n.id, n.href]), [['sgsmrt-32a20285b6ef', url]]);
  for (const wrong of [url.replace('www.', 'user@www.'), url.replace('.sg/', '.sg.example/'),
    url.replace('service-announcements', 'other'), url.replace('https:', 'http:'),
    url.replace('last-bus', 'bad/%2e%2e/last-bus'), url + '?campaign=test',
    ...['%2F','%5c','%00','%E2%80','%25E2%2580%2599','%E2%80%98','%e2%80%99','’'].map(c => url.replace('%E2%80%99', c))]) {
    assert.equal(select([{ ...item, url: wrong }]).length, 0, wrong);
  }
  assert.equal(select([{ ...item, publisher: 'sgsbs' }]).length, 0);
  assert.equal(select([{ ...item, date: '2026-11-01' }]).length, 0);
});

test('urgent bulletins bypass the three-card fold while a full story awaits review and reuse validated event ranges', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const React = require('react');
  const ts = require('typescript');
  const { JSDOM } = require('jsdom');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { groupUpdates } = load('src/services/officialNews.ts', {
    require(id) {
      if (id === '@/utils/travelNews') return load('src/utils/travelNews.ts');
      if (id.startsWith('@/')) return require('../src/' + id.slice(2));
      return require(id);
    },
  });
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname,
    '../src/app/travel-resources/components/NewsFeed.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const api = {};
  new Function('exports', 'require', js)(api, id => {
    if (id.endsWith('.scss') || id.endsWith('NewsPhoto')) return {};
    if (id === '@/utils/trackNews') return { newsLink: () => ({}), newsNavigation: () => ({}) };
    if (id.startsWith('@/')) return load('src/' + id.slice(2) + '.ts');
    return require(id);
  });
  const urgent = Array.from({ length: 5 }, (_, i) => ({
    ...current, date: '2026-12-26', title: 'Terminal ' + i + ' closed', url: 'https://blueskypit.com/urgent-' + i + '/',
  }));
  const items = [urgent[0], ...Array.from({ length: 5 }, (_, i) => ({
    ...current, title: 'Ordinary ' + i, url: 'https://blueskypit.com/flights-' + i + '/',
  }))];
  const snapshot = { version: 1, generatedAt: now.toISOString(), items, urgent };
  const result = selectNotices(snapshot, [], now);
  assert.equal(result.length, 10);
  assert.ok(result.slice(0, 5).every(n => n.urgent));
  const active = [{ status: 'Upcoming', range: 'Dec 27', href: urgent[2].url },
    { status: 'Check with operator', range: 'Dec 28', href: urgent[2].url },
    { status: 'Upcoming', range: 'Dec 31', href: items.at(-1).url }];
  const { notices, remaining } = groupUpdates(result, active);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].href, items.at(-1).url);
  const page = JSDOM.fragment(renderToStaticMarkup(React.createElement(api.default, { stories: [], notices })));
  for (const { url, title } of urgent) {
    const links = page.querySelectorAll('a[href="' + url + '"]');
    assert.equal(links.length, 1);
    const link = links[0];
    assert.ok(link.textContent.includes(title));
    assert.equal(link.closest('details'), null);
    assert.equal(link.target, '_blank');
    assert.match(link.rel, /noopener noreferrer/);
    const stamp = link.closest('li').querySelector('small time');
    assert.equal(stamp.getAttribute('datetime'), current.checkedAt);
    assert.match(stamp.textContent, /UTC/);
  }
  assert.match(page.textContent, /Upcoming · Dec 27/);
  assert.match(page.textContent, /Check with operator · Dec 28/);
  assert.ok(page.textContent.indexOf('Terminal 4 closed') < page.textContent.indexOf('Ordinary 0'));
  assert.equal(page.querySelectorAll('details a').length, 1);
  const archived = selectNotices(snapshot, [{ title: 'Published', source: { href: urgent[1].url }, links: [] }], now);
  assert.ok(!archived.some(r => r.href === urgent[1].url));
});

test('unverified, stale, malformed, excessive and cross-origin urgent entries cannot bypass regular validation', () => {
  const urgent = { ...current, title: 'Official service suspended', date: '2026-12-26' };
  const check = (items, overrides = {}, at = now) => selectNotices({ version: 1, items: [],
    generatedAt: now.toISOString(), urgent: items, ...overrides }, [], at);
  assert.equal(check([urgent]).length, 1);
  for (const change of [{ status: 'draft' }, { copy: 'private' }, { notice: {} }, { title: '<script>' },
    { title: 'Bad\u202e title' }, { checkedAt: '2026-12-26T15:59:59.000Z' }, { publisher: 'sgsmrt' },
    { date: '2026-12-23' }, { url: 'https://blueskypit.com.example.com/news/' },
    { url: 'https://blueskypit.com/news/?trick=1' }, { exactAt: '2026-12-27T00:00:00Z' }]) {
    assert.equal(check([{ ...urgent, ...change }]).length, 0);
  }
  assert.equal(check([urgent], { generatedAt: undefined }).length, 0);
  assert.equal(check(Array(301).fill(urgent)).length, 0);
  assert.equal(check([urgent], { items: [current] })[0].urgent, true);
  assert.equal(check([urgent], {}, new Date(+now + 8 * 3600000)).length, 0);
  assert.equal(check([urgent], {}, new Date(+now + 8 * 3600000 - 1)).length, 1);
  assert.equal(check([urgent], {}, new Date(+now - 1)).length, 0);
  const old = check(undefined, { items: [current] });
  assert.equal(old.length, 1);
  assert.equal(old[0].urgent, undefined);
});
