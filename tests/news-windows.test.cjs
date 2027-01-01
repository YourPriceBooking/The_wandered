'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const render=require('react-dom/server').renderToStaticMarkup;
const src=path.join(__dirname,'../src');
const load=p=>{
  const filename=path.join(src,p);
  const body=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,
    compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  const resolve=id=>id.endsWith('.scss') ? {windows:'windows'} :
    id==='@/utils/travelNews' ? load('utils/travelNews.ts') :
    id.startsWith('@/') ? require(path.join(src,id.slice(2))) : require(id);
  new Function('exports','require',body)(exports,resolve);
  return exports;
};
const {travelWindows}=load('services/travelWindows.ts');
const Windows=load('app/travel-news/TravelWindows.tsx').default;
const at=new Date('2026-12-31T15:00:00.000Z');
const row={ key:'evt_'+'a'.repeat(32),title:'Road closure',publisher:'nps',url:'https://www.nps.gov/yose/learn/news/road.htm',
  zone:'America/Los_Angeles',status:'active',startPrecision:'day',endPrecision:'day',
  startAt:'2026-12-30T08:00:00.000Z',endAt:'2027-01-02T08:00:00.000Z',checkedAt:at.toISOString()};
const cards=(rows,now=at)=>travelWindows({ version:1,generatedAt:at.toISOString(),active:rows },now);
test('v4.2 and invalid payloads leave archives intact',()=>{
  for(const old of [null,{}, {version:1,items:[]}, {version:1,active:[row]}]) assert.deepEqual(travelWindows(old,at),[]);
  assert.equal(render(React.createElement(Windows,{items:[]})),'');
});
test('active notices deduplicate; local date-only ranges use inclusive labels without invented hours',()=>{
  const items=cards([row,row]);
  assert.equal(items.length,1);
  assert.equal(items[0].range,'Dec 30, 2026 – Jan 1, 2027 · America/Los Angeles');
  assert.equal(items[0].status,'In effect');
  assert.match(render(React.createElement(Windows,{items})), /href="https:\/\/www.nps.gov\/yose/);
});
test('re-evaluate at display time; stale references become uncertain and disappear after 24h',()=>{
  assert.equal(cards([row],new Date(+at+8*3600000))[0].status,'Check with operator');
  assert.deepEqual(cards([row],new Date(+at+86400000)),[]);
  assert.deepEqual(cards([{...row,endAt:at.toISOString()}]),[]);
  assert.equal(cards([{...row,startAt:'2027-01-01T08:00:00.000Z'}])[0].status,'Upcoming');
});
test('malformed fields, swapped channel, external host, markup and invalid zone do not enter page',()=>{
  for(const change of [{zone:'America/Unknown'},{url:'https://bad.example/yose/'},{url:'javascript:alert(0)'},
    {title:'<img src=x>'},{status:'cancelled'},{publisher:'other'},{channel:'surfliner'},{endAt:null}])
    assert.deepEqual(cards([{...row,...change}]),[]);
  const surf={...row,channel:'surfliner',publisher:'amtrak',url:'https://www.pacificsurfliner.com/plan-your-trip/alerts/travel-advisories/'};
  assert.equal(cards([surf]).length,1);
});
test('both pages use a single edition, additional cards are accessible, SMRT annex is scoped',()=>{
  const items=cards(['a','b','c','d'].map(c=>({...row,key:'evt_'+c.repeat(32)})));
  assert.match(render(React.createElement(Windows,{items})),/Show 1 more/);
  for(const page of ['travel-news','travel-resources']) assert.match(fs.readFileSync(path.join(src,'app',page,'page.tsx'),'utf8'),/<TravelWindows items=\{active\}/);
  const ref=require('../src/defaultData/newsContextReferences.json').filter(x=>x.href.includes('968_Poster'));
  assert.equal(ref.length,1);assert.deepEqual(ref[0].publishers,['sgsmrt']);
});
test('the public ticker keeps distinct Service update documents, including allowlisted airline feeds',()=>{
  const {selectNotices}=load('services/officialNews.ts');
  const card=(publisher,url,date='2026-12-31')=>({publisher,url,date,title:'Service update',
    category:'Travel Alerts',checkedAt:at.toISOString()});
  const first=card('trimet','https://news.trimet.org/route-9/','2026-12-30');
  const second=card('trimet','https://news.trimet.org/route-10/');
  const delta=card('delta','https://www.delta.com/us/en/advisories/travel/new-update');
  const cathay=card('cathay','https://www.cathaypacific.com/cx/en_US/latest-news/travel/news-item.html');
  const items=[first,second,delta,cathay,first,card('delta',cathay.url),card('cathay',cathay.url+'?tracking=1')];
  const notices=edition=>selectNotices({version:1,items},edition,at).map(row=>row.href).sort();
  assert.deepEqual(notices([]),[first,second,delta,cathay].map(r=>r.url).sort());
  assert.deepEqual(notices([{title:first.title,source:{href:first.url},links:[]}]),[second,delta,cathay].map(r=>r.url).sort());
});
