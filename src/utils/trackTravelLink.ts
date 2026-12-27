import { sendGAEvent } from '@next/third-parties/google';
import { mapGuides, mapHref } from '@/utils/mapGuides';
import { flightGuides } from '@/utils/flightGuides';
import { weatherGuides } from '@/utils/weatherGuides';

// Delegate within the article and forecast link groups. Leave navigation native.
export function trackTravelLink(event: React.MouseEvent<HTMLElement>) {
  if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
  if (!link || link.hasAttribute('download')) return;

  const { pathname, origin } = window.location;
  const returning = pathname === '/travel-resources' || pathname === '/global-weather';
  const map = mapGuides.find(item => pathname === item.article && link.href === origin + mapHref(item.id));
  if (map) {
    sendGAEvent('event', 'article_to_tool', {
      tool: 'map', action: 'guide', guide_path: map.article, stop_id: map.id, link_url: link.href,
    });
    return;
  }
  const flight = flightGuides.find(item => pathname === item.article && link.href === origin + item.href);
  if (flight) {
    sendGAEvent('event', 'article_to_tool', {
      tool: 'flights', action: 'guide', guide_path: flight.article, airport_code: flight.airport, link_url: link.href,
    });
    return;
  }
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
