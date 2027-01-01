import type { WindowCard } from '@/services/travelWindows';
import { createHash } from 'node:crypto';
import publishers from '@/defaultData/newsPublishers.json';
import { localDateCheck, newsCategories, type OfficialNotice, type TravelStory } from '@/utils/travelNews';
import { eastern, identity, storyUrl, timely } from '@/utils/newsRules.js';

const day = 86400000;
const unsafeTitle = new RegExp(String.raw`[<>\p{Cc}\p{Cf}]|(?:https?:|www\.)`, 'iu');
const maxItems = publishers.length * 5; // Same per-publisher cap as the Express collector.

// The worker and the website can run different releases during a deploy. Validate the
// snapshot again and always let a hand-written story take precedence over its announcement.
export function selectNotices(snapshot: unknown, edition: TravelStory[], now = new Date()): OfficialNotice[] {
  if (!snapshot || typeof snapshot !== 'object' || !('version' in snapshot) || snapshot.version !== 1 ||
    !('items' in snapshot) || !Array.isArray(snapshot.items) || snapshot.items.length > maxItems) return [];

  // Urgent bulletins are a separate, bounded projection from the same
  // public scan. They can be present when the article has not been cleared.
  const generatedAt = 'generatedAt' in snapshot ? snapshot.generatedAt : undefined;
  const urgent = 'urgent' in snapshot && Array.isArray(snapshot.urgent) &&
    snapshot.urgent.length <= maxItems ? snapshot.urgent : [];
  const seen = new Set<string>();
  for (const story of edition) {
    const links = [story.source, ...story.links.filter(link => link.kind === 'source')];
    for (const link of links) identity(link.href, story.title).forEach(key => seen.add(key));
  }

  const today = eastern.format(now);
  const results: OfficialNotice[] = [];
  const combined = [...urgent, ...snapshot.items];
  for (let index = 0; index < combined.length; index++) {
    const item = combined[index];
    const priority = index < urgent.length;
    const publisher = publishers.find(input => input.id === item?.publisher);
    if (!publisher || !newsCategories.includes(item.category) ||
      typeof item.title !== 'string' || !item.title.trim() || item.title.length > 240 || unsafeTitle.test(item.title) ||
      typeof item.url !== 'string' || storyUrl(publisher, item.url) !== item.url ||
      typeof item.checkedAt !== 'string' || typeof item.date !== 'string') continue;
    const checked = Date.parse(item.checkedAt);
    const age = now.getTime() - checked;
    if (!Number.isFinite(age) || age < 0 || age >= day) continue;
    if (priority && (age >= day / 3 || generatedAt !== item.checkedAt ||
        new Date(checked).toISOString() !== item.checkedAt ||
        'status' in item || 'copy' in item || 'notice' in item)) continue;
    const checkedDay = eastern.format(checked);
    if ((item.date > checkedDay || item.exactAt !== undefined) &&
      localDateCheck(publisher.id, item.date, item, checkedDay, now) === undefined) continue;
    if (!timely(item, item.date > today ? item.date : today)) continue;
    const keys = identity(item.url, item.title);
    if (keys.some(key => seen.has(key))) continue;
    keys.forEach(key => seen.add(key));
    results.push({
      id: publisher.id + '-' + createHash('sha256').update(item.url).digest('hex').slice(0, 12),
      ...(priority && { urgent: true as const }),
      category: item.category, title: item.title, href: item.url,
      checkedAt: new Date(item.checkedAt).toISOString(), publisher: publisher.name, date: item.date, updated: publisher.id === 'state',
    });
  }
  return results.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent) || b.date.localeCompare(a.date));
}

export function readNotices(snapshot: unknown, edition: TravelStory[], now: Date) {
  const notices = selectNotices(snapshot, edition, now);
  // Expose only a timestamp and known publisher/status codes, never raw feed errors or URLs.
  if (!snapshot || typeof snapshot !== 'object' || !('version' in snapshot) || snapshot.version !== 1 ||
    !('generatedAt' in snapshot) || typeof snapshot.generatedAt !== 'string' ||
    !('sources' in snapshot) || !Array.isArray(snapshot.sources) || snapshot.sources.length > publishers.length) {
    return { notices };
  }
  const scan = Date.parse(snapshot.generatedAt);
  if (!Number.isFinite(scan) || scan > now.getTime()) return { notices };
  const issues: string[] = [];
  for (const source of snapshot.sources) {
    const publisher = publishers.find(entry => entry.id === source?.id);
    if (!publisher) continue;
    if (source.unavailable) issues.push(publisher.id + '-unavailable');
    else if (source.failures > 0) issues.push(publisher.id + '-unconfirmed');
    else if (source.error) issues.push(publisher.id + '-invalid');
  }
  return { notices, scan: new Date(scan).toISOString(), issues: issues.join(' ') };
}


// Keep a single link for an urgent notice also listed under active
// changes. Preserve every validated period, including uncertain end times.
export function groupUpdates(raw: OfficialNotice[], active: WindowCard[]) {
  const periods = new Map<string, NonNullable<OfficialNotice['periods']>>();
  for (const { href, status, range } of active) {
    const rows = periods.get(href) ?? [];
    rows.push({ status, range });
    periods.set(href, rows);
  }
  const promoted = new Set<string>();
  const notices: OfficialNotice[] = [];
  for (const notice of raw) {
    const windows = periods.get(notice.href);
    if (!windows) notices.push(notice);
    else if (notice.urgent) {
      promoted.add(notice.href);
      notices.push({ ...notice, periods: windows });
    }
  }
  return { notices, remaining: active.filter(item => !promoted.has(item.href)) };
}
