import airportRows from '../../public/data/airports-v1.json';
import { airportIndex } from '@/utils/airports';
import { nearbyAirports } from '@/utils/tripMap';
import type { Place } from '@/utils/weatherCities';

// Only the selected airport and nearby options go into the initial HTML.
const airports = airportIndex(airportRows);

export function airportFromQuery(value?: string | string[]) {
  if (typeof value !== 'string' || !/^[a-z]{3}$/i.test(value)) return null;
  const code = value.toUpperCase();
  return airports.find(entry => entry.code === code) ?? null;
}

export function airportsNear(place: Place) {
  return nearbyAirports(place, airports).map(item => item.airport);
}

// Keep the same 100 km radius and airport priority as the interactive map.
export function guideAirports(place: Place) {
  return nearbyAirports(place, airports).map(({ airport: { code, name, country }, km }) =>
    ({ code, name, country, km: Math.round(km) }));
}
