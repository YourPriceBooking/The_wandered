import { sendGAEvent } from '@next/third-parties/google';
import type { NewsFilter, NewsLink, TravelStory } from '@/utils/travelNews';

export function trackNews(event: 'news_view' | 'news_filter' | 'news_show_more' | 'news_more_official' | 'news_archive_filter', category: NewsFilter) {
  sendGAEvent('event', event, { tool: 'news', news_category: category });
}

// Keep keyboard, modified and middle clicks native. Only editorial values go into events.
export function newsLink(story: Pick<TravelStory, 'id' | 'category'>, kind: NewsLink['kind'] | 'official', href: string, origin?: 'article') {
  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    const fields = { tool: 'news', ...(origin && { origin }), news_id: story.id, news_category: story.category };
    if (kind === 'source' || kind === 'official') {
      sendGAEvent('event', 'news_source_click', { ...fields, ...(kind === 'official' && { action: 'official' }), provider: new URL(href).hostname });
    } else if (kind === 'guide') {
      sendGAEvent('event', 'tool_to_guide', { ...fields, action: origin ? 'news_article' : 'news_card', guide_path: href });
    } else {
      sendGAEvent('event', 'news_tool_click', { ...fields, action: kind });
    }
  }
  return { onClick: follow, onAuxClick: follow };
}

export function newsNavigation(origin: 'feed' | 'archive' | 'related' | 'story', story?: Pick<TravelStory, 'id' | 'category'>) {
  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    sendGAEvent('event', story ? 'news_article_open' : 'news_archive_open', {
      tool: 'news', origin, ...(story && { news_id: story.id, news_category: story.category }),
    });
  }
  return { onClick: follow, onAuxClick: follow };
}

export function archiveTool(action: 'flights' | 'weather' | 'map' | 'guides' | 'resources') {
  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    sendGAEvent('event', 'news_tool_click', { tool: 'news', origin: 'archive', action });
  }
  return { onClick: follow, onAuxClick: follow };
}

export function trackArchiveBatch(category: NewsFilter, page: number, added: number) {
  sendGAEvent('event', 'news_archive_show_more', {
    tool: 'news', origin: 'archive', news_category: category, page_number: page, stories_added: added,
  });
}
