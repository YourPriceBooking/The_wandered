// Build-time GeoNames cache. Offline builds can pre-populate .weather-data with both TSV files.
const fs = require('node:fs');
const path = require('node:path');
const { isUtf8 } = require('node:buffer');
const { setTimeout: delay } = require('node:timers/promises');
const { unzipSync } = require('fflate');

const dir = path.resolve('.weather-data');
const maxAge = 30 * 24 * 60 * 60 * 1000;
const MiB = 1024 * 1024;
const cities = 'cities500.txt';
const regions = 'admin1CodesASCII.txt';
const limits = { [cities]: 100 * MiB, [regions]: 2 * MiB };

function validate(name, data) {
  if (!data?.length || data.length > limits[name] || !isUtf8(data)) {
    throw new Error(`Missing, oversized or invalid UTF-8: ${name}`);
  }
  const city = name === cities;
  let count = 0;
  for (let start = 0; start < data.length; count++) {
    const end = data.indexOf(10, start);
    const fields = data.toString('utf8', start, end < 0 ? data.length : end).split('\t');
    const valid = city
      ? fields.length === 19 && /^\d+$/.test(fields[0]) && fields[4] && fields[5] &&
        Math.abs(Number(fields[4])) <= 90 && Math.abs(Number(fields[5])) <= 180 && /^[A-Z]{2}$/.test(fields[8])
      : fields.length === 4 && /^[A-Z]{2}\..+/.test(fields[0]) && /^\d+\r?$/.test(fields[3]);
    if (!valid || !fields[1]) throw new Error(`Invalid ${name} row ${count + 1}`);
    start = end < 0 ? data.length : end + 1;
  }
  // The two global exports have roughly 238k and 3.8k records respectively.
  if (count < (city ? 150000 : 2500)) throw new Error(`Incomplete ${name}: ${count} rows`);
}

function cacheAge() {
  let oldest = 0;
  for (const name of [regions, cities]) {
    const file = path.join(dir, name);
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > limits[name]) return null;
    validate(name, fs.readFileSync(file));
    oldest = Math.max(oldest, Date.now() - stat.mtimeMs);
  }
  return oldest;
}

async function download(name, max) {
  const response = await fetch(`https://download.geonames.org/export/dump/${name}`, {
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel();
    throw new Error(`${name}: HTTP ${response.status}, empty or oversized response`);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw new Error(`${name} exceeds download limit`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function refresh() {
  const admin = await download(regions, limits[regions]);
  validate(regions, admin);
  const zip = await download('cities500.zip', 40 * MiB);
  const files = unzipSync(zip, {
    filter: entry => entry.name === cities && entry.originalSize > 0 && entry.originalSize <= limits[cities],
  });
  if (!files[cities]) throw new Error(`Missing or oversized ${cities} in GeoNames archive`);
  const rows = Buffer.from(files[cities].buffer, files[cities].byteOffset, files[cities].length);
  validate(cities, rows);

  // Keep the old pair untouched until both downloads and both writes succeed.
  const stage = fs.mkdtempSync(path.join(dir, 'pending-'));
  try {
    fs.writeFileSync(path.join(stage, regions), admin);
    fs.writeFileSync(path.join(stage, cities), rows);
    for (const name of [regions, cities]) fs.renameSync(path.join(stage, name), path.join(dir, name));
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

async function main() {
  fs.mkdirSync(dir, { recursive: true });
  let age = null;
  try {
    age = cacheAge();
  } catch (error) {
    console.warn('[weather] Invalid GeoNames cache:', error.message);
  }
  if (age !== null && age < maxAge && !process.argv.includes('--refresh')) return;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await refresh();
      console.log('[weather] Updated GeoNames cities and regions.');
      return;
    } catch (error) {
      console.warn(`[weather] GeoNames attempt ${attempt}/2: ${error.message}`);
      if (attempt === 1) await delay(1000);
    }
  }
  if (age !== null) return console.warn('[weather] Refresh failed. Using the previously validated GeoNames cache.');
  throw new Error(`No usable GeoNames data. Check network access to download.geonames.org or place ${cities} and ${regions} in ${dir}.`);
}

main().catch(error => {
  console.error('[weather]', error.message);
  process.exitCode = 1;
});
