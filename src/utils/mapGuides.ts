import { defaultCity, stops } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';

export type MapGuide = {
  id: string;
  title: string;
  linkText: string;
  article: string;
  image: string;
  imageAlt: string;
  place: Place;
  label: string;
  summary: string;
  credit?: { name: string; source: string; license?: string };
};

function photo(path: string) {
  return 'https://res.cloudinary.com/your-price-booking/image/upload/c_limit,w_640,f_auto,q_auto/' + path;
}

const australia = {
  title: 'Four nights at Uluṟu and a new stop in the Daintree',
  article: '/australia/uluru-overnight-walks-daintree-bamanga-muruku',
};

export const mapGuides: MapGuide[] = [
  {
    id: 'new-york',
    label: 'New York City',
    place: defaultCity,
    title: 'Public Transport in New York City: 2027 Guide',
    linkText: 'New York City Public Transit Guide',
    article: '/usa/public-transport-in-new-york-city-2027',
    image: photo('v1795272701/Blog-YPB/cc63dwis3sqffkjxhxym.jpg'),
    imageAlt: 'A suspension bridge above the New York City waterfront against an orange sky.',
    summary: 'Compare subway fares, OMNY transfers and AirTrain options for JFK.',
  },
  {
    id: 'montreal',
    label: 'Montréal',
    place: {
      id: '6077243', name: 'Montréal', region: 'Quebec', country: 'Canada',
      code: 'CA', timezone: 'America/Toronto', lat: 45.50884, lon: -73.58781,
    },
    title: '48 Hours in Montréal Without a Car',
    linkText: '48 Hours in Montréal Without a Car',
    article: '/canada/48-hours-in-montreal-without-a-car',
    image: photo('v1795767902/Blog-YPB/mmskcedwopeco6lar0qm.jpg'),
    imageAlt: 'Downtown Montréal skyline seen from the Kondiaronk lookout on Mount Royal.',
    summary: 'Explore the Old Port, Mount Royal and Jean-Talon Market by métro and on foot.',
    credit: {
      name: 'CanadianPhotographer (CC0)',
      source: 'https://commons.wikimedia.org/wiki/File:Montreal_Skyline.jpg',
    },
  },
  {
    id: 'shenandoah',
    label: 'Big Meadows',
    place: stops.find(stop => stop.id === 'big-meadows')!,
    title: 'Seven States and Washington, D.C.: A Two-Week Road Trip from Richmond to Chicago',
    linkText: 'Richmond to Chicago Road Trip',
    article: '/usa/richmond-to-chicago-road-trip',
    image: photo('v1796132754/Blog-YPB/wixxpoqcnuktajgkcqtt.jpg'),
    imageAlt: 'Skyline Drive curves into fog between autumn trees in Shenandoah National Park.',
    summary: 'Follow Skyline Drive through Shenandoah National Park on the way from Richmond to Chicago.',
    credit: {
      name: 'u/secretannual39',
      source: 'https://www.reddit.com/r/travel/comments/1y9gmzm/7_us_states_dc_va_dc_wv_ky_in_oh_mi_and_il/',
    },
  },
  {
    id: 'uluru',
    label: 'Uluṟu',
    // Mala Walk trailhead at the foot of Uluṟu.
    place: {
      id: 'uluru', name: 'Uluṟu', region: 'Northern Territory', country: 'Australia',
      code: 'AU', timezone: 'Australia/Darwin', lat: -25.3431, lon: 131.021637,
    },
    ...australia,
    linkText: 'Overnight Walks at Uluṟu',
    image: photo('v1797969094/Blog-YPB/w1clulj9sgye42yjeb7x.webp'),
    imageAlt: 'Uluṟu glows red above pale desert grasses in the evening light.',
    summary: 'Compare two guided overnight walks and the free ranger-led Mala walk at the foot of Uluṟu.',
  },
  {
    id: 'daintree',
    label: 'Cape Tribulation',
    // Dubuji Boardwalk near the Bamanga Muruku Tourism Hub.
    place: {
      id: 'daintree', name: 'Cape Tribulation', region: 'Queensland', country: 'Australia',
      code: 'AU', timezone: 'Australia/Brisbane', lat: -16.089293, lon: 145.462555,
    },
    ...australia,
    linkText: 'Cape Tribulation in the Daintree',
    image: photo('v1797969094/Blog-YPB/w3hjlxxgcvgkticwwrwt.jpg'),
    imageAlt: 'A sandy beach curves toward a forested headland at Cape Tribulation.',
    summary: 'Visit the Bamanga Muruku Tourism Hub and walk the Dubuji Boardwalk through the Daintree rainforest.',
    credit: {
      name: 'Mwarnes',
      source: 'https://commons.wikimedia.org/wiki/File:Cape_tribulation.jpg',
      license: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  {
    id: 'singapore',
    label: 'Singapore',
    place: {
      id: '1880252', name: 'Singapore', region: '', country: 'Singapore',
      code: 'SG', timezone: 'Asia/Singapore', lat: 1.28967, lon: 103.85007,
    },
    title: 'Singapore to Malaysia by Train: The 2026–2027 Travel Guide',
    linkText: 'Singapore to Malaysia by Train',
    article: '/singapore/singapore-to-malaysia-train-guide',
    image: photo('v1797948390/Blog-YPB/nmyqwjz3pbaeb3szt6ui.jpg'),
    imageAlt: 'Travelers and cars outside the Woodlands Train Checkpoint in Singapore.',
    summary: 'Plan the train crossing from Woodlands to Johor Bahru and the onward trip to Kuala Lumpur.',
    credit: {
      name: 'Richard Barrow in Singapore',
      source: 'https://www.thewandered.com/singapore/singapore-to-malaysia-train-guide',
    },
  },
];

export function mapHref(id: string) {
  return '/travel-resources?map=' + id + '#explore-world-map';
}
