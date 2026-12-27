import { readNewsPage } from '@/services/newsArchivePage';
import { newsAddress } from '@/utils/newsPagination';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const address = newsAddress(Object.fromEntries(params));
  const after = params.get('after');
  if (!address || address.page < 2 || !after || !/^[a-z0-9-]+$/.test(after) ||
    ['category', 'page', 'after'].some(key => params.getAll(key).length > 1)) {
    return new Response(null, { status: 400, headers });
  }
  let batch;
  try { batch = await readNewsPage(address, after); }
  catch { return new Response(null, { status: 503, headers }); }
  // If the reader's last story was withdrawn, offer a real HTML page instead.
  if (!batch) return new Response(null, { status: 409, headers });
  return Response.json({ rows: batch.rows, remaining: batch.remaining }, { headers });
}
