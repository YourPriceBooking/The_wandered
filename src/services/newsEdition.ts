import 'server-only';
import { travelNews } from '@/defaultData/travelNews';
import { readPublished } from '@/services/newsDesk.js';
import { details, type Details } from '@/utils/newsArchive';
import { identity } from '@/utils/newsRules.js';
import type { TravelStory } from '@/utils/travelNews';

// The eight original URLs are permanent. A release and the active desk can
// overlap, so keep the same precedence here as in the official notices feed.
function keys(story: TravelStory) {
  const sources = [story.source, ...story.links.filter(link => link.kind === 'source')];
  return ['id:' + story.id, ...sources.flatMap(link => identity(link.href, story.title))];
}

export async function readEdition(now = new Date()) {
  const stories = [...travelNews];
  const reports = { ...details };
  try {
    // The shared JavaScript reader validates and projects only public fields.
    const published = await readPublished(undefined, now) as { story: TravelStory; details: Details }[];
    const seen = new Set(stories.flatMap(keys));
    for (const entry of published) {
      const identifiers = keys(entry.story);
      if (identifiers.some(key => seen.has(key))) continue;
      identifiers.forEach(key => seen.add(key));
      stories.push(entry.story);
      reports[entry.story.id] = entry.details;
    }
  } catch {
    // Retain the original edition during a storage failure. Do not log source material.
    console.error('Travel News could not read published reports');
    return { now, stories: travelNews, details };
  }
  return { now, stories, details: reports };
}
