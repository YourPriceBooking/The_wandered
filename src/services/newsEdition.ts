import 'server-only';
import { createHash } from 'node:crypto';
import references from '@/defaultData/newsContextReferences.json';
import publishers from '@/defaultData/newsPublishers.json';
import { travelNews } from '@/defaultData/travelNews';
import { details, type Details } from '@/utils/newsArchive';
import { eastern, identity, storyUrl, timely, words } from '@/utils/newsRules.js';
import { validateReading } from '@/utils/newsReadingRules.js';
import { newsTools } from '@/utils/newsTools';
import { primaryCover } from '@/utils/newsCovers';
import { newsCategories, newsPolicyPath, type Illustration, type LicensedPhoto, type TravelStory } from '@/utils/travelNews';

const endpoint = 'https://www.thewandered.com/blog/api/travel-news/public';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const unsafeText = new RegExp(String.raw`[<>\p{Cc}\p{Cf}]|(?:https?:|www\.)`, 'iu');

function plain(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max &&
    !unsafeText.test(value);
}

function date(value: unknown): value is string {
  return typeof value === 'string' && timely({ date: value, title: '' }, value);
}

const unsafeName = new RegExp(String.raw`[/\\?#<>\p{Cc}\p{Cf}]`, 'u');

function photoText(value: unknown, max: number): value is string {
  return plain(value, 1, max) && value === value.trim().replace(/\s+/g, ' ') && !/\S+@\S+/.test(value);
}

const licenses = new Map([
  ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
  ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
]);

// A malformed photo must not make a valid report disappear. Build a new public
// object instead of forwarding arbitrary URLs, audit data or storage fields.
function checkedCover(raw: unknown, source: string): LicensedPhoto | Illustration | undefined {
  if (!record(raw)) return;
  const { src, alt, credit, href, title, caption, license, licenseUrl, provider, width, height } = raw;
  if (typeof src !== 'string' || !/^\/travel-news\/photos\/[0-9a-f]{64}\.webp$/.test(src) ||
    width !== 1200 || height !== 675 || !photoText(alt, 180) || !photoText(caption, 240)) return;
  if (provider === 'illustration') {
    if (credit !== 'The Wandered' || href !== newsPolicyPath || 'license' in raw || 'licenseUrl' in raw || 'title' in raw) return;
    return { provider, src, width, height, caption, credit, href,
      alt: /^AI illustration\b/i.test(alt) ? alt : 'AI illustration. ' + alt };
  }
  if (!photoText(credit, 160) || !photoText(title, 180) || typeof href !== 'string' || href.length > 1500 ||
    typeof license !== 'string' || typeof licenseUrl !== 'string' || licenses.get(license) !== licenseUrl) return;
  if (provider === 'publisher') {
    if (href !== source) return;
  } else if (provider === 'commons') {
    if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^/?#\\\s]+$/.test(href)) return;
    try {
      const name = decodeURIComponent(href.slice(href.indexOf('File:') + 5)).replaceAll('_', ' ');
      if (unsafeName.test(name) || !photoText(name, 210) || !/\.(?:jpe?g|png|webp)$/i.test(name)) return;
    } catch { return; }
  } else return;
  return { src, alt, credit, href, title, caption, license, licenseUrl, provider, width, height };
}

