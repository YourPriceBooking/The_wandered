import { createArticleListService } from '@/services/articleListService';
import { articleCountries, canonicalArticleUrl } from '@/utils/articleUrl';
import { articleThumbnail } from '@/utils/normalizeImageUrl';

const getLeadPage = createArticleListService({
  fetcher: (url, options) => fetch(url, options),
  pageSize: 1,
  maxEntries: articleCountries.length,
  timeoutMs: 3000,
});

export async function getSectionHighlights(currentSection: string) {
  const others = articleCountries.filter(section => section !== currentSection);
  const leads = await Promise.all(others.map(async section => {
    try {
      const { result: [post] } = await getLeadPage({ country: section, page: 1 });
      if (!post || post.country !== section) return;
      const href = canonicalArticleUrl(post.articleUrl, section);
      if (href) return { section, href, heading: post.heading, image: articleThumbnail(post.imageUrl) };
    } catch {
      // Each section is optional. Keep the feed and the other leads available.
    }
  }));
  return leads.filter((lead): lead is NonNullable<typeof lead> => lead !== undefined);
}
