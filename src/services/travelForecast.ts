import type { Forecast, Hour } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';

type Period = { details?: { precipitation_amount?: number }; summary?: { symbol_code?: string } };
type Sample = {
  time: string;
  data?: {
    instant?: { details?: { air_temperature?: number; wind_speed?: number } };
    next_1_hours?: Period;
    next_6_hours?: Period;
  };
};
type MetResponse = { properties?: { meta?: { updated_at?: string }; timeseries?: Sample[] } };

const HOUR = 3600000;
export function parseForecast(result: MetResponse, now: number): Forecast {
  const updated = result.properties?.meta?.updated_at;
  const rows = result.properties?.timeseries;
  if (!updated || !Number.isFinite(Date.parse(updated)) || Date.parse(updated) < now - 12 * HOUR ||
      Date.parse(updated) > now + HOUR || !Array.isArray(rows)) throw new Error('Forecast unavailable');
  const hours: Hour[] = [];
  for (const { time, data } of rows) {
    const instant = data?.instant?.details;
    const temp = instant?.air_temperature;
    if (!Number.isFinite(Date.parse(time)) || typeof temp !== 'number' || !Number.isFinite(temp)) continue;
    const period = data?.next_1_hours ?? data?.next_6_hours;
    const mm = period?.details?.precipitation_amount;
    const wind = instant?.wind_speed;
    hours.push({
      time, temp,
      wind: typeof wind === 'number' && Number.isFinite(wind) && wind >= 0 ? wind : null,
      amount: typeof mm === 'number' && Number.isFinite(mm) && mm >= 0 ? mm : null,
      period: data?.next_1_hours ? 1 : data?.next_6_hours ? 6 : null,
      symbol: period?.summary?.symbol_code ?? '',
    });
  }
  if (!hours.some(h => Date.parse(h.time) >= now)) throw new Error('No upcoming hours');
  return { updated, hours };
}

type Cached = { value: Forecast; after: number; modified: string | null };

// One cache per Node process, shared by all readers. Never send names or
// visitor addresses to MET. Keys are coordinates verified by the local index.
export function createForecastService(request: typeof fetch, clock = Date.now) {
  const cache = new Map<string, Cached>();
  const pending = new Map<string, Promise<Forecast>>();
  const backoff = new Map<string, number>();
  let calls: number[] = [];
  let pauseUntil = 0;

  async function load(key: string, previous?: Cached) {
    const headers: Record<string, string> = { 'User-Agent': 'TheWandered/1.0 (https://www.thewandered.com/)' };
    if (previous?.modified) headers['If-Modified-Since'] = previous.modified;
    const response = await request('https://api.met.no/weatherapi/locationforecast/2.0/compact?' + key, {
      headers, signal: AbortSignal.timeout(8500), cache: 'no-store',
    });
    const now = clock();
    if (response.status === 429 || response.status === 403) {
      pauseUntil = now + 60000;
    }
    if (!response.ok && !(response.status === 304 && previous)) throw new Error('Weather service unavailable');
    const value = response.status === 304 && previous ? previous.value : parseForecast(await response.json(), now);
    const expires = Date.parse(response.headers.get('expires') || '');
    cache.set(key, {
      value, after: Math.max(now + 3 * HOUR, expires || 0),
      modified: response.headers.get('last-modified') ?? (response.status === 304 ? previous?.modified ?? null : null),
    });
    return value;
  }

  return async function forecast(place: Pick<Place, 'lat' | 'lon'>) {
    const coord = (n: number) => Math.trunc(n * 10000) / 10000;
    const key = 'lat=' + coord(place.lat) + '&lon=' + coord(place.lon);
    const now = clock();
    const old = cache.get(key);
    if (old && now < old.after) return old.value;
    const current = pending.get(key);
    if (current) return current;
    calls = calls.filter(at => at > now - 1000);
    if (now < pauseUntil || now < (backoff.get(key) || 0) || calls.length >= 6 || pending.size >= 12)
      throw new Error('Try again later');
    if (cache.size + pending.size >= 2000) {
      cache.forEach((item, id) => { if (item.after <= now) cache.delete(id); });
      if (cache.size + pending.size >= 2000) throw new Error('Cache busy');
    }
    backoff.forEach((until, id) => { if (until <= now) backoff.delete(id); });
    calls.push(now);
    const entry = load(key, old).catch(error => {
      backoff.set(key, clock() + 30000);
      throw error;
    }).finally(() => pending.delete(key));
    pending.set(key, entry);
    return entry;
  };
}

export const getTravelForecast = createForecastService((url, options) => fetch(url, options));
