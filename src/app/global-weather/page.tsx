import { defaultCity } from '@/utils/weather';
import { forecastPlace } from '@/utils/weatherCities';
import { CityForecast } from '../travel-resources/components/WeatherWidget';
import ToolPage, { toolMetadata } from '../travel-resources/components/ToolPage';
import s from '../travel-resources/Travel-resources.module.scss';

export const metadata = toolMetadata('global-weather');

export default async function WeatherPage({ searchParams }: { searchParams: { stop?: string | string[] } }) {
  const id = searchParams.stop;
  const place = (typeof id === 'string' ? await forecastPlace(id).catch(() => null) : null) ?? defaultCity;
  return (
    <ToolPage id="global-weather">
      <CityForecast key={place.id} initialPlace={place} />
      <section className={s.faq} aria-labelledby="weather-help">
        <h2 className={s.title} id="weather-help">Choosing a time to head out</h2>
        <details>
          <summary>Which date should I choose for an overnight flight?</summary>
          <p>Start with the arrival date on your ticket. The forecast uses the destination’s local time.
            Compare the hour you expect to leave the airport with a later time before planning an outdoor stop.</p>
        </details>
        <details>
          <summary>How do I compare rain at two times?</summary>
          <p>Look at the period beside each precipitation amount. A six-hour total covers a longer stretch
            than a one-hour total. Choose two times with the same interval to see which period looks drier.</p>
        </details>
      </section>
    </ToolPage>
  );
}
