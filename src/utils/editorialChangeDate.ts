import { articleDate } from '@/utils/articleDate';

// These edits were verified against the editor save and corresponding public API
// record. Do not use updatedAt for other posts: it also changes on bulk DB writes.
const verifiedEditorialEdits = new Map([
  ['https://www.thewandered.com/ukraine/etias-oboviazkovyi-dlia-hromadian-yaki-khochut-vidvidaty-krainy-yes-bez-vizy', '2026-11-21T12:36:47.996Z'],
  ['https://www.thewandered.com/poland/jak-wystawić-wizę-do-wietnamu-dla-obywateli-rp', '2026-11-21T12:39:02.206Z'],
]);

export function editorialChangeDate(url: string, explicitDate: unknown): string | undefined {
  let key = url;
  try { key = decodeURI(url); } catch { /* Keep literal percent signs. */ }
  const recorded = typeof explicitDate === 'string' ? articleDate(explicitDate) : undefined;
  const verified = verifiedEditorialEdits.get(key);
  return verified && (!recorded || verified > recorded) ? verified : recorded;
}
