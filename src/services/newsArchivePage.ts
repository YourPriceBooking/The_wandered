import { readEdition } from '@/services/newsEdition';
import { archiveSlice, PHOTO_CARDS, type NewsAddress, type NewsRow } from '@/utils/newsPagination';
import { hasNewsPhoto, newsArchive, newsCategories, storyLabel, type TravelStory } from '@/utils/travelNews';

type Published = TravelStory & { archived: boolean; autoPublished?: boolean };

function row(story: Published): NewsRow {
  const { id, title, category, published, archived, autoPublished } = story;
  return { id, title, category, published, archived, automatic: !!autoPublished, label: storyLabel(story) };
}

// Both the HTML and the incremental reader use the same public edition.
// Article bodies, sources and hidden entries stay on the server.
export async function readNewsPage(address: NewsAddress, after?: string) {
  const { stories: reports, details, now, complete } = await readEdition();
  const stories = newsArchive(reports, now);
  const batch = archiveSlice(stories, address, after);
  if (!batch && complete === false) throw new Error('Travel News is temporarily unavailable.');
  if (!batch) return;
  const { items, start, remaining } = batch;
  const cards = address.page === 1 ? items.slice(0, PHOTO_CARDS).map((story, i) => ({
    ...row(story), country: story.country,
    photo: hasNewsPhoto(story.photo) ? { src: story.photo.src, alt: story.photo.alt } : null,
    description: i < 2 ? details[story.id].description : undefined,
  })) : [];
  const rows = items.slice(cards.length).map(row);
  const categories = newsCategories.filter(cat => stories.some(s => s.category === cat));
  return { items, categories, start, cards, rows, remaining };
}
