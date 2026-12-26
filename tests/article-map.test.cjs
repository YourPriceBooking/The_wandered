const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const load = require('./helpers/load-ts.cjs');
const { renderArticleHtml } = load('src/components/Post/helpers/renderArticleHtml.ts');
const { mapGuides } = load('src/utils/mapGuides.ts');

const origin = 'https://www.thewandered.com';
const markers = {
  'new-york': 'https://www.mta.info/fares-tolls/subway-bus',
  montreal: 'https://pacmusee.qc.ca/en/plan-your-visit/hours-and-rates/',
  shenandoah: 'https://www.nps.gov/shen/planyourvisit/conditions.htm',
  uluru: 'https://www.ayersrockresort.com.au/plan/getting-here',
  daintree: 'https://parks.qld.gov.au/parks/daintree/journeys/dubuji-boardwalk',
  singapore: 'https://journey.smrt.com.sg/',
};
const paragraph = id => '<p>Travel information from <a href="' + markers[id] + '">the source</a>.</p>';
const target = id => '/travel-resources?map=' + id + '#explore-world-map';
const article = id => origin + mapGuides.find(g => g.id === id).article;

for (const id of Object.keys(markers)) {
  test('the map link follows only its own guide paragraph: ' + id, () => {
    const render = markup => renderArticleHtml(markup, [], 'en', article(id));
    const input = paragraph(id);
    const html = render(input + '<p>Next stop</p>');
    const dom = new JSDOM(html);
    const body = dom.window.document.body;
    assert.equal(body.children.length, 3);
    assert.equal(body.firstElementChild.outerHTML, input);
    const link = body.querySelector('p:nth-child(2) > a');
    assert.equal(link.getAttribute('href'), target(id));
    assert.match(link.textContent, /^View .+ on the map$/);
    assert.equal(link.target, '');
    dom.window.close();
    assert.equal(render(html), html);
    const existing = input + '<p><a href="' + origin + target(id) + '">Editor’s map</a></p>';
    assert.equal(render(existing), existing);
    for (const changed of [input + input, '<aside>' + input + '</aside>', '<p>Updated</p>']) {
      assert.equal(render(changed), changed);
    }
    assert.equal(renderArticleHtml(input, [], 'en', origin + '/usa/other'), input);
    assert.equal(renderArticleHtml(input, [], 'pl', article(id)), input);
  });
}

test('the Australian guide can link two places and preserve an existing editorial link', () => {
  const render = markup => renderArticleHtml(markup, [], 'en', article('uluru'));
  const markup = paragraph('uluru') + '<h2>Rainforest</h2>' + paragraph('daintree');
  const editor = '<p><a href="' + target('uluru') + '">Find the park</a></p>';
  for (const input of [markup, editor + markup]) {
    const html = render(input);
    const dom = new JSDOM(html);
    const links = dom.window.document.querySelectorAll('a[href*="?map="]');
    assert.deepEqual(Array.from(links, a => a.getAttribute('href')), [target('uluru'), target('daintree')]);
    if (input.startsWith(editor)) assert.equal(links[0].textContent, 'Find the park');
    dom.window.close();
    assert.equal(render(html), html);
  }
  const ambiguous = render(paragraph('uluru') + markup);
  assert.ok(!ambiguous.includes(target('uluru')) && ambiguous.includes(target('daintree')));
});
