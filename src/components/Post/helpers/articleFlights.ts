import { siteUrl } from '@/utils/articleUrl';
import { flightGuides } from '@/utils/flightGuides';

const placements = {
  JFK: {
    marker: 'https://www.jfkairport.com/alerts-advisories/terminal-6-opening',
    label: 'Check JFK departures and flight status',
  },
  YUL: {
    marker: 'https://www.stm.info/en/fares-pricing/747-yul-airport-centre-ville',
    label: 'Check arrivals at Montréal–Trudeau (YUL)',
  },
};

export function addArticleFlights(doc: Document, articleUrl?: string) {
  const guide = flightGuides.find(item => siteUrl + item.article === articleUrl);
  if (!guide) return;
  const { marker, label } = placements[guide.airport];
  // The Montréal bus and fare links share a URL in one paragraph. Ambiguity
  // across paragraphs or a link already present in the CMS cancels insertion.
  let placement: Element | null = null;
  for (const anchor of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = anchor.getAttribute('href');
    if (href === guide.href || href === siteUrl + guide.href) return;
    if (href !== marker) continue;
    const paragraph = anchor.closest('p');
    if (!paragraph || paragraph.parentElement !== doc.body || (placement && placement !== paragraph)) return;
    placement = paragraph;
  }
  if (!placement) return;

  const suggestion = doc.createElement('p');
  const link = doc.createElement('a');
  link.href = guide.href;
  link.textContent = label;
  suggestion.append(link, '.');
  placement.after(suggestion);
}
