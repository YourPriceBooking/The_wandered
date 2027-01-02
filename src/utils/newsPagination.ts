import { archivePath, newsCategories, type NewsFilter, type TravelStory } from '@/utils/travelNews';

export const FIRST_CARDS = 8;
export const PHOTO_CARDS = FIRST_CARDS + 3;
export const NEWS_FIRST = PHOTO_CARDS + 10;
export const NEWS_BATCH = 50;

export type NewsQuery = { category?: string | string[]; page?: string | string[] };
export type NewsAddress = { filter: NewsFilter; page: number };
export type NewsRow = Pick<TravelStory, 'id' | 'slug' | 'title' | 'category' | 'published'> & {
  label: string; archived: boolean; automatic: boolean;
};
export type RowBatch = { rows: NewsRow[]; remaining: number };

const slug = (name: NewsFilter) => name.toLowerCase().replaceAll(' ', '-');

export function archiveHref(filter: NewsFilter, page = 1) {
  const query = new URLSearchParams();
  if (filter !== 'All News') query.set('category', slug(filter));
  if (page > 1) query.set('page', String(page));
  return archivePath + (query.toString() ? '?' + query : '');
}

export function newsAddress({ category, page = '1' }: NewsQuery): NewsAddress | undefined {
  const filter = category === undefined ? 'All News' : newsCategories.find(name => slug(name) === category);
  if (!filter || typeof page !== 'string' || !/^[1-9]\d{0,8}$/.test(page)) return;
  return { filter, page: Number(page) };
}

export function archiveSlice<T extends Pick<TravelStory, 'category' | 'id'>>(
  stories: T[], { filter, page }: NewsAddress, after?: string,
) {
  const matches = filter === 'All News' ? stories : stories.filter(story => story.category === filter);
  // A live reader may have opened the archive before a new report was published.
  // Continue from their last visible story. Standalone pages use stable offsets.
  let start = page === 1 ? 0 : NEWS_FIRST + (page - 2) * NEWS_BATCH;
  if (after !== undefined) {
    start = matches.findIndex(story => story.id === after) + 1;
    if (!start || page === 1) return;
  } else if (page > 1 && start >= matches.length) return;
  if (filter !== 'All News' && !matches.length) return;
  const items = matches.slice(start, start + (page === 1 ? NEWS_FIRST : NEWS_BATCH));
  return { items, start, remaining: matches.length - start - items.length };
}
