import publishers from '@/defaultData/newsPublishers.json';
import { storyUrl } from '@/utils/newsRules.js';

export type WindowCard = {
  key: string; href: string; publisher: string; title: string;
  status: 'Upcoming' | 'In effect' | 'Check with operator';
  range: string; checked: string; checkedAt: string;
};
type Row = Record<string, unknown>;
const object = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x);
const stamp = (x: unknown) => typeof x === 'string' && Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString() === x ? Date.parse(x) : NaN;
const day = 86400000;
const unsafeTitle = new RegExp(String.raw`[<>\p{Cc}\p{Cf}]|(?:https?:|www\.)`, 'iu');
const surf = 'https://www.pacificsurfliner.com/plan-your-trip/alerts/travel-advisories/';
function card(row: unknown, now: number): WindowCard | undefined {
  if (!object(row)) return;
  const { key, url, title, status, zone, checkedAt, channel, endCondition, startPrecision, endPrecision } = row;
  const issuer = publishers.find(p => p.id === row.publisher);
  if (!issuer || typeof key !== 'string' || !/^evt_[a-f0-9]{32}$/.test(key) ||
    typeof url !== 'string' || typeof title !== 'string' || !title.trim() || title.length > 240 ||
    unsafeTitle.test(title) || typeof zone !== 'string' ||
    !/^[A-Za-z_]+(?:\/[A-Za-z_+-]+){1,2}$/.test(zone) || typeof checkedAt !== 'string' ||
    !['active', 'upcoming', 'check_source'].includes(String(status)) ||
    !['day', 'minute'].includes(String(startPrecision))) return;
  if (channel === 'surfliner') {
    if (issuer.id !== 'amtrak' || url !== surf) return;
  } else if (channel || storyUrl(issuer, url) !== url) return;
  const start = stamp(row.startAt);
  const open = row.endAt === null;
  const stop = stamp(open ? row.reviewAt : row.endAt);
  const checked = stamp(checkedAt);
  if (!(start < stop && stop > now && checked <= now && now - checked < day)) return;
  if (open ? !['service_end', 'until_notice', 'approximate'].includes(String(endCondition))
    : !['day', 'minute'].includes(String(endPrecision))) return;
  const local = (time: number, minutes: boolean) => new Intl.DateTimeFormat('en-US', {
    timeZone: zone, month: 'short', day: 'numeric', year: 'numeric',
    ...(minutes && { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
  }).format(time);
  const first = local(start, startPrecision === 'minute');
  // Date-only upper bounds in the API are exclusive, including on DST changes.
  const last = open ? endCondition === 'service_end' ? 'end of service' : 'check the operator for the end date' :
    local(stop - (endPrecision === 'day' ? 1 : 0), endPrecision === 'minute');
  const uncertain = status === 'check_source' || now - checked >= day / 3 ||
    (open && start <= now && (endCondition !== 'service_end' || local(start, false) !== local(now, false)));
  return { key, href: url, title, publisher: issuer.name, checkedAt,
    range: (first === last ? first : first + ' – ' + last) + ' · ' + zone.replace(/_/g, ' '),
    status: uncertain ? 'Check with operator' : start > now ? 'Upcoming' : 'In effect',
    checked: local(checked, true) };
}
export function travelWindows(snapshot: unknown, now: Date): WindowCard[] {
  if (!object(snapshot) || snapshot.version !== 1 || !Array.isArray(snapshot.active) ||
    snapshot.active.length > 2000 || !(stamp(snapshot.generatedAt) <= +now)) return [];
  const result: WindowCard[] = [];
  const seen = new Set<string>();
  for (const raw of snapshot.active) {
    try {
      const row = card(raw, +now);
      if (row && !seen.has(row.key)) { result.push(row); seen.add(row.key); }
    } catch { /* Invalid timezone or field in one record cannot hide the archive. */ }
  }
  return result;
}
