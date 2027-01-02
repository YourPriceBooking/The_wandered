import { travelNews } from '@/defaultData/travelNews';
import { placeDetails } from '@/defaultData/travelNewsPlaces';
import { transportDetails } from '@/defaultData/travelNewsTransport';
import { archivePath, hasNewsPhoto, newsCover, newsArchive, newsHref, photoSchema, type TravelStory } from '@/utils/travelNews';
import { siteUrl } from '@/utils/articleUrl';
import { publisher } from '@/utils/structuredData';

export type Details = {
  modified?: string;
  description: string;
  sections: { heading: string; paragraphs: string[] }[];
  references?: { label: string; href: string }[];
  reading?: { path: string; postId: string; anchor: string; section: number; paragraph: number };
};

// Only the server reads the full articles. The feed and sitemap use the brief inventory.
export const details: Record<string, Details> = { ...placeDetails, ...transportDetails };
export const editorialUrl = '/authors#editorial-information';
export const archiveUrl = siteUrl + archivePath;
export const archiveTitle = 'Travel News Archive | Flights, Deals & Parks | The Wandered';
export const archiveDescription = 'Browse travel news on flights, train fares, park access and hotel deals. Find dates, practical trip advice and direct links to official announcements.';
export const updatesPath = '/travel-resources#travel-news-trends';
export const newsDate = (day: string) => new Date(day).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export function heroImage({ photo }: TravelStory) {
  if (!photo) return;
  if (!photo.src.startsWith('/travel-news/')) {
    return { url: siteUrl + photo.src, alt: photo.alt, width: 1200, height: 630, type: 'image/png' };
  }
  if (!hasNewsPhoto(photo)) return;
  if (newsCover(photo)) {
    return { url: siteUrl + photo.src, alt: photo.alt, width: photo.width, height: photo.height, type: 'image/webp' };
  }
  const path = photo.src.replace('/travel-news/', '/travel-news/large/').replace(/\.webp$/, '.jpg');
  return { url: siteUrl + path, alt: photo.alt, width: 1200, height: 630, type: 'image/jpeg' };
}

export function getReport(slug: string, now = new Date(), inventory = { stories: travelNews, details }) {
  const edition = newsArchive(inventory.stories, now);
  const story = edition.find(entry => entry.id === slug || entry.slug === slug);
  if (!story) return;
  const score = (item: (typeof edition)[number]) => Number(!item.archived) * 4 +
    Number(item.category === story.category) * 2 + Number(item.country === story.country);
  const related = edition.filter(item => item.id !== story.id).sort((a, b) => score(b) - score(a)).slice(0, 3);
  // Retire booking actions and their structured citations together.
  const actions = story.links.filter(link => !story.archived || story.category !== 'Travel Deals' || link.kind !== 'source');
  return { story, actions, related, ...inventory.details[story.id] };
}

export function archiveSchema(stories: TravelStory[], path = archivePath, name = 'Travel News', description = archiveDescription) {
  const url = siteUrl + path;
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url,
    name, description, url, inLanguage: 'en', publisher,
    isPartOf: { '@id': siteUrl + '/#website' },
    mainEntity: {
      '@type': 'ItemList', numberOfItems: stories.length,
      itemListElement: stories.map((story, i) => ({
        '@type': 'ListItem', position: i + 1, name: story.title, url: siteUrl + newsHref(story),
      })),
    },
  };
}

export function reportSchema({ story, actions, description, modified, references = [] }: NonNullable<ReturnType<typeof getReport>>) {
  const url = siteUrl + newsHref(story);
  const source = story.source;
  return {
    '@context': 'https://schema.org', '@type': story.format === 'guide' ? 'Article' : 'NewsArticle', '@id': url + '#article',
    url, headline: story.title, description,
    ...(hasNewsPhoto(story.photo) && {
      image: [newsCover(story.photo) ? photoSchema(story.photo, siteUrl) : heroImage(story)!.url],
    }),
    articleSection: story.category, inLanguage: 'en', datePublished: story.published,
    ...(modified && { dateModified: modified }),
    author: { '@type': 'Organization', name: 'The Wandered', url: siteUrl + editorialUrl }, publisher,
    isPartOf: { '@type': 'CollectionPage', '@id': archiveUrl },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    citation: [
      {
        '@type': 'CreativeWork', url: source.href, publisher: { '@type': 'Organization', name: source.name },
        [source.updated ? 'dateModified' : 'datePublished']: source.date,
      },
      ...actions.filter(link => link.kind === 'source').map(link => ({
        '@type': 'CreativeWork', url: link.href, ...(link.sourceUpdated && { dateModified: link.sourceUpdated }),
      })),
      ...references.map(ref => ({ '@type': 'CreativeWork', name: ref.label, url: ref.href })),
    ],
  };
}
