import { timingSafeEqual } from 'node:crypto';
import { adminKey, dashboard, DeskError, edit } from '@/services/newsDesk.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const maxBytes = 64 * 1024;

async function command(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new DeskError('Expected JSON.', 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new DeskError('Missing request body.');
  const parts: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new DeskError('Request too large.', 413);
    }
    parts.push(Buffer.from(value));
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); }
  catch { throw new DeskError('Invalid JSON.'); }
}

async function handle(request: Request) {
  const origin = request.headers.get('origin');
  const allowed = process.env.TRAVEL_NEWS_ADMIN_ORIGIN || 'https://ypbooking.chost.com.ua';
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', Vary: 'Origin' });
  if (origin !== null) {
    if (origin !== allowed || !allowed.startsWith('https://')) return new Response(null, { status: 403, headers });
    headers.set('Access-Control-Allow-Origin', allowed);
  }
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    return new Response(null, { status: 204, headers });
  }
  const key = adminKey();
  if (!key) return Response.json({ error: 'The news desk is not configured.' }, { status: 503, headers });
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer ' + key);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ error: 'Enter a valid news desk key.' }, { status: 401, headers });
  }
  try {
    const data = request.method === 'GET' ? await dashboard() : await edit(await command(request));
    return Response.json(data, { headers });
  } catch (error) {
    if (error instanceof DeskError) return Response.json({ error: error.message }, { status: error.status, headers });
    return Response.json({ error: 'Unable to read or save the news desk. Check the server.' }, { status: 503, headers });
  }
}

export { handle as GET, handle as POST, handle as OPTIONS };
