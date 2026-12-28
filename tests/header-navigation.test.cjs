const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const load = require('./helpers/load-ts.cjs');
const navigation = load('src/defaultData/headerNavigation.ts');
const { getHeaderCopy } = navigation;
const toolPaths = ['/live-flights-map', '/global-weather', '/travel-news', '/explore-world-map', '/travel-guides'];
const sharedRoutes = {
  '@/defaultData/headerNavigation': navigation,
  'next/link': ({ children, ...props }) => React.createElement('a', { ...props, prefetch: undefined }, children),
  '@/defaultData/authorsCopy': load('src/defaultData/authorsCopy.ts'),
  '@/utils/journalSeo': load('src/utils/journalSeo.ts'),
};

function component(file, mocks, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, ...globals, require: (id) => {
    if (id.endsWith('.scss')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) });
    if (id in mocks) return mocks[id];
    if (id in sharedRoutes) return sharedRoutes[id];
    return require(id);
  } });
  return exports.default;
}
sharedRoutes['@/components/ui/NavigationIcon'] = component('src/components/ui/NavigationIcon.tsx', {});

for (const route of ['home', 'ukraine', 'poland', 'usa', 'canada', 'australia', 'singapore', 'uncharted-planet', 'wandered-posts', 'fixture-story', 'poland/fixture-story', 'uncharted-planet/fixture-story', 'ukraine/authors',
  'travel-resources', 'travel-guides', 'live-flights-map', 'global-weather', 'explore-world-map', 'travel-news', 'travel-news/fixture-news']) {
  test(`header exposes the localized mobile menu and desktop navigation: ${route}`, () => {
    const section = route.split('/')[0];
    const pathname = route === 'home' ? '/' : '/' + route;
    const onArticle = route.endsWith('fixture-story');
    const Header = component('src/components/Header/Header.tsx', {
      'next/navigation': { usePathname: () => pathname, useParams: () => onArticle ? { postPageLink: 'fixture-story' } : {} },
      '../../../public/HouseIcon': () => null,
      '../TopSection/BackArrow/BackArrow': () => null,
      './SearchField/SearchField': () => null,
    });
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(Header)));
    const d = dom.window.document;
    const copy = getHeaderCopy(section);
    assert.equal(d.querySelector('[lang]').lang, copy.lang);
    assert.equal(d.querySelectorAll('hotfx-shy-header').length, 1);
    assert.equal(d.querySelector('hotfx-shy-header').dataset.pinned, 'true');
    assert.equal(d.querySelectorAll('h1').length, 0);
    assert.ok(d.querySelector('.navigation'));
    assert.equal(d.querySelector('hotfx-shy-header .navigation'), null);
    const tools = [...d.querySelectorAll('.toolLinks a')];
    if (route === 'travel-resources') assert.equal(tools.length, 0);
    else {
      assert.equal(d.querySelector('.toolsLabel').getAttribute('href'), '/travel-resources');
      assert.deepEqual(tools.map(a => a.getAttribute('href')), toolPaths);
      tools.forEach((tool, i) => assert.ok(tool.textContent.includes(copy.toolNames[i])));
      const guide = tools.at(-1);
      assert.equal(guide.querySelector('span').textContent, { en: 'Travel Guides', uk: 'Путівники', pl: 'Przewodniki' }[copy.lang]);
      assert.ok(guide.querySelector('svg[aria-hidden="true"] path[d]'));
    }
    const destinations = [...d.querySelectorAll('.countryPanel a')];
    assert.equal(destinations.length, 6);
    assert.deepEqual(destinations.map(a => a.getAttribute('href')), ['/ukraine', '/poland', '/usa', '/canada', '/australia', '/singapore']);
    const panel = d.getElementById('mobile-navigation');
    const links = [...panel.querySelectorAll('a')];
    const authorsPath = section === 'ukraine' || section === 'poland' ? `/${section}/authors` : '/authors';
    assert.deepEqual(links.map(a => a.getAttribute('href')), [
      'https://www.yourpricebooking.com/', '/', '/uncharted-planet', ...destinations.map(a => a.getAttribute('href')),
      '/daily-journal-of-your-price-booking-service-history#game-zone', '/travel-resources',
      ...toolPaths, authorsPath,
    ]);
    assert.equal(links[0].target, '_blank');
    assert.ok(links[0].relList.contains('noopener'));
    assert.equal(links[0].querySelector('small').textContent, copy.bookingDescription);
    assert.deepEqual([...panel.querySelectorAll('h2')].map(h => h.textContent), [copy.sections, copy.mobileTools]);
    assert.deepEqual([...panel.querySelectorAll('.mobileCountries a')].map(a => a.textContent), Object.values(copy.countryNames));
    assert.deepEqual([...panel.querySelectorAll('.mobileToolGrid a')].map(a => a.querySelector('span').textContent), [...copy.toolNames]);
    assert.equal(panel.querySelector('a[href="/travel-resources"]').getAttribute('aria-label'), copy.allTools);
    const current = panel.querySelectorAll('[aria-current]');
    if (route === 'wandered-posts') assert.equal(current.length, 0);
    else {
      assert.equal(current.length, 1);
      const expected = route.startsWith('travel-news/') ? '/travel-news'
        : onArticle ? (route.includes('/') ? '/' + section : '/') : pathname;
      assert.equal(current[0].getAttribute('href'), expected);
      assert.equal(current[0].getAttribute('aria-current'), expected === pathname ? 'page' : 'location');
      if (toolPaths.includes(expected)) {
        const desktop = d.querySelectorAll('.tools [aria-current]');
        assert.equal(desktop.length, 1);
        assert.equal(desktop[0].getAttribute('href'), expected);
        assert.equal(desktop[0].getAttribute('aria-current'), current[0].getAttribute('aria-current'));
      }
    }
    const ids = [...d.querySelectorAll('[id]')].map(x => x.id);
    assert.equal(new Set(ids).size, ids.length);
    dom.window.close();
  });
}

