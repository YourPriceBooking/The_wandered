import { airportHref, resourcePaths } from '@/utils/resourcePaths';
import { mapGuides } from '@/utils/mapGuides';
import type { Details } from '@/utils/newsArchive';
import type { NewsLink, TravelStory } from '@/utils/travelNews';

type Brief = Pick<TravelStory, 'title' | 'summary' | 'country' | 'category'>;
type Stop = {
  name: string;
  id: string;
  match: RegExp;
  country: string;
  guide?: string;
  publisher?: string;
};

// Fixed GeoNames IDs from the forecast index. A gateway town is always labelled
// as the town, never as a park forecast or a particular hotel or station.
const stops: Stop[] = [
  { country: 'US', name: 'Portland, Oregon', id: '5746545', match: /\bPortland,? Oregon\b|\bPortland, OR\b|\bTriMet\b/ },
  { country: 'US', name: 'Portland, Maine', id: '4975802', match: /\bPortland,? Maine\b|\bPortland, ME\b/ },
  { country: 'US', name: 'Vashon', id: '5814647', match: /\bVashon (?:Island|Water Taxi)\b/i },
  { country: 'US', name: 'Estes Park', id: '5576882', match: /\b(?:Rocky Mountain National Park|Estes Park)\b/i },
  { country: 'US', name: 'Grand Canyon Village', id: '5296409', match: /\bGrand Canyon (?:National Park|Village|South Rim)\b/i },
  { country: 'US', name: 'Seattle', id: '5809844', match: /\bSeattle\b/i },
  { country: 'US', name: 'New York City', id: '5128581', match: /\b(?:New York City|NYC|Manhattan, New York)\b/i, guide: 'new-york' },
  { country: 'US', name: 'Big Meadows', id: 'big-meadows', match: /\bShenandoah National Park\b/i, guide: 'shenandoah' },
  { country: 'US', name: 'Philadelphia', id: '4560349', match: /\bPhiladelphia\b/i, publisher: 'septa' },
  { country: 'US', name: 'Pittsburgh', id: '5206379', match: /\bPittsburgh\b/i, publisher: 'pit' },
  { country: 'US', name: 'Chicago', id: '4887398', match: /\bChicago\b/i },
  { country: 'US', name: 'Tampa', id: '4174757', match: /\bTampa\b/i, publisher: 'tpa' },
  { country: 'US', name: 'Miami', id: '4164138', match: /\bMiami\b/i, publisher: 'mia' },
  { country: 'US', name: 'Nashville', id: '4644585', match: /\bNashville\b/i, publisher: 'bna' },
  { country: 'US', name: 'Reno', id: '5511077', match: /\bReno\b/i, publisher: 'reno' },
  { country: 'US', name: 'Wichita', id: '4281730', match: /\bWichita\b/i, publisher: 'ict' },
  { country: 'US', name: 'New Orleans', id: '4335045', match: /\bNew Orleans\b/i, publisher: 'msy' },
  { country: 'US', name: 'Indianapolis', id: '4259418', match: /\bIndianapolis\b/i, publisher: 'indygo' },
  { country: 'US', name: 'Fort Worth', id: '4691930', match: /\bFort Worth\b/i, publisher: 'texrail' },
  { country: 'Malaysia', name: 'George Town, Penang', id: '1735106', match: /\bPenang\b/i },
  { country: 'Canada', name: 'Montréal', id: '6077243', match: /\bMontr[eé]al\b/i, guide: 'montreal' },
  { country: 'Australia', name: 'Uluṟu', id: 'uluru', match: /\bUlu[rṟ]u\b/i, guide: 'uluru' },
  { country: 'Australia', name: 'Cape Tribulation', id: 'daintree', match: /\b(?:Cape Tribulation|Daintree)\b/i, guide: 'daintree' },
  { country: 'Singapore', name: 'Singapore', id: '1880252', match: /\b(?:Singapore(?! Airlines)|Changi|Sentosa|Marina Bay)\b/i, guide: 'singapore' },
  { country: 'Malaysia', name: 'Kuala Lumpur', id: '1735161', match: /\bKuala Lumpur\b/i },
  { country: 'Malaysia', name: 'Johor Bahru', id: '1732752', match: /\bJohor Bahru\b/i },
  { country: 'Malaysia', name: 'Kota Kinabalu', id: '1733432', match: /\bKota Kinabalu\b/i },
  { country: 'Malaysia', name: 'Kuching', id: '1735634', match: /\bKuching\b/i },
  { country: 'Malaysia', name: 'Kuah, Langkawi', id: '1222396', match: /\b(?:Langkawi|Kuah)\b/i },
  { country: 'Indonesia', name: 'Jakarta', id: '1642911', match: /\bJakarta\b/i },
  { country: 'Indonesia', name: 'Denpasar', id: '1645528', match: /\bDenpasar\b/i },
  { country: 'Thailand', name: 'Bangkok', id: '1609350', match: /\bBangkok\b/i },
  { country: 'Thailand', name: 'Chiang Mai', id: '1153671', match: /\bChiang Mai\b/i },
  { country: 'Thailand', name: 'Phuket', id: '1151254', match: /\bPhuket\b/i },
  { country: 'Japan', name: 'Kyoto', id: '1857910', match: /\bKyoto\b/i },
  { country: 'Hong Kong', name: 'Hong Kong', id: '1819729', match: /\bHong Kong\b/i },
  { country: 'United Arab Emirates', name: 'Dubai', id: '292223', match: /\bDubai\b/i },
  { country: 'Australia', name: 'Brisbane', id: '2174003', match: /\bBrisbane\b/i },
  { country: 'Canada', name: 'Toronto', id: '6167865', match: /\bToronto\b/i },
  { country: 'Belgium', name: 'Brussels', id: '2800866', match: /\bBrussels(?! Airlines)\b/i },
  { country: 'Switzerland', name: 'Zürich', id: '2657896', match: /\bZ[uü]rich\b/i },
  { country: 'Netherlands', name: 'Amsterdam', id: '2759794', match: /\b(?:Amsterdam|Schiphol)\b/i },
];

