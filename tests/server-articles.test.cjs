const assert = require('node:assert/strict');
const test = require('node:test');
const { JSDOM } = require('jsdom');
const loadTs = require('./helpers/load-ts.cjs');

const post = { _id: '123', heading: 'A real article', markup: '<p>Body</p>', author: 'Author', imageUrl: [] };
const params = { country: 'usa', pageLink: 'nature-&-подорож' };
const articleUrl = 'https://www.thewandered.com/usa/nature-&-подорож';
function service(status, payload, capture) {
  return loadTs('src/services/getPostData.ts', { fetch: async (url, options) => {
    if (capture) capture(url, options);
    return new Response(JSON.stringify(payload), { status });
  } }).getPostData;
}

test('article lookup preserves the full URL as a single query value and uses a bounded uncached request', async () => {
  const data = await service(200, { result: post }, (url, options) => {
    assert.equal(url.searchParams.get('articleUrl'), articleUrl);
    assert.equal([...url.searchParams].length, 1);
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
  })(params);
  assert.equal(data.heading, post.heading);
  assert.equal(data.description, '');
  assert.equal(data.imageUrl.length, 0);
});

test('missing status and the observed legacy missing response are distinct from other conflicts', async () => {
  for (const status of [404, 410]) assert.equal(await service(status, {})(params), null);
  assert.equal(await service(409, { code: 409, message: `posts with url ${articleUrl} don't found in DB` })(params), null);
  assert.equal(await service(200, { result: null })(params), null);
  await assert.rejects(service(409, { code: 409, message: 'A different conflict' })(params), /HTTP 409/);
});

test('an encoded route segment resolves to the same complete public article URL', async () => {
  await service(200, { result: post }, (url) => {
    assert.equal(url.searchParams.get('articleUrl'), articleUrl);
  })({ country: 'usa', pageLink: encodeURIComponent(params.pageLink) });
});

test('a later explicit editorial date supersedes the verified historical date', async () => {
  const input = { country: 'poland', pageLink: 'jak-wystawi%C4%87-wiz%C4%99-do-wietnamu-dla-obywateli-rp' };
  const publicationDate = '2024-12-15T19:58:33.598Z';
  const changeDate = '2026-11-22T09:42:00.000Z';
  const data = await service(200, { result: { ...post, publicationDate, changeDate } })(input);
  assert.equal(data.publicationDate, publicationDate);
  assert.equal(data.changeDate, changeDate);
});

test('upstream failures and malformed success payloads do not become missing articles', async () => {
  for (const status of [401, 429, 500, 502, 503]) await assert.rejects(service(status, {})(params), /Article service/);
  for (const result of [undefined, [], {}, { ...post, heading: '' }, { ...post, markup: null }]) {
    await assert.rejects(service(200, { result })(params), /invalid record/);
  }
  const badJson = loadTs('src/services/getPostData.ts', { fetch: async () => new Response('<html>gateway error</html>') }).getPostData;
  await assert.rejects(badJson(params), /invalid JSON/);
});

test('network and timeout errors remain service failures', async () => {
  const getPostData = loadTs('src/services/getPostData.ts', { fetch: async () => { throw new DOMException('Timed out', 'TimeoutError'); } }).getPostData;
  await assert.rejects(getPostData(params), /temporarily unavailable/);
});

test('article lists reject service failures instead of returning a string as data', async () => {
  const getPosts = loadTs('src/services/articleListService.ts').createArticleListService({ fetcher: async () => { throw new Error('upstream failed'); } });
  await assert.rejects(getPosts({ page: 1, country: 'usa' }), /Article list is temporarily unavailable/);
});

const { renderArticleHtml } = loadTs('src/components/Post/helpers/renderArticleHtml.ts');
test('server HTML keeps rich content, replaces indexed images, and safely renders captions', () => {
  const html = renderArticleHtml('<h2>Section</h2><p>Travel text</p><img src="imgUrlByIdx"><table><tr><td>Cell</td></tr></table><blockquote>Travel — Author</blockquote><iframe src="https://www.youtube.com/embed/test" allowfullscreen></iframe>', [
    '/hero.webp', { url: 'https://www.thewandered.com/body.webp?a=1&b=2', context: { alt: 'Body photo', caption: '<script>caption text</script>' } },
  ]);
  const dom = new JSDOM(html); const d = dom.window.document;
  assert.equal(d.querySelector('h2').textContent, 'Section');
  assert.equal(d.querySelector('td').textContent, 'Cell');
  assert.equal(d.querySelector('img').getAttribute('src'), 'https://www.thewandered.com/body.webp?a=1&b=2');
  assert.equal(d.querySelector('img').alt, 'Body photo');
  assert.equal(d.querySelector('img').getAttribute('loading'), 'lazy');
  assert.equal(d.querySelector('img').getAttribute('decoding'), 'async');
  assert.equal(d.querySelector('iframe').getAttribute('loading'), 'lazy');
  assert.equal(d.querySelector('.image-caption').textContent, '<script>caption text</script>');
  assert.equal(d.querySelector('blockquote .author').textContent, 'Author');
  assert.equal(d.querySelector('iframe').src, 'https://www.youtube.com/embed/test');
  assert.equal(d.querySelectorAll('script').length, 0);
  dom.window.close();
});

