import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import publishers from '@/defaultData/newsPublishers.json';
import { newsCategories, type OfficialNotice, type TravelStory } from '@/utils/travelNews';
import { eastern, identity, storyUrl, timely } from '@/utils/newsRules.js';

const day = 86400000;

// The worker and the website can run different releases during a deploy. Validate the
// snapshot again and always let a hand-written story take precedence over its announcement.
export function selectNotices(snapshot: unknown, edition: TravelStory[], now = new Date()): OfficialNotice[] {
  if (!snapshot || typeof snapshot !== 'object' || !('version' in snapshot) || snapshot.version !== 1 ||
    !('items' in snapshot) || !Array.isArray(snapshot.items) || snapshot.items.length > 100) return [];

  const seen = new Set<string>();
  for (const story of edition) {
    const links = [story.source, ...story.links.filter(link => link.kind === 'source')];
    for (const link of links) identity(link.href, story.title).forEach(key => seen.add(key));
  }

  const today = eastern.format(now);
  const results: OfficialNotice[] = [];
  for (const item of snapshot.items) {
    const publisher = publishers.find(input => input.id === item?.publisher);
    if (!publisher || !newsCategories.includes(item.category) ||
      typeof item.title !== 'string' || !item.title.trim() || item.title.length > 240 ||
      typeof item.url !== 'string' || storyUrl(publisher, item.url) !== item.url ||
      typeof item.checkedAt !== 'string' || typeof item.date !== 'string' || !timely(item, today)) continue;
    const age = now.getTime() - Date.parse(item.checkedAt);
    if (!Number.isFinite(age) || age < 0 || age >= day) continue;
    const keys = identity(item.url, item.title);
    if (keys.some(key => seen.has(key))) continue;
    keys.forEach(key => seen.add(key));
    results.push({
      id: publisher.id + '-' + createHash('sha256').update(item.url).digest('hex').slice(0, 12),
      category: item.category, title: item.title, href: item.url,
      publisher: publisher.name, date: item.date, updated: publisher.id === 'state',
    });
  }
  return results.sort((a, b) => b.date.localeCompare(a.date));
}

export async function readNotices(edition: TravelStory[], now: Date) {
  const directory = process.env.TRAVEL_NEWS_DIRECTORY || path.join(process.cwd(), '.cache/travel-news');
  try {
    const file = await readFile(path.join(directory, 'verified.json'), 'utf8');
    return selectNotices(JSON.parse(file), edition, now);
  } catch {
    // A cold start or an invalid file must not take the editorial edition offline.
    return [];
  }
}
