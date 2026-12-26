import 'leaflet/dist/leaflet.css';
import airportRows from '../../../public/data/airports-v1.json';
import { airportIndex } from '@/utils/airports';
import { siteUrl } from '@/utils/articleUrl';
import { mapGuides } from '@/utils/mapGuides';
import { nearbyAirports } from '@/utils/tripMap';
import { serializeStructuredData } from '@/utils/structuredData';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import { defaultCity, stops } from '@/utils/weather';
import ExploreLayout from '@/components/ExploreLayout/ExploreLayout';
import TravelDashboard from "./components/TravelDashboard";
import NewsFeed from "./components/NewsFeed";

import s from "./Travel-resources.module.scss";
export const metadata = pageMetadata({
  title: 'Travel Tools: Flight Status, Weather & World Map | The Wandered',
  description: 'Check flight status and airport delays, compare local times and forecasts, measure the distance between cities and explore travel guides on a world map.',
  path: '/travel-resources', image: socialImage('travel-resources', 'Travel tools: flights, weather, news and maps'),
});

// Only the initial city's nearby options and any explicit airport go to the browser.
const airports = airportIndex(airportRows);
const places = {
  '@context': 'https://schema.org', '@type': 'ItemList',
  '@id': siteUrl + '/travel-resources#map-guides', name: 'Places from our travel guides',
  itemListElement: mapGuides.map(({ label, article, title, place }, i) => ({
    '@type': 'ListItem', position: i + 1,
    item: {
      '@type': 'Place', name: label,
      geo: { '@type': 'GeoCoordinates', latitude: place.lat, longitude: place.lon },
      subjectOf: { '@type': 'BlogPosting', url: siteUrl + article, headline: title },
    },
  })),
};

function airportFromQuery(value?: string | string[]) {
  if (typeof value !== 'string' || !/^[a-z]{3}$/i.test(value)) return null;
  const code = value.toUpperCase();
  return airports.find(entry => entry.code === code) ?? null;
}

export default function TravelResourcesPage({ searchParams }: {
  searchParams: { stop?: string | string[]; airport?: string | string[]; map?: string | string[] };
}) {
  const initialAirport = airportFromQuery(searchParams.airport);
  const guide = mapGuides.find(item => item.id === searchParams.map);
  const mapPlace = guide?.place ?? defaultCity;
  const cityAirports = nearbyAirports(mapPlace, airports).map(item => item.airport);
  const initialPlace = stops.find(place => place.id === searchParams.stop) ?? mapPlace;
  return (
    <main className={s.main}>
      <ExploreLayout path="/travel-resources">
        <header className={s.header}>
          <h1 className={s.headerTitle}>Travel Tools for Flights, Weather and Maps</h1>
          <p className={s.headerDescription}>
            Plan your next trip with live flight tracking, city weather forecasts, travel headlines and distances between cities. Explore the tools below or open their providers in a new tab.
          </p>
        </header>

        <div className={s.grid}>
          <TravelDashboard initialGuide={guide} key={[initialAirport?.code, initialPlace.id, guide?.id].join('-')}
            initialAirport={initialAirport} initialPlace={initialPlace} cityAirports={cityAirports}>
            <NewsFeed />
          </TravelDashboard>
        </div>

        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(places) }} />
        <p className={s.footer}>
          Map, flight and weather data come from external services. Coverage and update frequency vary.
          If a tool does not load, use its source link above.
        </p>
      </ExploreLayout>
    </main>
  );
}