const airportPublishers = new Map(Object.entries({
  sgchangi: 'SIN', hkia: 'HKG', bne: 'BNE',
  pit: 'PIT', mia: 'MIA', tpa: 'TPA', bna: 'BNA', reno: 'RNO', ict: 'ICT', msy: 'MSY', schiphol: 'AMS',
}));

// Never infer an airport from a city alone. Only link named airports, not
// arbitrary three-letter acronyms (e.g. MAX trains) or URLs supplied by a model.
function flightLinks(text: string, publisher: string): NewsLink[] {
  const codes = new Set<string>();
  const origin = airportPublishers.get(publisher);
  if (origin) codes.add(origin);
  // A city or the airline's country alone does not identify a specific airport.
  if (/\b(?:Singapore )?Changi Airport\b/i.test(text)) codes.add('SIN');
  if (/\bKuala Lumpur International Airport\b/i.test(text)) codes.add('KUL');
  if (/\bSuvarnabhumi Airport\b/i.test(text)) codes.add('BKK');
  if (/\bDon Mueang International Airport\b/i.test(text)) codes.add('DMK');
  if (/\bDubai International Airport\b/i.test(text)) codes.add('DXB');
  if (/\bHong Kong International Airport\b/i.test(text)) codes.add('HKG');
  const explicit = text.matchAll(/\((BNE|KUL|CGK|DPS|HKT|BKK|DMK|CNX|JHB|LGK|KIX|HKG|BRU|ZRH|DXB|DWC|YYZ)\)/g);
  for (const match of Array.from(explicit)) codes.add(match[1]);
  const tokens = text.matchAll(/(?:^|[\s(–—-])(JFK|LGA|EWR|ORD|MDW|LAX|SEA|SFO|PDX|PIT|MIA|TPA|BNA|RNO|ICT|MSY|AMS|LHR|CDG|YUL|SIN|PEN)\b/g);
  for (const match of Array.from(tokens)) {
    const code = match[1];
    if (/^(SEA|PEN|SIN|ORD|ICT|MIA|PIT)$/.test(code) && !text.includes('(' + code + ')')) continue;
    codes.add(code);
  }
  return Array.from(codes).slice(0, 2).map(code => ({
    kind: 'flights', label: code + ' flight status', href: airportHref(code, true),
  }));
}

export function newsTools({ title, summary, country, category }: Brief, publisher: string): NewsLink[] {
  const region = /^(?:United States(?: of America)?|U\.?S\.?(?:A\.?)?)$/i.test(country) ? 'US' : country;
  const area = /^U\.?A\.?E\.?$/i.test(region) ? 'United Arab Emirates' : region;
  const places = stops.filter(stop => stop.country === area && (!stop.publisher || stop.publisher === publisher));
  const stop = places.find(place => place.match.test(title)) ?? places.find(place => place.match.test(summary)) ??
    (area === 'Singapore' && ['sgstb', 'sgchangi', 'sglta', 'sgsbs', 'sgsmrt', 'sgcaas'].includes(publisher)
      ? places.find(place => place.id === '1880252') : undefined);
  const text = title + ' ' + summary;
  const links: NewsLink[] = [];
  if (category === 'Flights') {
    links.push(...flightLinks(text, publisher));
    if (!links.length) links.push({ kind: 'flights', label: 'Find your airport or airline', href: resourcePaths['live-flights-map'] });
  }
  if (stop) {
    const guide = mapGuides.find(item => item.id === stop.guide);
    const railTrip = /\b(?:train|rail)\b/i.test(text) && /\b(?:Malaysia|Johor Bahru)\b/i.test(text);
    if (guide && (guide.id !== 'singapore' || railTrip)) links.push({ kind: 'guide', label: guide.linkText, href: guide.article });
    const map: NewsLink = { kind: 'map', label: stop.name + ' on the map', href: resourcePaths['explore-world-map'] + '?stop=' + stop.id };
    const weather: NewsLink = { kind: 'weather', label: stop.name + ' forecast', href: resourcePaths['global-weather'] + '?stop=' + stop.id };
    links.push(...(category === 'National Parks' ? [weather, map] : [map, weather]));
  } else if (!links.length) {
    if (category === 'National Parks') links.push({ kind: 'weather', label: 'Look up a nearby town’s forecast', href: resourcePaths['global-weather'] });
    else if (/\b(?:bus|train|rail|subway|ferry|transit)\b/i.test(text))
      links.push({ kind: 'guide', label: 'Browse car-free travel guides', href: resourcePaths['map-guides'] + '?type=transit' });
    else links.push({ kind: 'map', label: 'Find your destination on the map', href: resourcePaths['explore-world-map'] });
  }
  return links.slice(0, 3);
}

// A single follow-on sentence. Never rewrite reported prose, place a link
// inside a quotation, or substitute a planning tool for an official source.
export function readingTip(story: Pick<TravelStory, 'autoPublished' | 'category'> & { archived?: boolean },
  actions: NewsLink[], sections: Details['sections']) {
  if (!story.autoPublished || story.archived || !sections.length) return;
  const flight = actions.find(item => item.kind === 'flights' && item.href.includes('?airport='));
  const map = actions.find(item => item.kind === 'map' && item.href.includes('?stop='));
  const forecast = actions.find(item => item.kind === 'weather' && item.href.includes('?stop='));
  const guide = actions.find(item => item.kind === 'guide' && !item.href.startsWith('/travel-guides'));
  function tip(link: NewsLink, before: string, after: string, topic: RegExp) {
    const index = sections.findIndex(section => topic.test(section.heading));
    return { link, before, after, index: index === -1 ? sections.length - 1 : index };
  }
  if (flight) return tip(flight, 'On your travel day, check ', ' before leaving for the airport.', /flight|airport|depart|arriv/i);
  if (story.category === 'National Parks' && forecast) {
    return tip(forecast, 'Check the ', ' separately from the park’s own trail and road updates.', /weather|road|access|visit|condition/i);
  }
  if (guide) return tip(guide, 'For more ways to plan your trip, see ', '.', /plan|visit|itinerary|trip|getting/i);
  if (forecast && (story.category === 'Travel Alerts' || story.category === 'Travel Deals')) {
    return tip(forecast, 'In the week before you go, compare the ', ' at your departure and return times.', /getting|service|ride|travel|trip|changes/i);
  }
  if (map) return tip(map, 'To compare distances from nearby airports, find ', '.', /transport|route|stay|hotel|location|getting/i);
}
