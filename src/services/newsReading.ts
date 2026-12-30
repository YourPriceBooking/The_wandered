import 'server-only';
import { apiUrl } from '@/utils/url';
import { siteUrl } from '@/utils/articleUrl';
import type { getReport } from '@/utils/newsArchive';
import { matchReading, validateReading } from '@/utils/newsReadingRules.js';

// Only an active report page incurs this lookup. A deleted, renamed or
// unavailable article leaves the original words in place without a link.
export async function resolveReading(report: NonNullable<ReturnType<typeof getReport>>, now = new Date()) {
  const { story, reading, actions, sections } = report;
  if (!reading || !story.autoPublished || story.archived || story.category === 'Travel Alerts') return;
  const copy = { country: story.country, sections };
  const hint = validateReading(reading, copy);
  if (!hint || actions.some(link => link.href === hint.path)) return;
  try {
    const articleUrl = siteUrl + hint.path;
    const endpoint = new URL('api/post/get-by-url', apiUrl);
    endpoint.searchParams.set('articleUrl', articleUrl);
    const response = await fetch(endpoint, {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(1000),
      headers: { Accept: 'application/json' },
    });
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('application/json')) return;
    const post = (await response.json())?.result;
    if (post?._id !== hint.postId || post.articleUrl !== articleUrl ||
        typeof post.markup !== 'string' || !post.markup.trim()) return;
    const match = matchReading(post, copy, hint.anchor, now);
    if (!match || match.postId !== hint.postId || match.path !== hint.path || match.anchor !== hint.anchor ||
        match.section !== hint.section || match.paragraph !== hint.paragraph) return;
    const text = sections[hint.section].paragraphs[hint.paragraph];
    const start = text.indexOf(hint.anchor);
    if (start < 0) return;
    return { ...hint, before: text.slice(0, start), after: text.slice(start + hint.anchor.length) };
  } catch {
    return;
  }
}
