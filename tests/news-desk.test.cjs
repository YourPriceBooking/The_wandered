const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { readPublished, dashboard, edit, runDesk, validateCopy } = require('../src/services/newsDesk.js');
const copy = require('./fixtures/news-copy.cjs');
const now = new Date('2026-12-27T13:00:00Z');
const fresh = { publisher: 'pit', title: 'New nonstop service to Sample Bay starts in May', date: '2026-12-26',
  url: 'https://blueskypit.com/season/', category: 'Flights', checkedAt: now.toISOString() };
const ready = async () => ({ copy, reason: '' });

async function feed(dir, items = [fresh], date = now) {
  await fs.writeFile(path.join(dir, 'verified.json'), JSON.stringify({ version: 1, generatedAt: date.toISOString(), items }));
}

async function setup(t, items) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'news-desk-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await feed(dir, items);
  process.env.TRAVEL_NEWS_ADMIN_KEY = 'a'.repeat(40);
  process.env.TRAVEL_NEWS_OPENAI_KEY = 'fixture-private';
  process.env.TRAVEL_NEWS_MODEL = 'fixture';
  const view = () => dashboard(dir, now);
  const change = async command => edit({ revision: (await view()).revision, ...command }, dir, now);
  return { dir, view, change, run: writer => runDesk(writer, dir, () => now) };
}

test('manual is inert, only trusted notices are eligible, and withdrawal survives subsequent scans', async t => {
  const { dir, view, change, run } = await setup(t, [fresh, fresh,
    { ...fresh, title: 'Untrusted', url: 'https://example.org/untrusted' },
    { ...fresh, title: 'Retained', checkedAt: '2026-12-27T12:55:00Z', url: fresh.url + 'old' },
    { ...fresh, title: 'Syndication', publisher: 'downeaster',
      url: 'https://www.nnepra.com/amtrak-downeaster-celebrates-25-years-of-service/' }]);
  let calls = 0;
  await run(async () => { calls++; });
  const d = await view();
  assert.equal(d.mode, 'manual');
  assert.equal(d.notices.length, 1);
  const id = d.notices[0].id;
  await change({ action: 'create', id });
  await assert.rejects(change({ action: 'publish', id }), /Save/);
  await change({ action: 'save', id, copy: { ...copy, source: 'override', status: 'published' } });
  assert.deepEqual(await readPublished(dir, now), []);
  await change({ action: 'publish', id });
  const [entry] = await readPublished(dir, now);
  assert.equal(entry.story.published, '2026-12-27');
  assert.equal(entry.story.through, '2027-01-08');
  assert.equal(entry.story.source.href, fresh.url);
  assert.equal(entry.story.links[0].href, '/live-flights-map');
  assert.equal(entry.story.aiDrafted, false);
  assert.equal(entry.story.autoPublished, false);
  await assert.rejects(change({ action: 'save', id, copy }), /Withdraw/);
  await change({ action: 'withdraw', id });
  await change({ action: 'mode', mode: 'auto' });
  await run(async () => { calls++; });
  assert.equal(calls, 0);
  assert.equal((await view()).items[0].status, 'withdrawn');
  assert.deepEqual(await readPublished(dir, now), []);
});

test('auto mode publishes once and exposes neither evidence nor protected state', async t => {
  const { dir, view, change, run } = await setup(t);
  await change({ action: 'mode', mode: 'auto' });
  await run(ready);
  await run(ready);
  const d = await view();
  assert.equal(d.items.length, 1);
  assert.equal(d.events[0].action, 'auto publish');
  assert.equal((await readPublished(dir, now))[0].story.autoPublished, true);
  assert.equal((await readPublished(dir, now))[0].story.aiDrafted, true);
  assert.doesNotMatch(JSON.stringify(await readPublished(dir, now)), /fixture-private|attempt|reason|checkedAt|revision/);
  assert.equal((await readPublished(dir, new Date('2027-03-01'))).length, 1);
  const file = path.join(dir, 'desk.json');
  const state = JSON.parse(await fs.readFile(file));
  state.items[0].notice.href = 'https://example.org/wrong/';
  await fs.writeFile(file, JSON.stringify(state));
  assert.deepEqual(await readPublished(dir, now), []);
});

