import { getTravelForecast } from '@/services/travelForecast';
import { forecastPlace, searchCities } from '@/utils/weatherCities';

export const dynamic = 'force-dynamic';

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status, headers: { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get('q')?.trim();
  const id = params.get('id') || '';
  if (params.size !== 1) return json(null, 400);
  try {
    if (query !== undefined) {
      if (!query || query.length > 96) return json(null, 400);
      return json(await searchCities(query));
    }
    const place = await forecastPlace(id);
    if (!place) return json(null, 404);
    const forecast = await getTravelForecast(place);
    if (Date.parse(forecast.updated) < Date.now() - 12 * 3600000) return json(null, 503);
    return json({ place, ...forecast });
  } catch {
    return json(null, 503);
  }
}
