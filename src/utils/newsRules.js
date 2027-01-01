// Shared by the isolated collector and the server-rendered page. No network or DOM dependencies.
const eastern = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' });

function clean(value) {
  return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
}

function words(value) {
  return clean(value).normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// SMRT publishes U+2019 in service announcement slugs. Validate the raw
// spelling before URL parsing could collapse dot segments or backslashes.
// Normalize just that character, so every card, citation and ID uses one URL.
const smrtPath = '/news-publications/newsroom/service-announcements/';
const smrtBase = 'https://www.smrt.com.sg' + smrtPath;
function smrtStoryUrl(value) {
  const path = value.split(/[?#]/, 1)[0];
  const raw = path.startsWith(smrtBase) ? path.slice(smrtBase.length)
    : path.startsWith(smrtPath) ? path.slice(smrtPath.length) : path;
  const slug = raw.replace(/’|%e2%80%99/gi, '%E2%80%99');
  if (smrtPath.length + slug.length > 450 ||
    !/^(?:[a-z0-9_-]|(?<=[a-z0-9])%E2%80%99(?=[a-z0-9]))+\/$/i.test(slug)) return null;
  return smrtBase + slug;
}

function storyUrl(source, value) {
  if (!clean(value)) return null;
  if (source.id === 'sgsmrt') return source.url === smrtBase ? smrtStoryUrl(value) : null;
  // The airlines operate separate newsroom and operational sites. Match
  // raw, complete operational URLs before parsing any relative newsroom
  // paths. A publisher never inherits another operator's second origin.
  if (value.length <= 600 && !/[\p{Cc}\p{Cf}]/u.test(value)) {
    if (source.id === 'cathay' && source.url === 'https://news.cathaypacific.com/feed/en' &&
      /^https:\/\/www\.cathaypacific\.com\/cx\/en_US\/latest-news\/[a-z0-9-]+\/[a-z0-9-]+\.html$/.test(value)) return value;
    if (source.id === 'delta' && source.url === 'https://news.delta.com/rss.xml' &&
      /^https:\/\/www\.delta\.com\/us\/en\/advisories\/[a-z0-9-]+\/[a-z0-9-]+$/.test(value)) return value;
  }
  try {
    const url = new URL(value, source.url);
    if (url.origin !== new URL(source.url).origin || url.username || url.password ||
      !/^\/[a-z0-9._/-]+$/i.test(url.pathname) || url.pathname.includes('//') ||
      url.pathname.length > 450 || url.pathname === new URL(source.url).pathname) return null;
    // These publishers identify stories by path. Discard campaigns, fragments and other query data.
    return url.origin + url.pathname;
  } catch { return null; }
}

// Paths on these allowlisted hosts identify documents. Campaign strings,
// fragments and optional trailing slashes do not. Never use a bare headline
// or slug as an identity across different dates, routes or publishers.
const syndicated = new Map([
  ['https://www.nnepra.com/amtrak-downeaster-celebrates-25-years-of-service',
    'https://media.amtrak.com/2026/12/amtrak-downeaster-celebrates-25-years-of-service'],
]);
function identity(url, _title) {
  const u = new URL(url);
  const path = u.pathname.replace(/\/$/, '');
  const canonical = u.origin + path;
  const keys = ['url:' + (syndicated.get(canonical) || canonical)];
  if (u.origin === 'https://www.beritajakarta.id') {
    const hit = /^\/en\/read\/(\d+)\//.exec(path);
    if (hit) keys.push('beritajakarta:' + hit[1]);
  }
  return keys;
}

function timely(item, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
  const date = Date.parse(item.date);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== item.date) return false;
  const age = (Date.parse(today) - date) / 86400000;
  if (age < 0) return false;
  // These are dated announcements, never live status. Shorter windows for transient news.
  if (/\b(high surf|weather warning|ground stop|evacuation|flash flood|emergency|closures?|closed|delays?|suspended)\b/i.test(item.title)) return age < 2;
  if (/\b(stadium|festival|concert|special trains?|sale|promo code)\b/i.test(item.title)) return age < 7;
  return age < 14;
}

module.exports = { clean, words, storyUrl, identity, eastern, timely };