test('publication requires explicit success, active auto mode, the same scan and an untouched reservation', async t => {
  for (const scenario of ['held', 'rejected', 'manual', 'draft', 'withdraw', 'changed', 'error', 'unknown', 'invalid']) {
    const { dir, change, run, view } = await setup(t);
    await change({ action: 'mode', mode: scenario === 'draft' ? 'draft' : 'auto' });
    await run(async () => {
      if (scenario === 'held') return { copy, reason: 'Conflicting dates' };
      if (scenario === 'rejected') return { copy: null, reason: '' };
      if (scenario === 'manual') await change({ action: 'mode', mode: 'manual' });
      if (scenario === 'withdraw') await change({ action: 'withdraw', id: (await view()).items[0].id });
      if (scenario === 'changed') await feed(dir, []);
      if (scenario === 'error') throw new Error('fixture-private');
      if (scenario === 'unknown') return { copy };
      if (scenario === 'invalid') return { copy: { ...copy, title: 'Bad' }, reason: '' };
      return ready();
    });
    assert.deepEqual(await readPublished(dir, now), [], scenario);
    const state = await view();
    assert.doesNotMatch(JSON.stringify(state), /fixture-private/);
    assert.equal(state.items[0].status, scenario === 'withdraw' ? 'withdrawn' : 'draft');
    if (scenario === 'changed') await assert.rejects(change({ action: 'publish', id: state.items[0].id }), /confirm/);
  }
});

test('no high-risk automatic stories, old notices or retries beyond five daily attempts', async t => {
  const notices = Array.from({ length: 8 }, (_, i) => ({ ...fresh, title: fresh.title + i, url: fresh.url + i }));
  const { run, view, change } = await setup(t, [
    { ...fresh, title: 'Storm warning' }, { ...fresh, title: 'Old', date: '2026-12-18', url: fresh.url + 'old' }, ...notices]);
  await change({ action: 'mode', mode: 'draft' });
  let calls = 0;
  const writer = async item => {
    calls++;
    assert.match(item.title, /May\d/);
    return ready();
  };
  for (let i = 0; i < 5; i++) await run(writer);
  assert.equal(calls, 5);
  assert.equal((await view()).items.length, 5);
  assert.equal((await view()).notices.length, 5);
});

test('stale revision, missing keys, malformed copy and concurrent writes fail closed', async t => {
  const { dir, view, change } = await setup(t);
  delete process.env.TRAVEL_NEWS_OPENAI_KEY;
  await assert.rejects(change({ action: 'mode', mode: 'auto' }), /Configure/);
  const id = (await view()).notices[0].id;
  const write = () => edit({ action: 'create', revision: 0, id }, dir, now);
  const result = await Promise.allSettled([write(), write()]);
  assert.equal(result.filter(r => r.status === 'fulfilled').length, 1);
  await assert.rejects(write(), { status: 409 });
  assert.equal((await view()).items.length, 1);
  for (const bad of [{ title: '<script>broken</script>' }, { description: 'https://example.org/' + 'a'.repeat(70) },
    { summary: 'too short' }, { sections: [copy.sections[0], copy.sections[0]] }]) {
    assert.throws(() => validateCopy({ ...copy, ...bad }));
  }
  await fs.writeFile(path.join(dir, 'desk.json'), 'broken JSON');
  await assert.rejects(change({ action: 'mode', mode: 'manual' }));
  assert.equal(await fs.readFile(path.join(dir, 'desk.json'), 'utf8'), 'broken JSON');
});


test('historical corrections require explicit review and never reset the publication date', async t => {
  const { dir, view, change } = await setup(t);
  const id = (await view()).notices[0].id;
  await change({ action: 'create', id });
  const title = Object.values(require('../src/defaultData/travelNewsSources.json'))[0].title;
  await change({ action: 'save', id, copy: { ...copy, title } });
  await assert.rejects(change({ action: 'publish', id }), /headline/);
  await change({ action: 'save', id, copy });
  await change({ action: 'publish', id });
  await change({ action: 'withdraw', id });
  await change({ action: 'save', id, copy });
  await assert.rejects(change({ action: 'discard', id }), /unpublished/);
  const later = new Date('2027-02-01');
  const command = { revision: (await view()).revision, action: 'publish', id };
  await assert.rejects(edit(command, dir, later), /scan/);
  await edit({ ...command, reviewed: true }, dir, later);
  const [entry] = await readPublished(dir, later);
  assert.equal(entry.story.published, '2026-12-27');
  assert.ok(entry.story.through < '2027-02-01');
});

test('a discarded draft stays out of the automatic queue, a corrected source can be considered', async t => {
  const { dir, view, run, change } = await setup(t);
  await change({ action: 'mode', mode: 'draft' });
  await run(ready);
  const { id } = (await view()).items[0];
  await change({ action: 'discard', id });
  await run(ready);
  assert.equal((await view()).items.length, 0);
  await feed(dir, [{ ...fresh, title: fresh.title + ' with a schedule change' }]);
  await run(ready);
  assert.notEqual((await view()).items[0].id, id);
});
