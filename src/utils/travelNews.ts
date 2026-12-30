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
  checkedAt: string;
  href: string;
};
export type NewsLink = {
  kind: 'guide' | 'flights' | 'weather' | 'map' | 'source';
  label: string;
  href: string;
  sourceUpdated?: string;
};

export const newsPolicyPath = '/authors#travel-news-policy';
export const archivePath = '/travel-news';
export const newsHref = (id: string) => archivePath + '/' + id;

type Photo = { src: string; alt: string; credit: string; href: string };
type Cover = Photo & {
  caption: string;
  width: 1200;
  height: 675;
};
export type Illustration = Cover & { provider: 'illustration' };
export type LicensedPhoto = Cover & {
  provider: 'commons' | 'publisher';
  title: string;
  license: string;
  licenseUrl: string;
};

export type TravelStory = {
  format: 'news' | 'guide';
  aiDrafted: boolean;
  autoPublished?: boolean;
  published: string;
  id: string;
  category: typeof newsCategories[number];
  country: string;
  title: string;
  summary: string;
  source: { name: string; href: string; date: string; updated?: boolean };
  through: string;
  photo: Photo | LicensedPhoto | Illustration;
  links: NewsLink[];
};

export function storyLabel(story: TravelStory) {
  return story.format === 'guide' ? story.category + ' · Guide' : story.category;
}

// A generic sharing card is not a photograph of the subject.
export const hasNewsPhoto = (photo: TravelStory['photo']) => photo.src.startsWith('/travel-news/');

export function newsCover(photo: TravelStory['photo']): photo is LicensedPhoto | Illustration {
  return 'provider' in photo;
}

export function licensedPhoto(photo: TravelStory['photo']): photo is LicensedPhoto {
  return newsCover(photo) && photo.provider !== 'illustration';
}

export const illustrationCredit = 'AI illustration · The Wandered';

export function photoSchema(photo: LicensedPhoto | Illustration, pageUrl: string) {
  const url = new URL(photo.src, pageUrl).href;
  const image = {
    '@type': 'ImageObject', url, contentUrl: url, width: photo.width, height: photo.height,
    encodingFormat: 'image/webp', caption: photo.caption, description: photo.alt,
  };
  if (photo.provider === 'illustration') return { ...image, creditText: illustrationCredit };
  return {
    ...image, name: photo.title, isBasedOn: photo.href, license: photo.licenseUrl,
    creditText: photo.credit + ' · ' + photo.license + ' · Cropped and optimized by The Wandered',
  };
}

// Compute once on the server. A reader's time zone cannot change the selection at hydration.
const easternDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' });
// Keep published reports discoverable after the deadline for the time-sensitive feed.
export function newsArchive(stories: TravelStory[], now = new Date()) {
  const today = easternDate.format(now);
  return stories.filter(story => story.published <= today && story.source.date <= today)
    .sort((a, b) => b.published.localeCompare(a.published) || b.source.date.localeCompare(a.source.date))
    .map(story => ({ ...story, archived: story.through < today }));
}

export function currentNews(stories: TravelStory[], now = new Date()) {
  const today = easternDate.format(now);
  return stories.filter(story => story.published <= today && story.source.date <= today && today <= story.through)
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
      url: new URL(newsHref(id), pageUrl).href, name: title, text: summary, genre: category, inLanguage: 'en',
      ...(hasNewsPhoto(photo) && { image: newsCover(photo) ? photoSchema(photo, pageUrl) : new URL(photo.src, pageUrl).href }),
      citation: {
        '@type': 'CreativeWork', url: source.href, publisher: { '@type': 'Organization', name: source.name },
        [source.updated ? 'dateModified' : 'datePublished']: source.date,
      },
    })),
  };
}
