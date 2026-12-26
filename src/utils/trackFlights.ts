import { sendGAEvent } from '@next/third-parties/google';

type FlightEvent = 'flights_view' | 'airport_select' | 'airline_select' | 'flight_status_check' | 'tool_source_click';
type Codes = { airport_code?: string; airline_code?: string };

// Only use codes from a validated directory entry. Do not forward the search,
// flight number, form destination or outbound URL to custom events.
export function trackFlight(name: FlightEvent, action: string, codes: Codes = {}, provider?: string) {
  sendGAEvent('event', name, { tool: 'flights', action, ...codes, ...(provider && { provider }) });
}

// Mouse, keyboard and middle-click navigation stay native.
export function flightSource(action: string, codes?: Codes) {
  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
    trackFlight('tool_source_click', action, codes, event.currentTarget.hostname);
  }
  return { onClick: follow, onAuxClick: follow };
}
