import { normalize } from '@/utils/directorySearch';

export const tripTypes = {
  city: 'City breaks', outdoors: 'Nature & hiking', road: 'Road trips', transit: 'Car-free travel',
  culture: 'Arts & culture', family: 'Family trips', food: 'Food & drink', budget: 'Budget travel',
  solo: 'Solo travel', stays: 'Places to stay',
};
export type TripType = keyof typeof tripTypes;
export const languages = { en: 'English', uk: 'Українська', pl: 'Polski' };
export type GuideStop = {
  id: string; name: string; country: string; code: string; region: string; mapId?: string;
  airports: { code: string; name: string; country: string; km: number }[];
};
export type Guide = {
  href: string; heading: string; description: string; language: keyof typeof languages;
  image: string; alt: string; caption: string; published: string;
  credit?: { name: string; source: string; license?: string };
  types: TripType[]; stops: GuideStop[]; aliases: string;
};

export type CatalogQuery = Record<string, string | string[] | undefined>;
export type Filters = { q: string; country: string; type: string; lang: string };
export const emptyFilters: Filters = { q: '', country: '', type: '', lang: '' };

export function filtersFrom(params: CatalogQuery, guides: Guide[]): Filters {
  const { q, country, type, lang } = params;
  return {
    q: typeof q === 'string' ? q.slice(0, 96) : '',
    country: typeof country === 'string' && guides.some(g => g.stops.some(s => s.code === country)) ? country : '',
    type: typeof type === 'string' && Object.hasOwn(tripTypes, type) ? type : '',
    lang: typeof lang === 'string' && Object.hasOwn(languages, lang) ? lang : '',
  };
}

const synonyms: Record<string, string> = {
  US: 'USA U.S.A. America United States of America США', CA: 'Canada Kanada Канада',
  AU: 'Australia Австралія', PL: 'Polska Польща', UA: 'Україна Ukraina', GB: 'UK Britain',
};
function locationText(stop: GuideStop) {
  return normalize([stop.name, stop.region, stop.country, stop.code, synonyms[stop.code],
    ...stop.airports.map(a => a.code)].join(' '));
}

export function filterGuides(guides: Guide[], filters: Filters): Guide[] {
  const { q, country, type, lang } = filters;
  const terms = normalize(q).split(' ').filter(Boolean);
  if (!terms.length && !country && !lang && !type) return guides;
  // Short country codes must be whole tokens. "US" must not match Australia.
  const matches = (text: string, term: string) => term.length === 2
    ? (' ' + text + ' ').includes(' ' + term + ' ') : text.includes(term);
  return guides.flatMap(guide => {
    if ((lang && guide.language !== lang) || (type && !guide.types.some(t => t === type))) return [];
    const stops = guide.stops.filter(stop => !country || stop.code === country);
    if (!stops.length) return [];
    const text = normalize([guide.heading, guide.description, guide.aliases,
      ...guide.types.map(t => tripTypes[t]), ...stops.map(locationText)].join(' '));
    if (!terms.every(term => matches(text, term))) return [];
    // Bring matching stops to the front without changing the map links of a multi-stop trip.
    const score = (stop: GuideStop) => terms.filter(term => matches(locationText(stop), term)).length;
    if (terms.length) stops.sort((a, b) => score(b) - score(a));
    return [{ ...guide, stops }];
  });
}
