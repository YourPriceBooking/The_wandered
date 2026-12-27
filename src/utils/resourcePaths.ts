// Dashboard fragment and illustration IDs remain stable for existing article links.
export const resourcePaths = {
  'live-flights-map': '/live-flights-map',
  'global-weather': '/global-weather',
  'travel-news-trends': '/travel-news',
  'explore-world-map': '/explore-world-map',
  'map-guides': '/travel-guides',
} as const;

export function airportHref(code: string, standalone: boolean) {
  return standalone ? resourcePaths['live-flights-map'] + '?airport=' + code
    : '/travel-resources?airport=' + code + '#live-flights-map';
}
