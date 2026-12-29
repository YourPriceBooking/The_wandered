const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/load-ts.cjs');

const id = '1a'.repeat(32);
const endpoint = 'https://www.thewandered.com/blog/api/travel-news/public';
// Solid white lossless WebP fixtures at exactly 1200 × 675 and 768 × 432.
const large = Buffer.from('UklGRkYAAABXRUJQVlA4TDkAAAAvr4SoAAfQ//73v/8BAUnS//9kRP8z/vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c//MQcA', 'base64');
const small = Buffer.from('UklGRjQAAABXRUJQVlA4TCgAAAAv/8JrAAfQ//73v/8BBW3bMOUPvzuO6H+G//znP//5z3/+85///C8C', 'base64');

function route(fetcher, env = {}) {
  const { GET } = load('src/app/travel-news/photos/[file]/route.ts', {
    require(name) { assert.equal(name, 'server-only'); return {}; },
    fetch: fetcher, process: { env },
  });
  return (file = id + '.webp') => GET(new Request('https://visitor.example/photos?width=1&url=secret', {
    headers: { Authorization: 'secret', Cookie: 'secret' },
  }), { params: { file } });
}

function webp(bytes, status = 200, headers = {}) {
  return new Response(bytes, { status, headers: {
    'Content-Type': 'image/webp', 'X-Robots-Tag': 'noindex', 'Set-Cookie': 'secret', ...headers,
  } });
}

async function empty(response, status) {
  assert.equal(response.status, status);
  assert.equal(await response.text(), '');
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
}

test('photo proxy serves fixed widths on crawlable URLs with no visitor or upstream credentials', async () => {
  for (const [file, width, bytes, override] of [[id + '.webp', 1200, large],
    [id + '-768.webp', 768, small, 'http://127.0.0.1:3001/blog/api/travel-news/public']]) {
    const calls = [];
    const get = route(async (url, init) => {
      calls.push([url, init]);
      return webp(bytes);
    }, { TRAVEL_NEWS_PUBLIC_URL: override });
    const result = await get(file);
    assert.equal(calls.length, 1);
    const [[url, init]] = calls;
    assert.equal(url, (override || endpoint) + '?view=photo&id=' + id + '&width=' + width);
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.credentials, 'omit');
    assert.ok(init.signal instanceof AbortSignal);
    assert.deepEqual({ ...init.headers }, { Accept: 'image/webp' });
    assert.equal(result.status, 200);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
    assert.equal(result.headers.get('content-type'), 'image/webp');
    assert.equal(result.headers.get('content-length'), String(bytes.length));
    assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
    assert.match(result.headers.get('cache-control'), /public, max-age=300/);
    assert.ok(!result.headers.has('set-cookie') && !result.headers.has('x-robots-tag'));
  }
});

test('photo proxy never fetches unrecognized filenames or invalid endpoint settings', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return webp(large); };
  const get = route(fetcher);
  for (const bad of [id.slice(1) + '.webp', id.toUpperCase() + '.webp', id + '-1200.webp', id + '-320.webp',
    id + '.png', id + '.webp?x', '../' + id + '.webp', 'https://example.com/image.jpg', null, [id + '.webp']]) {
    await empty(await get(bad), 404);
  }
  for (const base of [endpoint + '?view=desk', endpoint + '#token', 'file:///blog/api/travel-news/public',
    'https://user:key@example.com/blog/api/travel-news/public', 'https://example.com/private']) {
    await empty(await route(fetcher, { TRAVEL_NEWS_PUBLIC_URL: base })(), 503);
  }
  assert.equal(calls, 0);
});

test('unavailable, oversized, non-image, animated or incorrect-size responses are empty and never cached', async () => {
  await empty(await route(async () => webp('secret', 404))(), 404);
  const animation = Buffer.from(large);
  animation.write('VP8X', 12);
  animation[20] = 2;
  let cancelled = false;
  const block = Buffer.alloc(65536);
  const stream = new ReadableStream({ pull(c) { c.enqueue(block); }, cancel() { cancelled = true; } });
  for (const response of [webp(large, 206), webp(large, 302), webp(large, 500), webp('not a webp'),
    webp(large, 200, { 'Content-Type': 'text/html' }), webp(large.subarray(0, 46)), webp(animation), webp(small),
    webp(large, 200, { 'Content-Length': '1048577' }), webp(stream)]) {
    await empty(await route(async () => response)(), 503);
  }
  assert.equal(cancelled, true);
  await empty(await route(async () => { throw new DOMException('secret', 'TimeoutError'); })(), 503);
});
