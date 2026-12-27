import { sendGAEvent } from '@next/third-parties/google';

type Destination = 'flights' | 'weather' | 'map' | 'guides' | 'resources' | 'news';

// Keep existing news reports intact and send only fixed tool names, never a search or URL.
export function tripLink(origin: Destination, action: Destination) {
  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    if (origin === 'news') {
      sendGAEvent('event', 'news_tool_click', { tool: 'news', origin: 'archive', action });
    } else {
      sendGAEvent('event', 'travel_tool_click', { tool: origin, origin: 'plan_trip', action });
    }
  }
  return { onClick: follow, onAuxClick: follow };
}