test('all dashboard shortcuts have standalone destinations without JavaScript', () => {
  const TravelNavigation = component('src/app/travel-resources/components/TravelNavigation.tsx', {
    '@/utils/resourcePaths': load('src/utils/resourcePaths.ts'),
    './tripSections': component('src/app/travel-resources/components/tripSections.tsx', {}),
    './AddToHomeScreen': component('src/app/travel-resources/components/AddToHomeScreen.tsx', {}),
  });
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(TravelNavigation)));
  const links = [...dom.window.document.querySelectorAll('nav[aria-label] a[href]')];
  assert.deepEqual(links.map(link => link.getAttribute('href')), toolPaths);
  assert.ok(links.every(link => link.textContent.trim()));
  dom.window.close();
});

test('header search keeps an accessible submit name and a native GET fallback', () => {
  const Search = component('src/components/Header/SearchField/SearchField.tsx', {
    'next/navigation': { useSearchParams: () => new URLSearchParams(), usePathname: () => '/ukraine', useRouter: () => ({ push() {} }) },
    '@/types/enums/pagesEnums': { PagesEnum: { SEARCH_DATA_PAGE: 'wandered-posts' } },
    '@/defaultData/searchCopy': load('src/defaultData/searchCopy.ts'),
    './SearchBtnIcon/SearchBtnIcon': () => null,
  });
  const d = new JSDOM(renderToStaticMarkup(React.createElement(Search, { variant: 'header' }))).window.document;
  assert.equal(d.querySelector('form').getAttribute('action'), '/wandered-posts');
  assert.equal(d.querySelector('form').method, 'get');
  assert.equal(d.querySelector('input').name, 'search');
  assert.equal(d.querySelector('button').getAttribute('aria-label'), 'Знайти');
  assert.ok(d.querySelector('label[for]'));
});


