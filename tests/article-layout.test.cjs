const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const load = require('./helpers/load-ts.cjs');
const render = load('src/components/Post/helpers/renderArticleHtml.ts').renderArticleHtml;
const copy = load('src/defaultData/editorialCopy.ts').editorialCopy;
const styles = new Proxy({}, {get: (_, key) => key === '__esModule' ? false : String(key)});
function component(file, imports = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInNewContext(source, {exports, URL, ...globals, require: id => {
    if (id.endsWith('.scss')) return styles;
    if (id.endsWith('.css')) return {};
    if (id in imports) return imports[id];
    return require(id);
  }});
  return exports.default;
}
const Hero = component('src/components/Post/HeroImage/HeroImage.tsx', {
  'next/image': {__esModule:true,default:({priority,...props})=>React.createElement('img',props)},
  '@/defaultData/editorialCopy': {editorialCopy:copy},
});
const Post = component('src/components/Post/PostBlock.tsx', {
  '@/utils/structuredData':load('src/utils/structuredData.ts'),
  '@/defaultData/editorialCopy':{editorialCopy:copy},
  '@/utils/seoMetadata':load('src/utils/seoMetadata.ts'),
  '../../../public/HouseIcon':()=>null,
  '@/services/getReadableDate':load('src/services/getReadableDate.ts'),
  '../PageViewes':()=>React.createElement('p',null,'54'),
  '@/utils/normalizeImageUrl':load('src/utils/normalizeImageUrl.ts'),
  './HeroImage/HeroImage':Hero,
  './PostAuthor':({name})=>React.createElement('div',{'data-author':true},name),
  './ArticleImageViewer':({children})=>React.createElement('div',null,children),
  './helpers/renderArticleHtml':{renderArticleHtml:render},
  './helpers/readingMinutes':load('src/components/Post/helpers/readingMinutes.ts'),
});
const record = {heading:'Border crossing queues: a long article title',description:'DO NOT DISPLAY THIS SUMMARY',author:'Viacheslav Nikitenko',publicationDate:'2025-10-11T07:00:00Z',changeDate:'2025-10-11T07:00:00Z',imageUrl:[{url:'/hero.jpg',context:{alt:'Border crossing',caption:'Photo credit'}}],markup:'<p id="intro">An original introduction.</p><h3 id="country">Poland</h3><p>Useful information.</p>'};
for (const [country,language] of [['home','en'],['ukraine','uk'],['poland','pl']]) {
  test(`editorial header precedes image, omits summary and redundant update, keeps body: ${language}`,()=>{
    const dom=new JSDOM(renderToStaticMarkup(React.createElement(Post,{data:record,country,postPageLink:'story'})));
    const d=dom.window.document;
    assert.equal(d.querySelectorAll('h1').length,1);
    assert.equal(d.querySelector('h1').textContent,record.heading);
    assert.ok(d.querySelector('h1').compareDocumentPosition(d.querySelector('figure')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(d.querySelector('.updated'),null);
    assert.ok(!d.body.textContent.includes(record.description));
    assert.ok(d.body.textContent.includes(copy[language].reading));
    assert.equal(d.querySelector('#intro').textContent,'An original introduction.');
    assert.equal(d.querySelector('#country').tagName,'H2');
    assert.equal(d.querySelector('button[data-article-image]').getAttribute('aria-label'),copy[language].zoom);
    assert.equal(d.querySelector('figure figcaption').textContent,'Photo credit');
    assert.equal(d.querySelector('.overlay'),null);
    assert.ok(!d.body.textContent.includes('Table of contents'));
    dom.window.close();
  });
}
test('same-day editorial update preserves both distinct timestamps',()=>{
  const data={...record,changeDate:'2025-10-11T09:00:00Z'};
  const dom=new JSDOM(renderToStaticMarkup(React.createElement(Post,{data,country:'home',postPageLink:'story'})));
  const d=dom.window.document;
  assert.equal(d.querySelector('header time').dateTime,'2025-10-11T07:00:00.000Z');
  assert.equal(d.querySelector('.updated time').dateTime,'2025-10-11T09:00:00.000Z');
  dom.window.close();
});
test('different valid update date is shown, and absent photo caption leaves no empty caption',()=>{
  const dom=new JSDOM(renderToStaticMarkup(React.createElement(Post,{data:{...record,changeDate:'2025-10-12T07:00:00Z',imageUrl:['/hero.jpg']},country:'home',postPageLink:'story'})));
  assert.ok(dom.window.document.querySelector('.updated time'));
  assert.equal(dom.window.document.querySelector('figcaption'),null);
  dom.window.close();
});
test('spacing normalization preserves real text, heading hierarchy, image links and safe zoom controls',()=>{
  const html=render('<p>Keep this<br>line break.</p><p><br></p><p><br></p><h3 id="main">Section</h3><h4>Subsection</h4><p><img src="/photo.jpg" alt="Photo"></p><a href="/original"><img src="/linked.jpg"></a>',[],'uk');
  const dom=new JSDOM(html),d=dom.window.document;
  assert.equal(d.querySelector('p').innerHTML,'Keep this<br>line break.');
  assert.equal(d.querySelector('#main').tagName,'H2');
  assert.equal(d.querySelector('h3').textContent,'Subsection');
  assert.equal(d.querySelector('#main').previousElementSibling.textContent,'Keep thisline break.');
  assert.equal(d.querySelector('button').getAttribute('aria-label'),copy.uk.zoom);
  assert.equal(d.querySelector('a button'),null);
  assert.equal(d.querySelector('a img').getAttribute('src'),'/linked.jpg');
  dom.window.close();
});
test('reading estimate is based on words, not markup or formatting',()=>{
  const {readingMinutes}=load('src/components/Post/helpers/readingMinutes.ts');
  assert.equal(readingMinutes('<p>'+Array(221).fill('word').join(' ')+'</p>'),2);
  assert.equal(readingMinutes('<p>&nbsp;</p>'),1);
});
test('image viewer opens original image, closes with Escape/backdrop and restores focus and scrolling',()=>{
  const dom=new JSDOM('<div id="root"></div>',{url:'https://www.thewandered.com'});
  const old={window:global.window,document:global.document,act:global.IS_REACT_ACT_ENVIRONMENT,navigator:Object.getOwnPropertyDescriptor(global,'navigator')};
  global.window=dom.window; global.document=dom.window.document; global.IS_REACT_ACT_ENVIRONMENT=true;
  Object.defineProperty(global,'navigator',{configurable:true,value:dom.window.navigator});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');this.querySelector('button')?.focus();};
  dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const Viewer=component('src/components/Post/ArticleImageViewer.tsx',{'@/defaultData/editorialCopy':{editorialCopy:copy},'@/utils/trackTravelLink':{trackTravelLink:()=>{}}}, {document,window:dom.window,Element:dom.window.Element});
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.querySelector('#root'));
  try {
    React.act(()=>root.render(React.createElement(Viewer,{language:'pl'},React.createElement('figure',null,React.createElement('button',{'data-article-image':'/original.jpg',id:'open'},React.createElement('img',{alt:'Full photo'})),React.createElement('figcaption',null,'Credit')))));
    const button=document.querySelector('#open'); button.focus();
    document.body.style.overflow='auto'; React.act(()=>button.click());
    let dialog=document.querySelector('dialog');
    assert.ok(dialog.open); assert.equal(dialog.getAttribute('aria-label'),copy.pl.imageViewer);
    assert.equal(dialog.querySelector('img').src,'https://www.thewandered.com/original.jpg');
    assert.equal(dialog.querySelector('figcaption').textContent,'Credit');
    assert.equal(document.body.style.overflow,'hidden');
    React.act(()=>dialog.dispatchEvent(new dom.window.Event('cancel',{cancelable:true})));
    assert.equal(dialog.open,false); assert.equal(document.activeElement,button); assert.equal(document.body.style.overflow,'auto');
    React.act(()=>button.click()); React.act(()=>dialog.click()); assert.equal(dialog.open,false);
    for(const src of ['javascript:alert(1)','https://[']) { button.dataset.articleImage=src; React.act(()=>button.click()); assert.equal(dialog.open,false); }
  } finally {
    React.act(()=>root.unmount()); dom.window.close(); global.window=old.window; global.document=old.document; global.IS_REACT_ACT_ENVIRONMENT=old.act;
    if(old.navigator) Object.defineProperty(global,'navigator',old.navigator); else delete global.navigator;
  }
});

test('author avatar handles an image that failed before hydration and upgrades Cloudinary to HTTPS',async()=>{
  const dom=new JSDOM('<div id="root"></div>',{url:'https://www.thewandered.com'});
  const old={window:global.window,document:global.document,act:global.IS_REACT_ACT_ENVIRONMENT,navigator:Object.getOwnPropertyDescriptor(global,'navigator')};
  global.window=dom.window;global.document=dom.window.document;global.IS_REACT_ACT_ENVIRONMENT=true;
  Object.defineProperty(global,'navigator',{configurable:true,value:dom.window.navigator});
  const Author=component('src/components/Post/PostAuthor.tsx',{
    '@/defaultData/authorsCopy':{authorsCopy:{en:{editorBio:'Editor'}}},
    '@/lib/hooks':{useAppSelector:selector=>selector({allAuthors:{allAuthorsData:[]}})},
    '@/utils/authorIdentity':{authorProfile:()=>({url:'/authors#viacheslav'})},
    '@/defaultData/authorProfiles':{fallbackAuthors:[{name:'Viacheslav Nikitenko',image:'http://res.cloudinary.com/author.png',links:[]}],authorSocialLinks:()=>[]},
    'next/link':({children,...props})=>React.createElement('a',props,children),
  },{document});
  const element=React.createElement(Author,{name:'Viacheslav Nikitenko',country:'home'});
  const html=renderToStaticMarkup(element);
  assert.ok(html.includes('https://res.cloudinary.com/author.png'));
  document.querySelector('#root').innerHTML=html;
  const image=document.querySelector('.authorAvatar');
  Object.defineProperty(image,'complete',{value:true});
  const {hydrateRoot}=require('react-dom/client');let root;
  try {
    await React.act(async()=>{root=hydrateRoot(document.querySelector('#root'),element);});
    assert.equal(document.querySelector('.authorAvatar'),null);
    assert.equal(document.querySelector('.authorInitial').textContent,'V');
    assert.equal(document.querySelector('a').textContent,'Viacheslav Nikitenko');
  } finally {
    React.act(()=>root?.unmount());dom.window.close();global.window=old.window;global.document=old.document;global.IS_REACT_ACT_ENVIRONMENT=old.act;
    if(old.navigator)Object.defineProperty(global,'navigator',old.navigator);else delete global.navigator;
  }
});

const origin = 'https://www.thewandered.com';

for (const [path, stop, marker, label] of [
  ['/usa/richmond-to-chicago-road-trip', 'big-meadows', 'https://www.nps.gov/shen/planyourvisit/driving-skyline-drive.htm', 'Big Meadows'],
  ['/canada/48-hours-in-montreal-without-a-car', 'mount-royal', 'https://montreal.ca/en/places/kondiaronk-lookout', 'Mount Royal'],
]) {
  const article = origin + path;
  const forecast = '/travel-resources?stop=' + stop + '#global-weather';
  const markup = '<p>Visit <a href="' + marker + '">the stop</a>.</p>';
  const other = '<p><a href="https://example.org/info">More information</a></p>';

  test('one server-rendered forecast link after the right guide paragraph: ' + stop, () => {
    const renderGuide = html => render(html, [], 'en', article);
    const html = renderGuide(markup + other);
    const dom = new JSDOM(html, { url: article });
    const links = dom.window.document.querySelectorAll('p > a');
    assert.deepEqual(Array.from(links, a => a.getAttribute('href')), [marker, forecast, 'https://example.org/info']);
    assert.ok(links[1].textContent.includes(label));
    assert.equal(links[1].target, '');
    assert.equal(renderGuide(html), html);
    dom.window.close();

    const existing = markup + '<p><a href="' + origin + forecast + '">Editor’s link</a></p>';
    assert.equal(renderGuide(existing), existing);
    assert.equal(renderGuide(other), other);
    assert.equal(renderGuide(markup + markup), markup + markup);
    assert.equal(render(markup, [], 'en', origin + '/usa/other'), markup);
    assert.equal(render(markup, [], 'pl', article), markup);
  });

  test('guide and forecast clicks have matching IDs and no arbitrary URL parameters: ' + stop, () => {
    const dom = new JSDOM('<a><span>Forecast</span></a>', { url: article + '?extra=private' });
    const { window } = dom;
    const link = window.document.querySelector('a');
    const calls = [];
    const { trackTravelLink } = load('src/utils/trackTravelLink.ts', {
      window, Element: window.Element,
      require: id => {
        if (id === '@next/third-parties/google') return { sendGAEvent: (type, name, params) => calls.push([type, name, { ...params }]) };
        if (id === '@/utils/weatherGuides') return load('src/utils/weatherGuides.ts');
        if (id === '@/utils/flightGuides') return load('src/utils/flightGuides.ts');
        if (id === '@/utils/mapGuides') return load('src/utils/mapGuides.ts');
        return require(id);
      },
    });
    function click(href, button = 0, defaultPrevented = false) {
      link.href = href;
      trackTravelLink({ target: link.firstChild, type: button ? 'auxclick' : 'click', button, defaultPrevented });
    }
    click('/travel-resources#global-weather');
    click('https://example.org' + forecast);
    click(forecast.replace('stop=', 'extra=private&stop='));
    click(forecast, 2);
    click(forecast, 0, true);
    click(forecast);
    const common = { tool: 'weather', guide_path: path, stop_id: stop };
    assert.deepEqual(calls, [['event', 'article_to_tool', { ...common, action: 'guide', link_url: origin + forecast }]]);
    window.history.replaceState({}, '', '/global-weather?stop=' + stop);
    click(path);
    assert.deepEqual(calls.pop(), ['event', 'tool_to_guide', { ...common, action: window.location.hostname, link_url: article }]);
    window.history.replaceState({}, '', forecast);
    click(path, 1);
    click(marker);
    assert.deepEqual(calls.slice(1), [
      ['event', 'tool_to_guide', { ...common, action: window.location.hostname, link_url: article }],
      ['event', 'tool_source_click', { tool: 'weather', action: new URL(marker).hostname }],
    ]);
    dom.window.close();
  });
}

for (const [path, airport, marker] of [
  ['/usa/public-transport-in-new-york-city-2027', 'JFK', 'https://www.jfkairport.com/alerts-advisories/terminal-6-opening'],
  ['/canada/48-hours-in-montreal-without-a-car', 'YUL', 'https://www.stm.info/en/fares-pricing/747-yul-airport-centre-ville'],
]) {
  test('server-rendered airport link belongs to one unambiguous article paragraph: ' + airport, () => {
    const article = origin + path;
    const target = '/travel-resources?airport=' + airport + '#live-flights-map';
    const anchor = '<a href="' + marker + '">Airport transfer</a>';
    const paragraph = '<p>' + anchor + (airport === 'YUL' ? ' and ' + anchor : '') + '.</p>';
    const next = '<p>Next paragraph</p>';
    const renderGuide = html => render(html, [], 'en', article);
    const html = renderGuide(paragraph + next);
    const dom = new JSDOM(html, { url: article });
    const d = dom.window.document;
    const link = d.querySelector('p:nth-child(2) > a');
    assert.equal(link.getAttribute('href'), target);
    assert.ok(link.textContent.includes(airport));
    assert.equal(link.target, '');
    assert.equal(d.querySelectorAll('a[href*="live-flights-map"]').length, 1);
    assert.equal(d.body.firstElementChild.outerHTML, paragraph);
    assert.equal(d.body.lastElementChild.outerHTML, next);
    dom.window.close();

    assert.equal(renderGuide(html), html);
    const existing = paragraph + '<p><a href="' + origin + target + '">Editorial link</a></p>';
    assert.equal(renderGuide(existing), existing);
    for (const input of [next, paragraph + paragraph, '<div>' + paragraph + '</div>']) {
      assert.equal(renderGuide(input), input);
    }
    assert.equal(render(paragraph, [], 'en', origin + '/usa/other'), paragraph);
    assert.equal(render(paragraph, [], 'uk', article), paragraph);
  });
}

test('only matching article and airport pairs produce a flight guide click', () => {
  const dom = new JSDOM('<a><span>Check flights</span></a>', { url: origin });
  const { window } = dom;
  const link = window.document.querySelector('a');
  const calls = [];
  const { trackTravelLink } = load('src/utils/trackTravelLink.ts', {
    window, Element: window.Element,
    require(id) {
      if (id === '@next/third-parties/google') return { sendGAEvent: (type, name, fields) => calls.push([type, name, { ...fields }]) };
      if (id === '@/utils/weatherGuides') return load('src/utils/weatherGuides.ts');
      if (id === '@/utils/flightGuides') return load('src/utils/flightGuides.ts');
      if (id === '@/utils/mapGuides') return load('src/utils/mapGuides.ts');
      throw new Error(id);
    },
  });
  for (const [path, code] of [
    ['/usa/public-transport-in-new-york-city-2027', 'JFK'],
    ['/canada/48-hours-in-montreal-without-a-car', 'YUL'],
  ]) {
    const href = '/travel-resources?airport=' + code + '#live-flights-map';
    const click = (url, button = 0, defaultPrevented = false) => {
      link.href = url;
      trackTravelLink({ target: link.firstChild, type: button ? 'auxclick' : 'click', button, defaultPrevented });
    };
    window.history.replaceState({}, '', '/usa/other');
    click(href);
    window.history.replaceState({}, '', path + '?extra=private');
    click('https://example.org' + href);
    click('/travel-resources#live-flights-map');
    click(href.replace('airport=', 'extra=private&airport='));
    click(href.replace(code, code === 'JFK' ? 'YUL' : 'JFK'));
    click(href, 2);
    click(href, 0, true);
    link.setAttribute('download', '');
    click(href);
    link.removeAttribute('download');
    click(href, code === 'YUL' ? 1 : 0);
    assert.deepEqual(calls.splice(0), [['event', 'article_to_tool', {
      tool: 'flights', action: 'guide', guide_path: path, airport_code: code, link_url: origin + href,
    }]]);
  }
  dom.window.close();
});

test('flight link tracking keeps clicks native and omits full outbound URLs', () => {
  const calls = [];
  const { flightSource } = load('src/utils/trackFlights.ts', {
    require(id) {
      assert.equal(id, '@next/third-parties/google');
      return { sendGAEvent: (type, name, fields) => calls.push([type, name, { ...fields }]) };
    },
  });
  const { onClick, onAuxClick } = flightSource('departures', { airport_code: 'JFK' });
  const click = { currentTarget: new URL('https://www.flightstats.com/example?private=1'), button: 0, type: 'click' };
  onClick({ ...click, defaultPrevented: true });
  onAuxClick({ ...click, type: 'auxclick', button: 2 });
  onClick(click);
  onAuxClick({ ...click, type: 'auxclick', button: 1 });
  const expected = ['event', 'tool_source_click', {
    tool: 'flights', action: 'departures', airport_code: 'JFK', provider: 'www.flightstats.com',
  }];
  assert.deepEqual(calls, [expected, expected]);
});
