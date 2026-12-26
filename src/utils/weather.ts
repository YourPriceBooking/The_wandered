import type { Place } from '@/utils/weatherCities';

// Keep the quick destinations available without building the worldwide index
// on a dashboard visit. City IDs and coordinates come from GeoNames cities500.
export const defaultCity: Place = {
  id: '5128581', name: 'New York City', region: 'New York', country: 'United States',
  code: 'US', timezone: 'America/New_York', lat: 40.71427, lon: -74.00597,
};

export const stops: Place[] = [
  defaultCity,
  { id: '1850147', name: 'Tokyo', region: 'Tokyo', country: 'Japan', code: 'JP', timezone: 'Asia/Tokyo', lat: 35.6895, lon: 139.69171 },
  { id: 'big-meadows', name: 'Big Meadows', region: 'Shenandoah, Virginia', country: 'United States', code: 'US', timezone: 'America/New_York', lat: 38.5177, lon: -78.4367 },
  { id: 'mount-royal', name: 'Kondiaronk Lookout', region: 'Montréal, Quebec', country: 'Canada', code: 'CA', timezone: 'America/Toronto', lat: 45.5034, lon: -73.587 },
];

export function windyLinks(place: Place, metric: boolean) {
  const lat = place.lat.toFixed(4);
  const lon = place.lon.toFixed(4);
  const query = new URLSearchParams({
    type: 'map', location: 'coordinates', lat, lon, zoom: '7',
    overlay: 'temp', product: 'ecmwf', level: 'surface',
    metricTemp: metric ? '°C' : '°F', metricWind: metric ? 'km/h' : 'mph',
    metricRain: metric ? 'mm' : 'in',
  });
  return {
    embed: 'https://embed.windy.com/embed.html?' + query.toString(),
    full: 'https://www.windy.com/?temp,' + lat + ',' + lon + ',7',
  };
}

export function conditions(symbol: string) {
  const code = symbol.split('_')[0].replace(/^lights(sleet|snow)/, 'light$1');
  if (!code) return '';
  const parts = code.replace(/(light|heavy|partly|clear|fair|sky|rain|snow|sleet|showers|and|thunder)/g, ' $1 ').trim().replace(/ +/g, ' ');
  return parts[0].toUpperCase() + parts.slice(1);
}

export type Hour = {
  time: string;
  temp: number;
  wind: number | null;
  amount: number | null;
  period: 1 | 6 | null;
  symbol: string;
};
export type Forecast = { updated: string; hours: Hour[] };
export type LocalHour = Hour & { clock: string; hour: number };
export type Day = { key: string; date: string; weekday: string; hours: LocalHour[] };

export function forecastDays(hours: Hour[], timeZone: string, now: number): Day[] {
  // Both the calendar day and the clock belong to the destination. Keep the
  // UTC instant as the option key so the repeated hour in fall stays distinct.
  const calendar = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const localTime = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  const clock = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
  const zoned = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' });
  const date = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' });
  const days: Day[] = [];
  for (const sample of hours) {
    const timestamp = Date.parse(sample.time);
    if (!Number.isFinite(timestamp) || timestamp < now) continue;
    const key = calendar.format(timestamp);
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      if (days.length === 7) break;
      day = { key, date: date.format(timestamp), weekday: weekday.format(timestamp), hours: [] };
      days.push(day);
    }
    const label = clock.format(timestamp);
    const repeated = day.hours.find(h => h.clock === label);
    if (repeated) repeated.clock = zoned.format(Date.parse(repeated.time));
    day.hours.push({ ...sample, clock: repeated ? zoned.format(timestamp) : label, hour: Number(localTime.format(timestamp).slice(0, 2)) });
  }
  return days;
}

export function defaultTimes(hours: LocalHour[]): [number, number] {
  function closest(target: number, start: number, end: number) {
    let best = start;
    for (let i = start + 1; i <= end; i++) {
      if (Math.abs(hours[i].hour - target) < Math.abs(hours[best].hour - target)) best = i;
    }
    return best;
  }
  const a = closest(9, 0, hours.length - 2);
  return [a, closest(14, a + 1, hours.length - 1)];
}

export function amountLabel(mm: number | null, metric: boolean) {
  if (mm === null) return '—';
  if (metric) return (mm > 0 && mm < 0.1 ? '<0.1' : mm.toFixed(1)) + ' mm';
  return (mm > 0 && mm < 0.254 ? '<0.01' : (mm / 25.4).toFixed(2)) + ' in';
}

export function drierTime(a: LocalHour, b: LocalHour, metric: boolean) {
  if (!a.period || a.period !== b.period || a.amount === null || b.amount === null) return null;
  if (amountLabel(a.amount, metric) === amountLabel(b.amount, metric)) return null;
  return a.amount < b.amount ? a : b;
}
