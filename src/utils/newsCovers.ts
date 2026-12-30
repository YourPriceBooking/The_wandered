import triMetPhoto from '@/defaultData/triMetCover.json';
import { licensedPhoto, newsPolicyPath, type Illustration, type LicensedPhoto, type TravelStory } from '@/utils/travelNews';

type Subject = Pick<TravelStory, 'id' | 'title' | 'summary' | 'category'> & { source: Pick<TravelStory['source'], 'href' | 'name'> };
const portlandId = 'to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-year-acf65f4a75';
const portlandSource = 'https://news.trimet.org/2026/12/to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-years-eve/';

function reviewedPhoto(story: Subject): LicensedPhoto | undefined {
  if (story.id === portlandId && story.source.href === portlandSource) {
    return { ...triMetPhoto, provider: 'commons', width: 1200, height: 675 };
  }
}

const subjects = {
  flight: 'a passenger jet over a coastal city',
  rail: 'a train winding through hills',
  bus: 'a bus on a tree-lined city street',
  ferry: 'a ferry crossing the water near islands',
  park: 'a river winding through a mountain valley',
  hotel: 'a resort hotel beside a swimming pool',
  city: 'a city skyline seen from the waterfront',
  journey: 'a suitcase overlooking the coast',
};

function theme(text: string): keyof typeof subjects | undefined {
  if (/\b(ferr(?:y|ies)|water taxi|cruise|sailings?)\b/i.test(text)) return 'ferry';
  if (/\b(trains?|rail(?:road|way)?|amtrak|streetcar|tram|subway|downeaster|capitol corridor)\b/i.test(text)) return 'rail';
  if (/\b(bus(?:es)?|shuttle|transit)\b/i.test(text)) return 'bus';
  if (/\b(flights?|airports?|airlines?|aviation|air travel|air lines|airways?|airfare|lufthansa)\b/i.test(text)) return 'flight';
  if (/\b(trails?|national parks?|state parks?|hiking|ski|campgrounds?|mountains?|yosemite)\b/i.test(text)) return 'park';
  if (/\b(hotels?|resorts?|lodging|hyatt|hilton|wyndham)\b/i.test(text)) return 'hotel';
  if (/\b(city|downtown|festival|museum|skyline)\b/i.test(text)) return 'city';
}

// The renderer always has a bundled visual, including while enrichment is
// pending. Never accept a path to a static asset supplied by the API.
function illustration(story: Subject): Illustration {
  const maxTrain = story.source.name === 'TriMet' && /\bMAX\b/.test(story.title + ' ' + story.summary);
  const topic = maxTrain ? 'rail' : theme(story.title) ??
    (story.category === 'Flights' ? 'flight' : story.category === 'National Parks' ? 'park' : undefined) ??
    theme(story.summary) ?? theme(story.source.name) ?? (story.category === 'Destinations' ? 'city' : 'journey');
  return {
    provider: 'illustration', src: '/travel-news/covers/' + topic + '.webp', width: 1200, height: 675,
    alt: 'AI illustration of ' + subjects[topic] + '.', caption: 'An illustration of ' + subjects[topic] + '.',
    credit: 'The Wandered', href: newsPolicyPath,
  };
}

export function primaryCover(story: Subject, candidate?: LicensedPhoto | Illustration) {
  if (candidate && licensedPhoto(candidate)) return candidate;
  return reviewedPhoto(story) ?? candidate ?? illustration(story);
}

// The article, archive and Travel Resources use the same order on load failure.
export function coverChoices(story: Pick<TravelStory, 'photo'> & Subject) {
  const { photo } = story;
  const choices = [photo];
  const pin = reviewedPhoto(story);
  if (pin && pin.src !== photo.src) choices.push(pin);
  const fallback = illustration(story);
  if (fallback.src !== photo.src) choices.push(fallback);
  return choices;
}
