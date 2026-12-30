'use strict';

// Shared verbatim by the worker and the rendering server. A phrase is a span
// of already approved prose, never model-supplied markup, a slug or a URL.
const origin = 'https://www.thewandered.com';
const sections = new Set(['home', 'usa', 'canada', 'australia', 'singapore', 'ukraine', 'poland', 'uncharted-planet']);
const reserved = new Set([...sections, 'adminka', 'api', 'api-docs', 'authors', 'blog', 'en',
  'sitemaps', 'private-policy', 'terms-conditions-users', 'daily-journal-of-your-price-booking-service-history',
  'travel-resources', 'travel-news', 'global-weather', 'live-flights-map', 'explore-world-map', 'travel-guides',
  'wandered-posts', 'public-transport-in-new-york-city-a-2023-travelq-guide', 'public-transport-in-new-york-city-2027']);
const key = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
  .replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const contains = (text, value) => (' ' + key(text) + ' ').includes(' ' + key(value) + ' ');
const objectId = /^[a-f0-9]{24}$/;
const word = /[\p{L}\p{M}\p{N}_’'-]/u;
const excluded = /\b(?:giveaway|discount|coupon|promo code|sale|deals?|black friday|limited time|this weekend|for free through|launch in|your price booking|gptiti|breaking news|withdrawn|closed|closure|emergency|safety|laws?|visa|immigration|health|cannabis|warning|advisory)\b/i;
const dated = /\b(?:today|tomorrow|yesterday|through (?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) \d{1,2}\b)/i;
const feature = /\b(?:airports?|airtrain|bridges?|boardwalk|botanic gardens|bus terminal|cable car|castle|cathedral|cruise terminal|express|falls|ferr(?:y|ies)|gardens|gallery|galleries|harbou?r|islands?|lakes?|lighthouse|market|metro|monument|mount|mountains?|museums?|observatory|palace|parks?|pier|rail(?:way)?|river|road|shuttle|skyline drive|station|statue|subway|temple|terminal|theat(?:re|er)|tower|trails?|train|tram|zoo)\b/i;
const generic = /^(?:a|an|the|of|at|in|on|from|into|and|to|for|by|local|public|free|new|old|main|national|international|domestic|regional|central|city|hotel|service|transport|travel|transit|passenger|visitors?|operating|last|first|return|trip|hours?|tickets?|schedule|departures?|arrivals?|access|ride|opening|routes?|shuttle|bus|car|lines?)$/i;

// Reviewed exceptions for names not captured by the feature vocabulary.
// A reviewed name must still be present in the current card and news copy.
const distinctive = new Set(['grand canyon', 'cape tribulation', 'mammoth cave', 'hotel de glace', 'old montreal']);
function named(anchor) {
  if (typeof anchor !== 'string' || anchor.length < 6 || anchor.length > 80 ||
      !/^\p{L}[\p{L}\p{M}’'-]*(?: \p{L}[\p{L}\p{M}’'-]*){1,5}$/u.test(anchor)) return false;
  const text = key(anchor);
  if (excluded.test(text) || /^(?:a|an|the|at|in|on|from|to|by|for) /.test(text) ||
      / (?:the|of|at|in|on|and|from|to|by|for)$/.test(text)) return false;
  return distinctive.has(text) || (feature.test(text) && anchor.split(' ').some(token =>
    /^\p{Lu}/u.test(token) && !generic.test(key(token)) && !feature.test(key(token))));
}

function locate(copy, anchor) {
  if (!named(anchor) || !Array.isArray(copy?.sections)) return;
  let found;
  for (const [section, part] of copy.sections.entries()) {
    if (!Array.isArray(part?.paragraphs)) return;
    for (const [paragraph, text] of part.paragraphs.entries()) {
      if (typeof text !== 'string' || text.length > 1200) return;
      const i = text.indexOf(anchor);
      if (i < 0) continue;
      // Never split a longer word, quote, link, or a repeated/ambiguous span.
      if (found || text.lastIndexOf(anchor) !== i || /["“”«»‘]|(?:^|\s)'|https?:|www\.|[<>\[\]]/iu.test(text) ||
          word.test(text[i - 1] || '') || word.test(text[i + anchor.length] || '')) return;
      found = { section, paragraph, anchor };
    }
  }
  return found;
}

function articlePath(path) {
  if (typeof path !== 'string' || path.length > 240 || !/^\/(?:[a-z-]+\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) return;
  const parts = path.slice(1).split('/');
  const section = parts.length === 1 ? 'home' : parts[0];
  if ((parts.length === 2 && section === 'home') || !sections.has(section) || reserved.has(parts.at(-1))) return;
  return section;
}

function validateReading(value, copy) {
  if (!value || typeof value.postId !== 'string' || !objectId.test(value.postId) || !articlePath(value.path)) return;
  const span = locate(copy, value.anchor);
  if (!span || value.section !== span.section || value.paragraph !== span.paragraph) return;
  return { ...span, postId: value.postId, path: value.path };
}

function matchReading(target, copy, anchor, now) {
  if (!target || typeof target._id !== 'string' || !objectId.test(target._id) ||
      typeof target.heading !== 'string' || !target.heading.trim() || target.heading.length > 220 ||
      typeof target.articleUrl !== 'string' || !target.articleUrl.startsWith(origin + '/') ||
      typeof target.publicationDate !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{3})?Z)?$/.test(target.publicationDate) ||
      !Number.isFinite(Date.parse(target.publicationDate)) || !(Date.parse(target.publicationDate) <= +now) ||
      new Date(target.publicationDate).toISOString().slice(0, 10) !== target.publicationDate.slice(0, 10) ||
      target.draft || target.deleted || target.hidden || target.noindex || target.published === false ||
      target.isPublished === false || target.deletedAt || (target.status && target.status !== 'published') ||
      (target.markup !== undefined && (typeof target.markup !== 'string' || !target.markup.trim()))) return;
  const path = target.articleUrl.slice(origin.length);
  const section = articlePath(path);
  if (!section || section !== target.country || typeof copy?.country !== 'string') return;
  const region = /^(?:U\.?S\.?(?:A\.?)?|United States(?: of America)?)$/i.test(copy.country) ? 'usa' : key(copy.country);
  const heading = target.heading;
  const description = typeof target.description === 'string' ? target.description.slice(0, 480) : '';
  const label = key(heading);
  const years = label.match(/\b(?:19|20)\d{2}\b/g) || [];
  if (!region || excluded.test(label) || dated.test(label) ||
      (years.length && Math.max(...years.map(Number)) < now.getUTCFullYear())) return;
  const span = locate(copy, anchor);
  if (!span || (!contains(heading, anchor) && !contains(description, anchor))) return;
  if (section !== region) {
    const crossBorder = section === 'singapore' && region === 'malaysia' &&
      path === '/singapore/singapore-to-malaysia-train-guide' && key(anchor) === 'shuttle tebrau';
    const general = ['home', 'uncharted-planet'].includes(section) &&
      (contains(heading + ' ' + description, region === 'usa' ? 'United States' : region) ||
       (region === 'usa' && path === '/8-days-on-the-river-in-the-grand-canyon' && key(anchor) === 'grand canyon'));
    if (!crossBorder && !general) return;
  }
  return { ...span, postId: target._id, path };
}

module.exports = { validateReading, matchReading, locate, contains };