test('server HTML strips executable markup and works without images or browser globals', () => {
  const html = renderArticleHtml('<p style="color:red" onclick="evil()">Visible</p><script>evil()</script><img src="imgUrlByIdx" onerror="evil()"><a href="javascript:evil()" target="_blank">Link</a><iframe src="javascript:evil()"></iframe>', []);
  const dom = new JSDOM(html); const d = dom.window.document;
  assert.equal(d.querySelector('p').textContent, 'Visible');
  assert.equal(d.querySelectorAll('script,[onclick],[onerror],[style]').length, 0);
  assert.equal(d.querySelector('img').hasAttribute('src'), false);
  assert.equal(d.querySelector('a').hasAttribute('href'), false);
  assert.ok(d.querySelector('a').rel.includes('noopener'));
  assert.ok(!d.querySelector('iframe')?.getAttribute('src'));
  dom.window.close();
});

test('NYC alias fails closed unless URL and stable ID match the stored record', async () => {
  const { nycTransportOldUrl, nycTransportNewUrl, nycTransportArticleId, nycTransportHeading, nycTransportNewSlug } = loadTs('src/utils/nycTransportArticle.ts');
  const input = { country: 'usa', pageLink: nycTransportNewSlug };
  const original = { ...post, articleUrl: nycTransportOldUrl, _id: nycTransportArticleId };
  const stored = await service(200, { result: original }, (url) => assert.equal(url.searchParams.get('articleUrl'), nycTransportOldUrl))(input);
  assert.equal(stored._id, nycTransportArticleId);
  assert.equal(stored.articleUrl, nycTransportNewUrl);
  assert.equal(stored.heading, nycTransportHeading);
  assert.equal(await service(200, { result: { ...original, _id: 'other' } })(input), null);
  assert.equal(await service(200, { result: { ...original, articleUrl: nycTransportNewUrl } })(input), null);
});

test('article tables retain semantic headers, caption and links in a labeled scroll region', () => {
  const html = renderArticleHtml('<p>Intro</p><div class="ql-article-table" contenteditable="false"><table><caption>Fares</caption><thead><tr><th scope="col">Route</th><th scope="col">Fare</th></tr></thead><tbody><tr><th scope="row">A</th><td><a href="https://example.com/fare">€5</a></td></tr></tbody></table></div><p>Notes</p>', [], 'uk');
  const { document } = new JSDOM(html).window;
  const region = document.querySelector('.article-table-scroll');
  assert.equal(region.tabIndex, 0);
  assert.match(region.getAttribute('aria-label'), /^Fares\. Таблиця/);
  assert.equal(region.querySelector('caption').textContent, 'Fares');
  assert.deepEqual([...region.querySelectorAll('th[scope="col"]')].map(x => x.textContent), ['Route', 'Fare']);
  assert.equal(region.querySelector('th[scope="row"]').textContent, 'A');
  assert.equal(region.querySelector('td a').href, 'https://example.com/fare');
  assert.equal(document.querySelector('.ql-article-table'), null);
  assert.equal(region.nextElementSibling.textContent, 'Notes');
});

test('the cannabis compatibility transform fixes the split S without altering any row or footnote', () => {
  const header = '<h2>U.S. cannabis rules by state</h2><p>S<strong>tate or district | Adult possession | Adult-use retail | Medical access</strong></p>';
  const names = ['Alabama', ...Array.from({ length: 48 }, (_, i) => 'Fixture ' + i), 'District of Columbia', 'Wyoming'];
  const rows = names.map(name => '<p>' + name + ' | No | No | Program</p>').join('');
  const footnote = '<p>¹ <a href="https://example.com/source">source</a></p>';
  const canon = 'https://www.thewandered.com/usa/statebystate-guide-cannabis-legalization-across-the-usa-in-2024';
  assert.doesNotMatch(renderArticleHtml(header + rows + footnote, []), /<table/);
  const { document } = new JSDOM(renderArticleHtml(header + rows + footnote, [], 'en', canon)).window;
  assert.equal(document.querySelector('thead th').textContent, 'State or district');
  assert.deepEqual([...document.querySelectorAll('tbody th')].map(x => x.textContent), names);
  assert.equal(document.querySelector('a').href, 'https://example.com/source');
  assert.equal(document.querySelector('p').textContent, '¹ source');
  for (const source of [header + rows.split('</p>')[0] + '</p>', header.replace('rules by state', 'other rules') + rows]) {
    assert.doesNotMatch(renderArticleHtml(source, [], 'en', canon), /<table/);
  }
});
