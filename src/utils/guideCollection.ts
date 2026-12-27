import { mapGuides } from '@/utils/mapGuides';
import { siteUrl } from '@/utils/articleUrl';

export function guideCollection(pageUrl: string) {
  return {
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
}
