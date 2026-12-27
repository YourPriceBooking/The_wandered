import type { postData } from '@/types/postTypes';
import { createArticleListService } from '@/services/articleListService';
import { mapConcurrent } from '@/services/seo/articleArchive';
import { readSnapshot, writeSnapshot, type Snapshot } from '@/services/seo/persistentCache';
import { articleCountries, canonicalArticleUrl } from '@/utils/articleUrl';
import { articleDate } from '@/utils/articleDate';
import { articleThumbnail, normalizeImageUrl } from '@/utils/normalizeImageUrl';
import { ARTICLE_PAGE_SIZE } from '@/utils/pagination';

const key = 'guide-inventory';
const ttl = 15 * 60_000;
const maxPages = 100;
type Inventory = { cards: postData[]; totals: Record<string, number>; excluded: number };
let current: Snapshot<Inventory> | undefined;
let pending: Promise<postData[]> | undefined;
let retryAfter = 0;

// get-all is the public archive. Apply the same publication cutoff as section highlights.
function publicUrl(post: postData, country: string, asOf: string) {
  if (!post || post.country !== country || typeof post._id !== 'string' || !post._id.trim() ||
      typeof post.heading !== 'string' || !post.heading.trim() || typeof post.publicationDate !== 'string') return;
  const published = articleDate(post.publicationDate);
  if (!published || published > asOf) return;
  return canonicalArticleUrl(post.articleUrl, country);
}

function hero(post: postData) {
  const image = normalizeImageUrl(post.imageUrl)[0];
  if (!image || typeof image.url !== 'string') return [];
  const url = articleThumbnail([image]);
  if (url === '/no-photo.webp') return [];
  const text = (value: unknown) => typeof value === 'string' ? value : null;
  return [{ url, id: text(image.id), context: { alt: text(image.context.alt), caption: text(image.context.caption) } }];
}

function validInventory(value: unknown): value is Inventory {
  const data = value as Inventory;
  if (!data || !Array.isArray(data.cards) || !data.cards.length || !data.totals ||
      !Number.isSafeInteger(data.excluded) || data.excluded < 0) return false;
  const sections = new Set<string>(articleCountries);
  if (Object.keys(data.totals).length !== sections.size || articleCountries.some(section => {
    const count = data.totals[section];
    return !Number.isSafeInteger(count) || count < 0 || count > ARTICLE_PAGE_SIZE * maxPages;
  })) return false;
  if (Object.values(data.totals).reduce((a, b) => a + b, 0) !== data.cards.length + data.excluded) return false;
  const asOf = new Date(Date.now()).toISOString();
  const ids = new Set<string>(), urls = new Set<string>();
  return data.cards.every(post => {
    if (!post || !sections.has(post.country) || typeof post.articleUrl !== 'string' ||
        publicUrl(post, post.country, asOf) !== post.articleUrl || ids.has(post._id) || urls.has(post.articleUrl) ||
        post.markup !== '' || !Array.isArray(post.imageUrl) || post.imageUrl.length > 1 ||
        ![post.description, post.title, post.author, post.changeDate, post.slug].every(field => typeof field === 'string')) return false;
    ids.add(post._id);
    urls.add(post.articleUrl);
    return true;
  });
}

async function collect(): Promise<Inventory> {
  const asOf = new Date(Date.now()).toISOString();
  const deadline = AbortSignal.timeout(8_000);
  // Never combine cached list pages from different refreshes. The list service checks
  // the raw page length against total before skipping malformed cards and stripping bodies.
  const list = createArticleListService({
    pageSize: ARTICLE_PAGE_SIZE, ttlMs: 0, skipInvalidCards: true, timeoutMs: 4_000,
    fetcher: (url, options) => fetch(url, {
      ...options, signal: options?.signal ? AbortSignal.any([deadline, options.signal]) : deadline,
    }),
  });
  const groups = await mapConcurrent([...articleCountries], 3, async country => {
    const first = await list({ country, page: 1 });
    const pages = Math.ceil(first.total / ARTICLE_PAGE_SIZE);
    if (pages > maxPages) throw new Error('Guide inventory exceeds page budget');
    const posts = first.result;
    for (let page = 2; page <= pages; page++) {
      deadline.throwIfAborted();
      const next = await list({ country, page });
      if (next.total !== first.total) throw new Error('Article archive changed during guide refresh');
      posts.push(...next.result);
    }
    return { country, posts, total: first.total };
  });

  const cards: postData[] = [];
  const totals: Record<string, number> = {};
  const ids = new Set<string>(), urls = new Set<string>();
  let count = 0;
  for (const { country, posts, total } of groups) {
    totals[country] = total;
    count += total;
    for (const post of posts) {
      const articleUrl = publicUrl(post, country, asOf);
      if (!articleUrl || ids.has(post._id) || urls.has(articleUrl)) continue;
      cards.push({ ...post, articleUrl, imageUrl: hero(post) });
      ids.add(post._id);
      urls.add(articleUrl);
    }
  }
  if (!cards.length) throw new Error('No public articles returned for the guide inventory');
  return { cards, totals, excluded: count - cards.length };
}

async function refresh() {
  if (!current) current = await readSnapshot(key, validInventory);
  if (current && Date.now() - Date.parse(current.generatedAt) < ttl) return current.data.cards;
  try {
    const data = await collect();
    current = { version: 1, generatedAt: new Date(Date.now()).toISOString(), data };
    await writeSnapshot(key, current).catch(() => console.warn('[guides] Could not save the public article inventory'));
    return data.cards;
  } catch (error) {
    retryAfter = Date.now() + 60_000;
    console.warn('[guides] Public article inventory refresh failed');
    if (!current) throw error;
    return current.data.cards;
  }
}

export async function guideInventory(): Promise<postData[]> {
  if (current && Date.now() - Date.parse(current.generatedAt) < ttl) return current.data.cards;
  if (Date.now() < retryAfter) {
    if (current) return current.data.cards;
    throw new Error('Guide inventory is temporarily unavailable');
  }
  pending ??= refresh().finally(() => { pending = undefined; });
  return pending;
}
