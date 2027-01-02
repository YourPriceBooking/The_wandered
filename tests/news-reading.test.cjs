const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs');

// Published NYC article ID, headline and canonical path. No live CMS or model calls.
const reading = { postId: '6b01b410e75e067d2857903f', path: '/usa/new-york-city-in-a-day-a-free-statue-of-liberty-view',
  anchor: 'Statue of Liberty', section: 0, paragraph: 1 };
const post = {
  _id: reading.postId, country: 'usa', articleUrl: 'https://www.thewandered.com' + reading.path,
  publicationDate: '2026-11-21T15:09:04.130Z', heading: 'New York City in a Day: A Free Statue of Liberty View',
  description: 'Take the Staten Island Ferry to see the Statue of Liberty in New York City.',
  markup: '<p>The Staten Island Ferry offers a view of the Statue of Liberty from New York Harbor.</p>',
};
const now = new Date('2026-12-30T12:00:00.000Z');
const paragraph = 'For views of the Statue of Liberty, take the Staten Island Ferry in New York City.';
const story = { id: 'news-test-0123456789', slug: 'clean-headline', category: 'Destinations', autoPublished: true, archived: false, country: 'United States' };
const report = { story, actions: [], reading, sections: [{ heading: 'New York Harbor', paragraphs: [
  'The route takes you across New York Harbor.', paragraph,
] }] };

function resolver(fetch) {
  return load('src/services/newsReading.ts', { fetch, require(id) {
    if (id === 'server-only') return {};
    if (id === '@/utils/newsReadingRules.js') return require('../src/utils/newsReadingRules.js');
    if (id === '@/utils/articleUrl') return load('src/utils/articleUrl.ts');
    if (id === '@/utils/url') return load('src/utils/url.ts');
    throw Error(id);
  } }).resolveReading;
}

test('one bounded same-site CMS lookup links only existing words, leaving punctuation untouched', async () => {
  const calls = [];
  const resolve = resolver(async (url, options) => {
    calls.push({ url, options });
    return Response.json({ status: 'success', code: 200, result: post });
  });
  const tip = await resolve(report, now);
  assert.equal(calls.length, 1);
  const [{ url, options }] = calls;
  assert.equal(url.href, 'https://www.thewandered.com/blog/api/post/get-by-url?articleUrl=' + encodeURIComponent(post.articleUrl));
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(tip.path, reading.path);
  assert.equal(tip.anchor, 'Statue of Liberty');
  assert.equal(tip.before + tip.anchor + tip.after, paragraph);
  assert.equal(tip.after[0], ',');
});

test('manual, expired, alert, duplicate tool, missing or misplaced reading hints never fetch', async () => {
  let calls = 0;
  const resolve = resolver(async () => { calls++; return Response.json({ result: post }); });
  for (const edit of [
    { story: { ...story, autoPublished: false } }, { story: { ...story, archived: true } },
    { story: { ...story, category: 'Travel Alerts' } }, { actions: [{ kind: 'guide', href: reading.path }] },
    { reading: undefined }, { reading: { ...reading, paragraph: 0 } },
    { reading: { ...reading, path: '//example.org/story' } }, { reading: { ...reading, path: '/travel-news' } },
  ]) assert.equal(await resolve({ ...report, ...edit }, now), undefined);
  assert.equal(calls, 0);
});

test('withdrawn, stale, mismatched, redirected or unavailable CMS stories leave the copy alone', async () => {
  const saved = structuredClone(report);
  for (const response of [
    ...[404, 409, 410, 500].map(status => new Response(null, { status })),
    Response.redirect('https://example.org/'), new Response('<html>not an article</html>'),
    new Response('{', { headers: { 'content-type': 'application/json' } }), Response.json({ result: null }),
    ...[{ _id: 'a'.repeat(24) }, { articleUrl: 'https://example.org' + reading.path },
      { country: 'canada' }, { publicationDate: '2027-01-01' }, { publicationDate: '2026-02-31' }, { markup: '  ' },
      { heading: 'Changed subject', description: 'A new title about a different city' }]
      .map(change => Response.json({ result: { ...post, ...change } })),
  ]) assert.equal(await resolver(async () => response)(report, now), undefined);
  assert.equal(await resolver(async () => { throw Error('timeout'); })(report, now), undefined);
  assert.deepEqual(report, saved);
});

test('story analytics preserve native click behavior and pass only public paths', () => {
  const calls = [];
  const { newsLink } = load('src/utils/trackNews.ts', { require: id => id === '@/utils/travelNews' ? load('src/utils/travelNews.ts') : ({
    sendGAEvent: (type, name, fields) => calls.push([type, name, { ...fields }]),
  }) });
  const handlers = newsLink(story, 'article', reading.path);
  handlers.onClick({ type: 'click', button: 0, defaultPrevented: true });
  handlers.onAuxClick({ type: 'auxclick', button: 2 });
  handlers.onClick({ type: 'click', button: 0 });
  handlers.onAuxClick({ type: 'auxclick', button: 1 });
  newsLink(story, 'article', reading.path + '?private=1').onClick({ type: 'click', button: 0 });
  assert.deepEqual(calls, Array(2).fill(['event', 'news_story_click', {
    news_path: '/travel-news/clean-headline', article_path: reading.path,
  }]));
});