// Accept the Blog API's public projection only. Never spread arbitrary response
// fields into a client component, metadata, JSON-LD or the sitemap.
function report(value: unknown, today: string): { story: TravelStory; details: Details } | undefined {
  if (!record(value) || !record(value.story) || !record(value.details) ||
    'status' in value || 'notice' in value || 'copy' in value || 'status' in value.story) return;
  const { id, title, country, summary, published, through, source, aiDrafted, autoPublished, format } = value.story;
  const topic = value.story.category;
  const category = newsCategories.find(name => name === topic);
  const { description, sections } = value.details;
  if (!category || format !== 'news' || !record(source) ||
    typeof id !== 'string' || !/^[a-z0-9-]{1,64}-[a-f0-9]{10}$/.test(id) ||
    typeof aiDrafted !== 'boolean' || typeof autoPublished !== 'boolean' || (autoPublished && !aiDrafted) ||
    !date(published) || !date(through) || !date(source.date) ||
    source.date > published || published > today || through < published ||
    !timely({ date: source.date, title: '' }, through) ||
    !plain(title, 20, 110) || !plain(country, 2, 60) || !plain(summary, 80, 650) ||
    !plain(description, 65, 180) || !Array.isArray(sections) || sections.length < 2 || sections.length > 4) return;

  const publisher = publishers.find(entry => entry.name === source.name);
  if (!publisher || typeof source.href !== 'string' || storyUrl(publisher, source.href) !== source.href ||
    !id.endsWith('-' + createHash('sha256').update(source.href).digest('hex').slice(0, 10))) return;
  const body: Details['sections'] = [];
  for (const section of sections) {
    if (!record(section) || !plain(section.heading, 4, 100) ||
      !Array.isArray(section.paragraphs) || section.paragraphs.length < 1 || section.paragraphs.length > 3 ||
      !section.paragraphs.every(paragraph => plain(paragraph, 30, 1200))) return;
    body.push({ heading: section.heading, paragraphs: section.paragraphs });
  }

  // Trust only an exact, locally registered supplemental citation for this
  // publisher and subject. Do not pass raw API objects into HTML or JSON-LD.
  const extra = value.details.references;
  const ref = Array.isArray(extra) && extra.length === 1 ? extra[0] : null;
  const topicText = ' ' + words([title, summary, description,
    ...body.flatMap(s => [s.heading, ...s.paragraphs])].join(' ')) + ' ';
  const approved = category !== 'Travel Alerts' && record(ref) && references.find(row =>
    row.href === ref.href && row.href !== source.href && row.label === ref.label &&
    row.publishers.includes(publisher.id) && row.terms.some(group =>
      group.every(term => topicText.includes(' ' + words(term) + ' '))));
  const origin = { name: publisher.name, href: source.href, date: source.date, updated: publisher.id === 'state' };
  const reading = autoPublished && category !== 'Travel Alerts'
    ? validateReading(value.details.reading, { country, sections: body }) : undefined;
  return {
    story: {
      id, title, country, summary, published, through, category, aiDrafted, autoPublished, format,
      source: origin,
      photo: primaryCover({ id, title, summary, category, source: origin }, checkedCover(value.story.photo, source.href)),
      links: autoPublished ? newsTools({ category, title, country, summary }, publisher.id) : [category === 'Flights'
        ? { kind: 'flights', label: 'Check airports and flights', href: '/live-flights-map' }
        : { kind: 'weather', label: 'Check your local forecast', href: '/global-weather' }],
    },
    details: { description, sections: body, ...(reading ? { reading } : {}),
      ...(approved ? { references: [{ label: approved.label, href: approved.href }] } : {}) },
  };
}

async function publicEdition() {
  const url = new URL(process.env.TRAVEL_NEWS_PUBLIC_URL || endpoint);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
    url.pathname !== '/blog/api/travel-news/public') throw new Error('Invalid Travel News public URL.');
  const response = await fetch(url.href, {
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(4000),
    headers: { Accept: 'application/json' },
  });
  if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('application/json')) {
    throw new Error('Travel News is unavailable.');
  }
  const data: unknown = await response.json();
  if (!record(data) || data.version !== 1 || !Array.isArray(data.published) || !('snapshot' in data)) {
    throw new Error('Invalid Travel News response.');
  }
  return { published: data.published, snapshot: data.snapshot };
}

// Original URLs take precedence across releases, even if an upstream row overlaps.
function keys(story: TravelStory) {
  const sources = [story.source, ...story.links.filter(link => link.kind === 'source')];
  return ['id:' + story.id, ...sources.flatMap(link => identity(link.href, story.title))];
}

// One request supplies both the published stories and the official notices.
// Page loaders memoize this edition for metadata and HTML within a request.
export async function readEdition(now = new Date()) {
  const stories = [...travelNews];
  const reports = { ...details };
  try {
    const { published, snapshot } = await publicEdition();
    const seen = new Set(stories.flatMap(keys));
    const today = eastern.format(now);
    let complete = true;
    for (const value of published) {
      const entry = report(value, today);
      if (!entry) { complete = false; continue; }
      const identifiers = keys(entry.story);
      if (identifiers.some(key => seen.has(key))) continue;
      identifiers.forEach(key => seen.add(key));
      stories.push(entry.story);
      reports[entry.story.id] = entry.details;
    }
    return { now, stories, details: reports, snapshot, complete };
  } catch {
    console.error('Travel News could not read published reports');
    return { now, stories: travelNews, details, snapshot: null, complete: false };
  }
}
