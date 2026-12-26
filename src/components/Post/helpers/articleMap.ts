import { siteUrl } from '@/utils/articleUrl';
import { mapGuides, mapHref } from '@/utils/mapGuides';

// Each reference identifies a paragraph in the published guide. Keep these
// independent from the airport and weather links, including on shared pages.
const markers: Record<string, string> = {
  'new-york': 'https://www.mta.info/fares-tolls/subway-bus',
  montreal: 'https://pacmusee.qc.ca/en/plan-your-visit/hours-and-rates/',
  shenandoah: 'https://www.nps.gov/shen/planyourvisit/conditions.htm',
  uluru: 'https://www.ayersrockresort.com.au/plan/getting-here',
  daintree: 'https://parks.qld.gov.au/parks/daintree/journeys/dubuji-boardwalk',
  singapore: 'https://journey.smrt.com.sg/',
};

export function addArticleMapLinks(doc: Document, articleUrl?: string) {
  const stops = mapGuides.filter(guide => siteUrl + guide.article === articleUrl);
  if (!stops.length) return;
  const anchors = Array.from(doc.querySelectorAll('a[href]'));
  for (const stop of stops) {
    const marker = markers[stop.id];
    if (!marker) continue;
    const href = mapHref(stop.id);
    if (anchors.some(a => a.getAttribute('href') === href || a.getAttribute('href') === siteUrl + href)) continue;
    const matches = anchors.filter(a => a.getAttribute('href') === marker);
    if (matches.length !== 1) continue;
    const paragraph = matches[0].closest('p');
    if (!paragraph || paragraph.parentElement !== doc.body) continue;

    const suggestion = doc.createElement('p');
    const link = doc.createElement('a');
    link.href = href;
    link.textContent = 'View ' + stop.label + ' on the map';
    suggestion.append(link, '.');
    paragraph.after(suggestion);
  }
}
