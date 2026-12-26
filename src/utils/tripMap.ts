import type { Airport } from '@/utils/airports';
import type { Place } from '@/utils/weatherCities';

type Point = Pick<Place, 'lat' | 'lon'>;
const radians = Math.PI / 180;
const radiusKm = 6371.0088;

// Resolve B along the local up, north and east axes at A on a unit sphere.
// atan2 remains stable for both tiny distances and nearly opposite points.
function arc(a: Point, b: Point) {
  const lat = a.lat * radians;
  const dest = b.lat * radians;
  const delta = (b.lon - a.lon) * radians;
  const x = Math.cos(dest) * Math.cos(delta);
  const east = Math.cos(dest) * Math.sin(delta);
  const north = Math.cos(lat) * Math.sin(dest) - Math.sin(lat) * x;
  const up = Math.sin(lat) * Math.sin(dest) + Math.cos(lat) * x;
  const length = Math.hypot(north, east);
  return { angle: Math.atan2(length, up), length, north, east };
}

export function distanceKm(a: Point, b: Point) {
  return arc(a, b).angle * radiusKm;
}

export function routePoints(a: Point, b: Point): [number, number][] {
  const { angle, length, north, east } = arc(a, b);
  // Exactly antipodal points have many shortest paths. Choose due east.
  const n = length < 1e-12 ? 0 : north / length;
  const e = length < 1e-12 ? 1 : east / length;
  const lat = a.lat * radians;
  const steps = Math.max(1, Math.ceil(angle / radians));
  const points: [number, number][] = [[a.lat, a.lon]];
  function add(latitude: number, longitude: number) {
    // Keep adjacent points in the same copy of the map across the date line.
    const last = points[points.length - 1][1];
    points.push([latitude, longitude + 360 * Math.round((last - longitude) / 360)]);
  }
  for (let i = 1; i < steps; i++) {
    const t = angle * i / steps;
    const x = Math.cos(lat) * Math.cos(t) - Math.sin(lat) * n * Math.sin(t);
    const y = e * Math.sin(t);
    const z = Math.sin(lat) * Math.cos(t) + Math.cos(lat) * n * Math.sin(t);
    add(Math.atan2(z, Math.hypot(x, y)) / radians, a.lon + Math.atan2(y, x) / radians);
  }
  add(b.lat, b.lon);
  return points;
}

export function nearbyAirports(city: Place, airports: Airport[]) {
  // OurAirports ranks 0/1/2 mean large/medium/small. Prefer major airports
  // and fall back to regional ones where the directory has no large option.
  const nearby = airports.filter(airport => airport.rank <= 1)
    .map(airport => ({ airport, km: distanceKm(city, airport) }))
    .filter(item => item.km <= 100);
  const major = nearby.filter(item => item.airport.rank === 0);
  return (major.length ? major : nearby).sort((a, b) => a.km - b.km).slice(0, 3);
}

// Compare local calendars at the same instant, including date-line changes
// and fractional UTC offsets. Return signed minutes (B ahead of A).
export function timeDifference(a: string, b: string, now: number) {
  function local(timeZone: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    }).formatToParts(now);
    const p = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  return (local(b) - local(a)) / 60000;
}