test('menus and search close on Escape, outside press and route changes, restoring keyboard focus', async () => {
  const dom = new JSDOM('<div id="root"></div><button id="outside">Outside</button>', { url: 'https://www.thewandered.com/ukraine', pretendToBeVisual: true });
  const saved = { window: global.window, document: global.document, navigator: global.navigator, act: global.IS_REACT_ACT_ENVIRONMENT };
  global.window = dom.window; global.document = dom.window.document;
  Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  // React's input-event feature detection is conservative in JSDOM.
  dom.window.HTMLElement.prototype.attachEvent = () => {};
  dom.window.HTMLElement.prototype.detachEvent = () => {};
  let pathname = '/ukraine';
  const viewport = new dom.window.EventTarget();
  dom.window.matchMedia = () => viewport;
  const Header = component('src/components/Header/Header.tsx', {
    'next/navigation': { usePathname: () => pathname, useParams: () => ({}) },
    '../../../public/HouseIcon': () => null,
    '../TopSection/BackArrow/BackArrow': () => null,
    './SearchField/SearchField': () => React.createElement('form', null, React.createElement('input', { type: 'search' })),
  }, { document: dom.window.document, window: dom.window });
  const { createRoot } = require('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root'));
  const d = dom.window.document;
  try {
    await React.act(async () => root.render(React.createElement(Header)));
    const menu = d.querySelector('.mobileMenu');
    const summary = menu.querySelector('summary');
    assert.equal(summary.getAttribute('aria-controls'), 'mobile-navigation');
    await React.act(async () => { summary.click(); });
    assert.equal(menu.open, true);
    const link = menu.querySelector('a');
    await React.act(async () => { link.focus(); link.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(menu.open, false);
    assert.equal(d.activeElement, summary);
    await React.act(async () => { summary.click(); });
    await React.act(async () => d.querySelector('#outside').dispatchEvent(new dom.window.MouseEvent('pointerdown', { bubbles: true })));
    assert.equal(menu.open, false);
    const toggle = d.querySelector('button[aria-controls="header-search-panel"]');
    await React.act(async () => summary.click());
    await React.act(async () => toggle.click());
    assert.equal(menu.open, false);
    const panel = d.getElementById('header-search-panel');
    assert.equal(panel.hidden, false);
    assert.equal(d.activeElement, panel.querySelector('input'));
    await React.act(async () => panel.querySelector('input').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    assert.equal(panel.hidden, true);
    assert.equal(d.activeElement, toggle);
    d.addEventListener('click', event => { if (event.target.closest('a')) event.preventDefault(); });
    for (const selector of ['.booking', 'a[href="/global-weather"]', 'a[href="/travel-guides"]', 'a[href$="#game-zone"]']) {
      await React.act(async () => summary.click());
      await React.act(async () => menu.querySelector(selector).click());
      assert.equal(menu.open, false);
    }
    await React.act(async () => summary.click());
    await React.act(async () => viewport.dispatchEvent(new dom.window.Event('change')));
    assert.equal(menu.open, false);
    await React.act(async () => summary.click());
    await React.act(async () => dom.window.dispatchEvent(new dom.window.Event('popstate')));
    assert.equal(menu.open, false);
    await React.act(async () => summary.click());
    pathname = '/poland';
    await React.act(async () => root.render(React.createElement(Header)));
    assert.equal(menu.open, false);
    assert.equal(d.querySelector('[lang]').lang, 'pl');
  } finally {
    await React.act(async () => root.unmount());
    dom.window.close();global.window = saved.window;global.document = saved.document;global.IS_REACT_ACT_ENVIRONMENT = saved.act;
    if (saved.navigator) Object.defineProperty(global, 'navigator', { configurable: true, value: saved.navigator });
    else delete global.navigator;
  }
});

test('Travel Resources requests installation only on click and handles cancellation, manual help and standalone mode', async () => {
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://www.thewandered.com/travel-resources' });
  const { window } = dom;
  const { navigator, document } = window;
  const previous = { window: global.window, document: global.document, act: global.IS_REACT_ACT_ENVIRONMENT };
  global.window = window;
  global.document = document;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = () => ({ matches: false });
  Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const Add = component('src/app/travel-resources/components/AddToHomeScreen.tsx', {}, { window, navigator });
  const root = require('react-dom/client').createRoot(document.querySelector('#app'));
  const button = () => document.querySelector('button');
  const click = (node = button()) => React.act(async () => node.click());
  let calls = 0;
  try {
    await React.act(async () => root.render(React.createElement(Add)));
    const event = Object.assign(new window.Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { calls++; },
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    await React.act(async () => window.dispatchEvent(event));
    assert.ok(event.defaultPrevented);
    assert.equal(calls, 0);
    await click();
    assert.equal(calls, 1);
    assert.equal(button().textContent, 'Add to Home Screen');
    await click();
    assert.equal(calls, 1, 'a dismissed prompt cannot be reused');
    assert.match(document.querySelector('dialog[open]').textContent, /Safari.*Share.*Add to Home Screen/);
    await click(document.querySelector('dialog button'));
    assert.equal(document.querySelector('dialog[open]'), null);

    let finish;
    navigator.install = () => new Promise(resolve => { calls++; finish = resolve; });
    await click();
    await click();
    assert.equal(calls, 2, 'do not start a second installation while busy');
    await React.act(async () => finish());
    assert.equal(button().textContent, 'Installed');
    await click();
    assert.equal(calls, 2);

    navigator.standalone = true;
    await React.act(async () => root.render(React.createElement(Add, { key: 'standalone' })));
    assert.equal(button(), null);
    assert.equal(window.dispatchEvent(new window.Event('beforeinstallprompt', { cancelable: true })), true);
  } finally {
    React.act(() => root.unmount());
    window.close();
    global.window = previous.window;
    global.document = previous.document;
    global.IS_REACT_ACT_ENVIRONMENT = previous.act;
  }
});
