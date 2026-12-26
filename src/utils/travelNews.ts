export const newsTitle = 'Latest Travel News & Updates';
export const newsCategories = ['Flights', 'Travel Alerts', 'Destinations', 'National Parks', 'Travel Deals'] as const;
export type NewsFilter = 'All News' | typeof newsCategories[number];
export type OfficialNotice = {
  id: string;
  category: typeof newsCategories[number];
  title: string;
  publisher: string;
  date: string;
  updated: boolean;
  href: string;
};
export type NewsLink = {
  kind: 'guide' | 'flights' | 'weather' | 'map' | 'source';
  label: string;
  href: string;
};

export type TravelStory = {
  id: string;
  category: typeof newsCategories[number];
  country: string;
  title: string;
  summary: string;
  source: { name: string; href: string; date: string; updated?: boolean };
  through: string;
  photo: { src: string; alt: string; credit: string; href: string };
  links: NewsLink[];
};

// Compute once on the server. A reader's time zone cannot change the selection at hydration.
const easternDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' });
export function currentNews(stories: TravelStory[], now = new Date()) {
  const today = easternDate.format(now);
  return stories.filter(story => story.source.date <= today && today <= story.through)
    .sort((a, b) => b.source.date.localeCompare(a.source.date));
}

export function newsSection(stories: TravelStory[], pageUrl: string, notices: OfficialNotice[] = []) {
  if (!stories.length && !notices.length) return undefined;
  return {
    '@type': 'WebPageElement', '@id': pageUrl + '#travel-news-trends', name: newsTitle,
    ...(notices.length > 0 && { citation: notices.map(notice => ({
      '@type': 'CreativeWork', name: notice.title, url: notice.href,
      publisher: { '@type': 'Organization', name: notice.publisher },
      [notice.updated ? 'dateModified' : 'datePublished']: notice.date,
    })) }),
    hasPart: stories.map(({ id, title, summary, category, photo, source }) => ({
      '@type': 'CreativeWork', '@id': pageUrl + '#news-' + id,
      name: title, text: summary, genre: category, inLanguage: 'en',
      image: new URL(photo.src, pageUrl).href,
      citation: {
        '@type': 'CreativeWork', url: source.href, publisher: { '@type': 'Organization', name: source.name },
        [source.updated ? 'dateModified' : 'datePublished']: source.date,
      },
    })),
  };
}
