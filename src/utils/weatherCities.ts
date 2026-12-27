import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { mapGuides } from '@/utils/mapGuides';
import { stops } from '@/utils/weather';

export type Place = {
  id: string;
  name: string;
  region: string;
  country: string;
  code: string;
  timezone: string;
  lat: number;
  lon: number;
};

const cityId = /^[1-9]\d{0,11}$/;
// GeoNames uses numeric province IDs for Canada, but postal codes for US states.
const caCodes: Record<string, string> = {
  '01': 'ab', '02': 'bc', '03': 'mb', '04': 'nb', '05': 'nl', '07': 'ns',
  '08': 'on', '09': 'pe', '10': 'qc', '11': 'sk', '12': 'yt', '13': 'nt', '14': 'nu',
};

type Index = {
  regions: Map<string, string>;
  data: Buffer;
  ids: Map<number, number>;
  prefixes: Map<string, number[]>;
};

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[.'’]/g, '').replace(/[-\s]+/g, ' ').trim();
}

// Stream GeoNames once. Each prefix points to the same compact record as
// the ID index. Commas mark the start and end of every normalized alias.
async function buildIndex(): Promise<Index> {
  const dir = join(process.cwd(), '.weather-data');
  const admin = await readFile(join(dir, 'admin1CodesASCII.txt'), 'utf8');
  const regions = new Map<string, string>();
  for (const line of admin.split('\n')) {
    const [key, name] = line.split('\t');
    if (key && name) regions.set(key, name);
  }
  const ids = new Map<number, number>();
  const prefixes = new Map<string, number[]>();
  const chunks: Buffer[] = [];
  let offset = 0;
  let pending = '';
  const input = createReadStream(join(dir, 'cities500.txt'), { encoding: 'utf8' });
  for await (const chunk of input) {
    const lines = (pending + chunk).split('\n');
    pending = lines.pop() || '';
    pack(lines);
  }
  if (pending) pack([pending]);
  return { data: Buffer.concat(chunks), regions, ids, prefixes };

  function pack(lines: string[]) {
    const records: string[] = [];
    for (const line of lines) {
      const f = line.split('\t'); // GeoNames dump columns, zero-based.
      const id = Number(f[0]);
      if (!cityId.test(f[0]) || !f[1] || !f[17] || ids.has(id)) continue;
      const aliases = normalize(f[1] + ',' + (f[2] === f[1] ? '' : f[2] + ',') + f[3]);
      const record = [f[14], f[0], f[1], f[4], f[5], f[8], f[10], f[17], ',' + aliases + ',\n'].join('\t');
      ids.set(id, offset);
      for (const alias of aliases.split(',')) {
        if (!alias) continue;
        const key = alias.slice(0, 2);
        const bucket = prefixes.get(key);
        if (!bucket) prefixes.set(key, [offset]);
        else if (bucket[bucket.length - 1] !== offset) bucket.push(offset);
      }
      offset += Buffer.byteLength(record);
      records.push(record);
    }
    chunks.push(Buffer.from(records.join('')));
  }
}

let index: Promise<Index> | undefined;
function getIndex() {
  return index ??= buildIndex().catch(error => {
    index = undefined;
    throw error;
  });
}

const countries = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const zones = new Map<string, boolean>();

function validZone(timezone: string) {
  if (!zones.has(timezone)) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: timezone });
      zones.set(timezone, true);
    } catch {
      zones.set(timezone, false);
    }
  }
  return zones.get(timezone);
}

function place(index: Index, offset: number, filters: string[] = []): Place | null {
  const { data, regions } = index;
  const fields = data.toString('utf8', offset, data.indexOf(10, offset)).split('\t');
  const [, id, name, latitude, longitude, code, admin, timezone] = fields;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!latitude.trim() || !longitude.trim() || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
    || !timezone || !validZone(timezone) || !/^[A-Z]{2}$/.test(code)) return null;
  const country = countries.of(code);
  if (!country) return null;
  const region = regions.get(code + '.' + admin) || '';
  if (filters.length) {
    const areas = [region, country, code, admin].map(normalize);
    if (code === 'US') areas.push('usa');
    if (code === 'GB') areas.push('uk');
    if (code === 'CA') areas.push(caCodes[admin]);
    if (filters.some(filter => filter && !areas.includes(filter))) return null;
  }
  return { id, name, region, country, code, timezone, lat, lon };
}

export async function findCity(id: string): Promise<Place | null> {
  if (!cityId.test(id)) return null;
  const index = await getIndex();
  const offset = index.ids.get(Number(id));
  return offset === undefined ? null : place(index, offset);
}

export async function searchCities(text: string): Promise<Place[]> {
  const [query, ...filters] = text.split(',').map(normalize);
  if (!query) return [];
  const index = await getIndex();
  const { data, prefixes } = index;
  const results: { offset: number; exact: boolean; score: number }[] = [];
  const exact = Buffer.from(',' + query + ',');
  const prefix = Array.from(query).length === 1 ? exact : Buffer.from(',' + query);
  for (const offset of prefixes.get(query.slice(0, 2)) ?? []) {
    const record = data.subarray(offset, data.indexOf(10, offset));
    if (!record.includes(prefix)) continue;
    const population = Number(record.toString('ascii', 0, record.indexOf(9))) || 0;
    const match = record.indexOf(exact);
    // Favor a main name over exact aliases within an order of magnitude
    // (Cancún vs. Changchun), while retaining Roma → Rome for large cities.
    const primary = match !== -1 && match === record.lastIndexOf(9) + 1;
    results.push({ offset, exact: match !== -1, score: primary ? population * 10 : population });
  }
  results.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score);
  const places: Place[] = [];
  for (const { offset } of results) {
    const city = place(index, offset, filters);
    if (city) places.push(city);
    if (places.length === 8) break;
  }
  return places;
}

// Forecast pages and the weather API must resolve the same place for a map link.
export async function forecastPlace(id: string) {
  return stops.find(stop => stop.id === id) ?? mapGuides.find(guide => guide.place.id === id)?.place ?? findCity(id);
}

// A reader can disambiguate suggestions in the city picker. An automatic article
// link needs an exact name and a clear winner, or an explicit region in the title.
export async function guideCity(query: string): Promise<Place | null> {
  const name = normalize(query.split(',')[0]);
  const matches = (await searchCities(query)).filter(p => normalize(p.name) === name);
  if (!matches.length) return null;
  if (matches.length === 1 && query.includes(',')) return matches[0];
  const { data, ids } = await getIndex();
  const population = (city: Place) => {
    const offset = ids.get(Number(city.id))!;
    return Number(data.toString('ascii', offset, data.indexOf(9, offset))) || 0;
  };
  const top = population(matches[0]);
  if (top < 25000 || matches.slice(1).some(city => population(city) * 5 > top)) return null;
  return matches[0];
}
