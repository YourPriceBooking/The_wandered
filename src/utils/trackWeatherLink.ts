import { sendGAEvent } from '@next/third-parties/google';
import { weatherGuides } from '@/utils/weatherGuides';

// Delegate within the article and forecast link groups. Leave navigation native.
export function trackWeatherLink(event: React.MouseEvent<HTMLElement>) {
  if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
  if (!link || link.hasAttribute('download')) return;

  const { pathname, origin } = window.location;
  const returning = pathname === '/travel-resources';
  const guide = weatherGuides.find(item => returning
    ? link.href === origin + item.article
    : pathname === item.article && link.href === origin + item.forecast);
  if (guide) {
    sendGAEvent('event', returning ? 'tool_to_guide' : 'article_to_tool', {
      tool: 'weather', action: returning ? link.hostname : 'guide',
      guide_path: guide.article, stop_id: guide.stop, link_url: link.href,
    });
  } else if (returning && link.origin !== origin) {
    sendGAEvent('event', 'tool_source_click', { tool: 'weather', action: link.hostname });
  }
}
