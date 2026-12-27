const { gzipSync } = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const load = require('../helpers/load-ts.cjs');

// Exercise the real cached inventory reader while keeping the other article
// fixtures and their archive totals independent of destination guide coverage.
module.exports = function seedGuides(directory) {
  const { articleCountries, siteUrl } = load('src/utils/articleUrl.ts');
  const { mapGuides } = load('src/utils/mapGuides.ts');
  const ids = {
    'new-york': '6b01affee75e067d28578ed4', montreal: '6b093e5f5effd9f1ed1de479',
    shenandoah: '6b0ecf93a46be544b80690d1', uluru: '6b2ad4c71eb376f88f540980', singapore: '6b2a83e71eb376f88f536dea',
  };
  const totals = Object.fromEntries(articleCountries.map(c => [c, 0]));
  const cards = [];
  function add(_id, article, heading) {
    const country = article.slice(1).includes('/') ? article.split('/')[1] : 'home';
    totals[country]++;
    cards.push({
      _id, articleUrl: siteUrl + article, heading, country, title: heading,
      publicationDate: '2026-01-02T00:00:00Z', changeDate: '', description: '', imageUrl: [],
      slug: '', author: '', markup: '',
    });
  }
  for (const guide of mapGuides) if (ids[guide.id]) add(ids[guide.id], guide.article, guide.title);
  add('new-guide', '/lisbon-weekend', 'A weekend in Lisbon');
  add('6b1413b0fde2876380da30c1', '/poland/guide-to-kyiv', '23 ciekawe miejsca w Kijowie');
  add('non-guide', '/service-update', 'Company update');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'guide-inventory.json.gz'), gzipSync(JSON.stringify({
    version: 1, generatedAt: new Date().toISOString(), data: { cards, totals, excluded: 0 },
  })));
};
