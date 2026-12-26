import 'leaflet/dist/leaflet.css';
import { readNotices } from '@/services/officialNews';
import { travelNews } from '@/defaultData/travelNews';
import { currentNews, newsSection } from '@/utils/travelNews';
import airportRows from '../../../public/data/airports-v1.json';
import { airportIndex } from '@/utils/airports';
import { siteUrl } from '@/utils/articleUrl';
import { mapGuides } from '@/utils/mapGuides';
import { nearbyAirports } from '@/utils/tripMap';
import { breadcrumbStructuredData, publisher } from '@/utils/structuredData';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import { defaultCity, stops } from '@/utils/weather';
import StructuredData from '@/components/StructuredData/StructuredData';
import ExploreLayout from '@/components/ExploreLayout/ExploreLayout';
import TravelDashboard from './components/TravelDashboard';
import TravelFaq from './components/TravelFaq';
import TravelNavigation from './components/TravelNavigation';
import NewsFeed from './components/NewsFeed';

import s from './Travel-resources.module.scss';

const pageUrl = siteUrl + '/travel-resources';
const heading = 'Travel Tools for Flights, Weather and Maps';
const breadcrumbs = [
  { name: 'Home', url: siteUrl + '/' },
  { name: 'Travel Resources', url: pageUrl },
];
const page = {
  title: 'Travel Tools: Flight Status, Weather & World Map | The Wandered',
  description: 'Check flight status and airport delays, compare local times and forecasts, measure the distance between cities and explore travel guides on a world map.',
  path: '/travel-resources', image: socialImage('travel-resources', 'Travel tools: flights, weather, news and maps'),
};
export const metadata = pageMetadata(page);

// Only the initial city's nearby options and any explicit airport go to the browser.
const airports = airportIndex(airportRows);
const places = {
  '@context': 'https://schema.org', '@type': 'ItemList',
  '@id': pageUrl + '#map-guides', name: 'Explore Destinations & Travel Guides',
  itemListElement: mapGuides.map(({ label, article, title, place }, i) => ({
    '@type': 'ListItem', position: i + 1,
    item: {
      '@type': 'Place', name: label,
      geo: { '@type': 'GeoCoordinates', latitude: place.lat, longitude: place.lon },
      subjectOf: { '@type': 'BlogPosting', url: siteUrl + article, headline: title },
    },
  })),
};

const trail = { ...breadcrumbStructuredData(breadcrumbs), '@id': pageUrl + '#breadcrumbs' };
const webPage = {
  '@context': 'https://schema.org', '@type': 'WebPage', '@id': pageUrl, url: pageUrl,
  name: page.title, headline: heading, description: page.description, inLanguage: 'en',
  isPartOf: { '@id': siteUrl + '/#website' }, publisher,
  breadcrumb: { '@id': trail['@id'] }, mentions: { '@id': places['@id'] },
};

function airportFromQuery(value?: string | string[]) {
  if (typeof value !== 'string' || !/^[a-z]{3}$/i.test(value)) return null;
  const code = value.toUpperCase();
  return airports.find(entry => entry.code === code) ?? null;
}

export default async function TravelResourcesPage({ searchParams }: {
  searchParams: { stop?: string | string[]; airport?: string | string[]; map?: string | string[] };
}) {
  const now = new Date();
  const { notices, scan, issues } = await readNotices(travelNews, now);
  const stories = currentNews(travelNews, now);
  const initialAirport = airportFromQuery(searchParams.airport);
  const guide = mapGuides.find(item => item.id === searchParams.map);
  const mapPlace = guide?.place ?? defaultCity;
  const cityAirports = nearbyAirports(mapPlace, airports).map(item => item.airport);
  const initialPlace = stops.find(place => place.id === searchParams.stop) ?? mapPlace;
  return (
    <main className={s.main}>
      <ExploreLayout path="/travel-resources">
        <nav className={s.breadcrumbs} aria-label="Breadcrumbs">
          <ol>
            <li><a href={breadcrumbs[0].url}>{breadcrumbs[0].name}</a></li>
            <li aria-current="page">{breadcrumbs[1].name}</li>
          </ol>
        </nav>
        <header className={s.header}>
          <h1 className={s.headerTitle}>{heading}</h1>
          <p className={s.headerDescription}>
            Check your flight status and the forecast for your arrival. Compare local times and distances between
            cities, find nearby airports and explore travel guides.
          </p>
          <TravelNavigation />
        </header>

        <div className={s.grid}>
          <TravelDashboard initialGuide={guide} key={[initialAirport?.code, initialPlace.id, guide?.id].join('-')}
            initialAirport={initialAirport} initialPlace={initialPlace} cityAirports={cityAirports}>
            <NewsFeed stories={stories} notices={notices} scan={scan} issues={issues} />
          </TravelDashboard>
        </div>

        <TravelFaq />
        <StructuredData value={{ ...webPage, hasPart: newsSection(stories, pageUrl, notices) }} />
        <StructuredData value={trail} />
        <StructuredData value={places} />
        <p className={s.footer}>
          Map, flight and weather data come from external services. Coverage and update frequency vary.
          If a tool does not load, use its source link above.
        </p>
      </ExploreLayout>
    </main>
  );
}
