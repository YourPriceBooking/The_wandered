import { useEffect, useState } from 'react';
import type { Forecast } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';

export type Result = Forecast & { place: Place };
export type WeatherState = { forecast?: Result; failed?: boolean };

// Bind the response to the exact selection. Selecting the same city again
// can retry a failed request, and an old response cannot label a new city.
export function useForecast(city?: Place): WeatherState {
  const [result, setResult] = useState<WeatherState & { city: Place }>();

  useEffect(() => {
    if (!city) return;
    const request = new AbortController();
    async function load(place: Place) {
      try {
        const response = await fetch('/api/travel-weather?id=' + place.id, { signal: request.signal });
        if (!response.ok) throw new Error();
        const data: Result = await response.json();
        if (data.place.id !== place.id || !data.hours.length) throw new Error();
        if (!request.signal.aborted) setResult({ city: place, forecast: data });
      } catch {
        if (!request.signal.aborted) setResult({ city: place, failed: true });
      }
    }
    void load(city);
    return () => request.abort();
  }, [city]);

  return result && result.city === city ? result : {};
}
