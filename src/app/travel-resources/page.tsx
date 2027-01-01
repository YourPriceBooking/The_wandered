import 'leaflet/dist/leaflet.css';
import TravelWindows from '../travel-news/TravelWindows';
import { travelWindows } from '@/services/travelWindows';
import { groupUpdates, readNotices } from '@/services/officialNews';
import { readEdition } from '@/services/newsEdition';
import { currentNews, newsSection } from '@/utils/travelNews';
import { airportFromQuery, airportsNear } from '@/services/resourceAirports';
import { siteUrl } from '@/utils/articleUrl';
import { mapGuides } from '@/utils/mapGuides';
import { guideCollection } from '@/utils/guideCollection';
import { breadcrumbStructuredData, publisher } from '@/utils/structuredData';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import { defaultCity, stops } from '@/utils/weather';
import StructuredData from '@/components/StructuredData/StructuredData';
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
export const metadata = {
  ...pageMetadata(page),
  manifest: '/travel-tools/manifest.webmanifest',
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: { url: '/travel-tools/icon-180.png', sizes: '180x180', type: 'image/png' },
  },
  appleWebApp: { capable: true, title: 'Travel Tools' },
};

const places = guideCollection(pageUrl);
const trail = { ...breadcrumbStructuredData(breadcrumbs), '@id': pageUrl + '#breadcrumbs' };
const webPage = {
  '@context': 'https://schema.org', '@type': 'WebPage', '@id': pageUrl, url: pageUrl,
  name: page.title, headline: heading, description: page.description, inLanguage: 'en',
  isPartOf: { '@id': siteUrl + '/#website' }, publisher,
  breadcrumb: { '@id': trail['@id'] }, mentions: { '@id': places['@id'] },
};

export default async function TravelResourcesPage({ searchParams }: {
  searchParams: { stop?: string | string[]; airport?: string | string[]; map?: string | string[] };
}) {
  const { stories: travelNews, now, snapshot } = await readEdition();
  const windows = travelWindows(snapshot, now);
  const { notices: rawNotices, scan, issues } = readNotices(snapshot, travelNews, now);
  const { notices, remaining: active } = groupUpdates(rawNotices, windows);
  const stories = currentNews(travelNews, now);
  const initialAirport = airportFromQuery(searchParams.airport);
  const guide = mapGuides.find(item => item.id === searchParams.map);
  const mapPlace = guide?.place ?? defaultCity;
  const cityAirports = airportsNear(mapPlace);
  const initialPlace = stops.find(place => place.id === searchParams.stop) ?? mapPlace;
  return (
    <main className={s.main}>
      <div className={s.dashboard}>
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

        <TravelWindows items={active} />
        <TravelFaq />
        <StructuredData value={{ ...webPage, hasPart: newsSection(stories, pageUrl, notices) }} />
        <StructuredData value={trail} />
        <StructuredData value={places} />
        <p className={s.footer}>
          Map, flight and weather data come from external services. Coverage and update frequency vary.
          If a tool does not load, use its source link above.
        </p>
      </div>
    </main>
  );
}
