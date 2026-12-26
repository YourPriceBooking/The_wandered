import { sendGAEvent } from '@next/third-parties/google';
import type { MapGuide } from '@/utils/mapGuides';

type MapEvent = 'map_view' | 'map_guide_open' | 'tool_to_guide' | 'map_city_select' | 'map_compare' | 'map_action';

// Use fixed action names and published guide identifiers only. Search text,
// user-selected coordinates, route pairs and the current URL stay out of GA4.
export function trackMap(event: MapEvent, action: string, guide?: MapGuide) {
  sendGAEvent('event', event, {
    tool: 'map', action, ...(guide && { stop_id: guide.id, guide_path: guide.article }),
  });
}

export function openMapPin(guide: MapGuide) {
  trackMap('map_guide_open', 'pin', guide);
}

export function readMapPopup(guide: MapGuide) {
  trackMap('tool_to_guide', 'popup', guide);
}
