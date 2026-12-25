import { siteUrl } from '@/utils/articleUrl';
import { weatherGuides } from '@/utils/weatherGuides';

const placements = {
  'big-meadows': {
    marker: 'https://www.nps.gov/shen/planyourvisit/driving-skyline-drive.htm',
    before: 'Stopping near mile 51? ',
    link: 'Compare morning and afternoon forecasts for Big Meadows',
    after: '.',
  },
  'mount-royal': {
    marker: 'https://montreal.ca/en/places/kondiaronk-lookout',
    before: '',
    link: 'Check the Mount Royal forecast',
    after: ' to decide whether to visit the lookout or Jean-Talon Market first.',
  },
};

export function addArticleForecast(doc: Document, articleUrl?: string) {
  const guide = weatherGuides.find(item => siteUrl + item.article === articleUrl);
  if (!guide) return;

  // Keep editorial links intact. Skip insertion if the CMS already has the
  // forecast or if an edit makes the original placement ambiguous.
  const { marker, before, link, after } = placements[guide.stop];
  const anchors = Array.from(doc.querySelectorAll('a[href]'));
  if (anchors.some(a => {
    const href = a.getAttribute('href');
    return href === guide.forecast || href === siteUrl + guide.forecast;
  })) return;
  const markers = anchors.filter(a => a.getAttribute('href') === marker);
  if (markers.length !== 1) return;
  const paragraph = markers[0].closest('p');
  if (!paragraph || paragraph.parentElement !== doc.body) return;

  const suggestion = doc.createElement('p');
  const forecast = doc.createElement('a');
  forecast.href = guide.forecast;
  forecast.textContent = link;
  suggestion.append(before, forecast, after);
  paragraph.after(suggestion);
}
