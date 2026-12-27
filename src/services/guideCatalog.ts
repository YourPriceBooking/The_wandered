import { guideStops, type Route } from '@/defaultData/guideStops';
import type { postData } from '@/types/postTypes';
import type { Guide, GuideStop, TripType } from '@/utils/guideCatalog';
import { mapGuides } from '@/utils/mapGuides';
import { articleDate } from '@/utils/articleDate';
import { normalizeImageUrl, articleThumbnail } from '@/utils/normalizeImageUrl';
import { forecastPlace, guideCity, type Place } from '@/utils/weatherCities';
import { guideAirports } from '@/services/resourceAirports';
import { guideInventory } from '@/services/guideInventory';

const phrases: [TripType, RegExp][] = [
  ['road', /road trip|driving itinerary|автоподорож|samochodem/i],
  ['transit', /by (train|rail|bus|metro)|car[- ]free|without a car|public (transit|transport)|без авто|pociągiem/i],
  ['outdoors', /hiking|trails?|national park|trekking|outdoors|safari|похід|szlaki/i],
  ['family', /with kids|family|children|з дітьми|z dziećmi/i],
  ['culture', /museums?|galler(y|ies)|theat(er|re)s?|castle|музе|театр|muzea|muzeum|zamek/i],
  ['budget', /budget|for free|free things|заощадити|za darmo/i],
  ['food', /food|\beat\b|dining|restaurant|де поїсти|gdzie zjeść/i],
  ['solo', /solo trip|solo travel/i],
  ['stays', /where to stay|де зупинитись|gdzie nocować/i],
];
const guideSignal = /\b(guide|itinerary|weekend|road trip|things to do|what to (do|eat|see)|in (a day|\d+ days?)|hours in|days? in|on a budget|day trip|trip to|walks?|walking tour|places to (visit|see)|without a car|where to (eat|stay|go)|public transport|tips for visiting|by train|best hikes|przewodnik|weekend w)\b|co zobaczyć|gdzie zjeść|путівник|г[іа]й?д (?:по|для)|вихідні (?:в|у)|що подивитис/i;
const skip = /\b(news|alert|launch|announc\w*|closed|closure|sale|deal|cancell?ed|advisory|restrictions|laws?|visa|discount|expires?|through (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*)\b|новини|закриття|знижки|aktualności|promocja/i;

const cityNames: Record<string, string> = {
  barcelona: 'Barcelona, Spain',
  'new york': 'New York City', nyc: 'New York City', 'києві': 'Kyiv', 'києвом': 'Kyiv', 'київ': 'Kyiv',
  kijowie: 'Kyiv', warszawie: 'Warsaw', warszawa: 'Warsaw', krakowie: 'Kraków',
  'львові': 'Lviv', 'львів': 'Lviv', 'парижі': 'Paris', marrakech: 'Marrakesh',
};

// Only link an unreviewed story when its headline has both practical guide
// intent and an identifiable city. Never infer a destination from the CMS section.
export async function discoverRoute(heading: string): Promise<Route | undefined> {
  if (!guideSignal.test(heading) || skip.test(heading)) return;
  const isName = new RegExp("^[\\p{L}][\\p{L}.’', -]+$", 'u');
  const candidates = heading.slice(0, 180)
    .split(/[:;!?|–—]|\s+(?:in|to|from|for|around|by|without|with|on|of|near|в|у|w|po|do|на)\s+/i)
    .map(part => part.trim().replace(/\s+(?:(?:city |travel |weekend )?guide|itinerary|weekend|walking tour|road trip|museums?|in a day|on a budget|20\d\d)\b.*$/i, '').trim())
    .filter(part => part.length > 2 && part.length <= 55 && isName.test(part) && part.split(' ').length <= 6);
  const stops = new Set<string>();
  for (const raw of candidates.slice(0, 5)) {
    const name = Object.hasOwn(cityNames, raw.toLowerCase()) ? cityNames[raw.toLowerCase()] : raw;
    if (/^(?:guide|travel guide|road trip|weekend|one day|two days|a weekend|itinerary|old town|what to see|things to do|travel tips)$/i.test(name)) continue;
    const city = await guideCity(name);
    if (city) stops.add(city.id);
  }
  if (!stops.size) return;
  const types = phrases.filter(([, pattern]) => pattern.test(heading)).map(([type]) => type);
  return { stops: Array.from(stops), types: types.length ? types : ['city'] };
}

function stopFor(place: Place): GuideStop {
  const { id, region, country, code } = place;
  const marker = mapGuides.find(item => item.place.id === id);
  const name = id === '108841' ? 'AlUla' : place.name;
  return { id, name, region, country, code, mapId: marker?.id, airports: guideAirports(place) };
}

function text(value: string | null | undefined) {
  return (value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function catalogFrom(posts: postData[]): Promise<Guide[]> {
  const places = new Map<string, Promise<GuideStop | null>>();
  function resolve(id: string) {
    if (!places.has(id)) places.set(id, forecastPlace(id).then(place => place && stopFor(place)));
    return places.get(id)!;
  }
  const guides: Guide[] = [];
  for (const post of posts) {
    const heading = text(post.heading);
    const title = text(post.title);
    const route = Object.hasOwn(guideStops, post._id) ? guideStops[post._id]
      : await discoverRoute(heading) ?? (title && title !== heading && !skip.test(heading) ? await discoverRoute(title) : undefined);
    if (!route) continue;
    const stops = (await Promise.all(route.stops.map(resolve))).filter((stop): stop is GuideStop => !!stop);
    if (!stops.length) continue;
    const href = new URL(post.articleUrl).pathname;
    const curated = mapGuides.find(item => item.article === href);
    const hero = normalizeImageUrl(post.imageUrl)[0];
    const image = articleThumbnail(post.imageUrl).replace('/your-price-booking/image/upload/v', '/your-price-booking/image/upload/c_limit,w_720,f_auto,q_auto/v');
    const caption = text(hero?.context.caption);
    const alt = text(hero?.context.alt);
    guides.push({
      href, heading, types: route.types, aliases: route.aliases ?? '',
      // Only open a pin popup for the article it actually references.
      stops: stops.map(stop => stop.mapId && !mapGuides.some(g => g.id === stop.mapId && g.article === href)
        ? { ...stop, mapId: undefined } : stop),
      description: text(post.description), published: articleDate(post.publicationDate)!,
      language: post.country === 'ukraine' ? 'uk' : post.country === 'poland' ? 'pl' : 'en',
      image: curated?.image ?? image, alt: curated?.imageAlt ?? (alt.length > 2 ? alt : ''),
      credit: curated?.credit, caption: !curated && /photo|credit|wikimedia|©|cc by|фото|zdjęcie|fot\./i.test(caption) ? caption : '',
    });
  }
  return guides.sort((a, b) => Number(b.language === 'en') - Number(a.language === 'en') ||
    b.published.localeCompare(a.published) || a.href.localeCompare(b.href));
}

// Keep the original route cards usable on a cold start if either archive
// access or the local GeoNames index fails. Each article appears once.
export function fallbackGuides(): Guide[] {
  const guides = new Map<string, Guide>();
  for (const marker of mapGuides) {
    const { article: href, title: heading, image, imageAlt: alt, credit, place } = marker;
    const existing = guides.get(href);
    if (existing) { existing.stops.push(stopFor(place)); continue; }
    const types: Record<string, TripType> = { 'new-york': 'transit', montreal: 'city', shenandoah: 'road', singapore: 'transit' };
    guides.set(href, { href, heading, image, alt, credit, description: marker.summary, language: 'en',
      published: '', types: [types[marker.id] ?? 'outdoors'], aliases: marker.label, caption: '', stops: [stopFor(place)] });
  }
  return Array.from(guides.values());
}

// A refresh returns a new array. Reuse derived airport lists and city matches
// across requests for the same validated inventory, including concurrent visits.
let cached: { posts: postData[]; result: Promise<Guide[]> } | undefined;
export async function getGuideCatalog() {
  try {
    const posts = await guideInventory();
    if (cached?.posts !== posts) cached = { posts, result: catalogFrom(posts) };
    const result = await cached.result;
    if (result.length) return result;
  } catch {
    cached = undefined;
    console.warn('[guides] Using the map selection while the catalog is unavailable');
  }
  return fallbackGuides();
}
