import type { ReactNode } from 'react';
import StructuredData from '@/components/StructuredData/StructuredData';
import { resourcePaths } from '@/utils/resourcePaths';
import { pageMetadata, siteUrl, socialImage } from '@/utils/seoMetadata';
import { breadcrumbStructuredData, publisher } from '@/utils/structuredData';
import { guideCollection } from '@/utils/guideCollection';
import TravelNavigation from './TravelNavigation';
import s from '../Travel-resources.module.scss';

const tools = {
  'live-flights-map': {
    label: 'Flight tracker', heading: 'Live Flight Tracker & Airport Delays',
    description: 'Search for a flight by airline or flight number, track aircraft on a live map and check airport delays, arrivals and departures worldwide.',
  },
  'global-weather': {
    label: 'Weather', heading: '7-Day Weather Forecast by City',
    description: 'Check a seven-day forecast for your destination. Compare temperature, wind and precipitation at two local times and explore the Windy weather map.',
  },
  'explore-world-map': {
    label: 'World map', heading: 'Interactive World Map & Distance Calculator',
    description: 'Measure the distance between two cities in miles and kilometers. Compare local times, check nearby airports and explore travel guides on the map.',
  },
  'map-guides': {
    label: 'Travel guides', heading: 'Travel Guides by Destination',
    description: 'Search travel guides by city, country and trip type. Explore each stop on the map, compare local weather and open nearby airport flight boards.',
  },
};
type Tool = keyof typeof tools;

export function toolMetadata(id: Tool) {
  const path = resourcePaths[id];
  const { heading, description } = tools[id];
  return pageMetadata({
    path, title: heading + ' | The Wandered', description, image: socialImage(path.slice(1), heading),
  });
}

export default function ToolPage({ id, children }: { id: Tool; children: ReactNode }) {
  const { heading, description, label } = tools[id];
  const url = siteUrl + resourcePaths[id];
  const hub = siteUrl + '/travel-resources';
  const trail = breadcrumbStructuredData([
    { name: 'Home', url: siteUrl + '/' }, { name: 'Travel Resources', url: hub }, { name: label, url },
  ]);
  const places = id === 'explore-world-map' ? guideCollection(url) : null;
  const collection = id === 'map-guides';
  const webPage = {
    '@context': 'https://schema.org', '@type': collection ? 'CollectionPage' : 'WebPage',
    '@id': url, url, name: heading, headline: heading, description, inLanguage: 'en', publisher,
    isPartOf: { '@id': hub }, breadcrumb: { '@id': url + '#breadcrumbs' },
    ...(places && { mentions: { '@id': places['@id'] } }),
    ...(collection && { mainEntity: { '@id': url + '#map-guides' } }),
  };

  return (
    <main className={s.toolPage}>
      <nav className={s.breadcrumbs} aria-label="Breadcrumbs">
        <ol>
          <li><a href="/">Home</a></li>
          <li><a href="/travel-resources">Travel Resources</a></li>
          <li aria-current="page">{label}</li>
        </ol>
      </nav>
      {children}
      <section className={s.moreTools} aria-labelledby="more-tools">
        <h2 id="more-tools" className={s.title}>More travel tools</h2>
        <TravelNavigation exclude={id} />
      </section>
      <StructuredData value={webPage} />
      <StructuredData value={{ ...trail, '@id': url + '#breadcrumbs' }} />
      {places && <StructuredData value={places} />}
    </main>
  );
}
