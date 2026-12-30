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

test('every shipped illustration and both licensed TriMet sizes are real 16:9 WebPs', () => {
  for (const [name, title] of Object.entries({
    flight: 'New flights', rail: 'Extra trains', bus: 'Free city bus service', ferry: 'Water taxi resumes',
    park: 'National park entry', hotel: 'New resort opening', city: 'Museum opening', journey: 'A holiday deal',
  })) {
    const cover = covers.primaryCover({ ...subject, title });
    assert.equal(cover.provider, 'illustration');
    assert.equal(cover.src, '/travel-news/covers/' + name + '.webp');
    assert.match(cover.alt, /^AI illustration/);
    checkFile(cover.src);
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

test('a broken hosted WebP switches the visible image, alt and credit together without a retry loop', () => {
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
      React.act(() => first.dispatchEvent(new window.Event('error')));
      const next = main.querySelector('img');
      assert.equal(next.getAttribute('src'), '/travel-news/covers/rail.webp');
      assert.equal(next.srcset, '');
      assert.match(next.alt, /AI illustration of a train/);
      assert.match(main.textContent, /AI illustration · The Wandered/);
      assert.doesNotMatch(main.textContent, /Truflip99|Cropped|Photo by|CC BY/);
      assert.equal(main.querySelector('a[rel~=license]'), null);
      React.act(() => next.dispatchEvent(new window.Event('error')));
      assert.equal(main.querySelector('img'), next);
    }
  } finally {
    React.act(() => root.unmount());
    dom.window.close();
    delete global.window;
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
