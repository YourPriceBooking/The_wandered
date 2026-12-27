const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { collect } = require('./lib/collect-travel-news.cjs');

async function refresh(directory, run = collect) {
  const target = path.join(directory, 'verified.json');
  let previous = [];
  try {
    const data = JSON.parse(await fs.readFile(target, 'utf8'));
    if (data.version === 1 && Array.isArray(data.items)) previous = data.items;
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Travel News could not read the previous snapshot');
  }
  const result = await run({ previous });
  if (result.sources.every(source => source.error)) throw new Error('No source completed verification');
  await fs.mkdir(directory, { recursive: true });
  const temporary = target + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporary, JSON.stringify(result), { flag: 'wx' });
    await fs.rename(temporary, target);
  } finally { await fs.unlink(temporary).catch(() => undefined); }
  return result;
}

async function main() {
  const directory = process.env.TRAVEL_NEWS_DIRECTORY || path.join(process.cwd(), '.cache/travel-news');
  const watch = process.argv.includes('--watch');
  let retry = false;
  try {
    const result = await refresh(directory);
    console.log('Travel News', result.generatedAt, result.items.length, 'notices');
    for (const source of result.sources) {
      console.log(source.id, source.received, 'received,', source.verified, 'verified,',
        source.failures, 'unconfirmed', source.error || '');
      if (source.error) retry = true;
    }
    // An editorial failure must not invalidate a successfully refreshed official feed.
    try {
      const { runDesk } = require('../src/services/newsDesk.js');
      await runDesk((...args) => require('./lib/draft-travel-news.cjs').writeDraft(...args), directory);
    } catch {
      console.error('Travel News desk failed. Check the private store and writer configuration.');
      retry = true;
    }
  } catch (error) {
    console.error('Travel News refresh failed', error.message);
    if (!watch) process.exitCode = 1;
    retry = true;
  }
  // Schedule only after the last request has settled, even when an upstream is slow.
  if (watch) setTimeout(main, (retry ? 1 : 6) * 3600000);
}

if (require.main === module) {
  require('dotenv').config({ path: '.env.production' });
  main();
}
module.exports = { refresh };
