import 'leaflet/dist/leaflet.css';
import { airportsNear } from '@/services/resourceAirports';
import { mapGuides } from '@/utils/mapGuides';
import { defaultCity } from '@/utils/weather';
import { forecastPlace } from '@/utils/weatherCities';
import WorldMap from '../travel-resources/components/WorldMap';
import ToolPage, { toolMetadata } from '../travel-resources/components/ToolPage';
import s from '../travel-resources/Travel-resources.module.scss';

export const metadata = toolMetadata('explore-world-map');

export default async function MapPage({ searchParams }: {
  searchParams: { map?: string | string[]; stop?: string | string[] };
}) {
  const guide = mapGuides.find(item => item.id === searchParams.map);
  const { stop } = searchParams;
  const place = guide?.place ?? (typeof stop === 'string' ? await forecastPlace(stop).catch(() => null) : null) ?? defaultCity;
  return (
    <ToolPage id="explore-world-map">
      <WorldMap standalone initialGuide={guide} initialPlace={place} key={guide ? 'map-' + guide.id : place.id}
        cityAirports={airportsNear(place)} />
      <section className={s.faq} aria-labelledby="map-help">
        <h2 className={s.title} id="map-help">Planning a route</h2>
        <details>
          <summary>Can I use this distance to estimate driving time?</summary>
          <p>The figure measures a straight line between the two points. When a river, a mountain range
            or a border separates the stops, check the route by road or rail before booking a connection.</p>
        </details>
        <details>
          <summary>Which airports appear for a destination?</summary>
          <p>Each city card lists up to three major airports within 62 miles (100 km). If there are no major
            airports nearby, the map looks for regional ones. Select a code to check its flight boards.</p>
        </details>
      </section>
    </ToolPage>
  );
}
