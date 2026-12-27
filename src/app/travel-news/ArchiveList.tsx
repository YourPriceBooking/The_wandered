'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { archiveHref, NEWS_BATCH, type NewsAddress, type RowBatch } from '@/utils/newsPagination';
import { type NewsFilter } from '@/utils/travelNews';
import { trackArchiveBatch, trackNews } from '@/utils/trackNews';
import { ReportLink } from './NewsLinks';
import s from './Archive.module.scss';

export function ArchiveFilters({ filter, categories }: { filter: NewsFilter; categories: NewsFilter[] }) {
  const options: NewsFilter[] = ['All News', ...categories];
  return (
    <nav className={s.filters} aria-label="Filter the news archive">
      {options.map(option => (
        <Link href={archiveHref(option)} key={option} prefetch={false} scroll={false}
          aria-current={option === filter ? 'page' : undefined}
          onClick={() => { if (option !== filter) trackNews('news_archive_filter', option); }}>
          {option}
        </Link>
      ))}
    </nav>
  );
}

const date = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
type Feed = RowBatch & { page: number };
class MissingCursor extends Error {}

function problem(error: unknown) {
  return error instanceof MissingCursor ? 'changed' : 'error';
}

async function append(feed: Feed, filter: NewsFilter, signal: AbortSignal): Promise<Feed> {
  const page = feed.page + 1;
  const url = new URL(archiveHref(filter, page), window.location.origin);
  url.searchParams.set('after', feed.rows[feed.rows.length - 1].id);
  const response = await fetch('/api/travel-news-archive' + url.search, { signal });
  if (response.status === 409) throw new MissingCursor();
  if (!response.ok) throw new Error('Archive unavailable');
  const batch: RowBatch = await response.json();
  const rows = feed.rows.concat(batch.rows);
  if (batch.rows.length > NEWS_BATCH || new Set(rows.map(row => row.id)).size !== rows.length ||
      !Number.isSafeInteger(batch.remaining) || batch.remaining < 0 ||
      (batch.remaining > 0 && batch.rows.length < NEWS_BATCH)) throw new Error('Archive changed');
  return { page, rows, remaining: batch.remaining };
}

export default function ArchiveList({ initial, start, filter, page }: NewsAddress & { initial: RowBatch; start: number }) {
  const [feed, setFeed] = useState<Feed>({ ...initial, page });
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'changed'>('idle');
  const request = useRef<AbortController | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const target = useRef<{ index: number } | { scrollY: number }>();
  const entry = archiveHref(filter, page);

  // The history entry stores depth and position only. Re-read public rows on Back
  // so withdrawn articles are never reintroduced from a local copy.
  useEffect(() => {
    const saved = window.history.state?.newsArchive;
    const controller = new AbortController();
    if (saved?.entry === entry && Number.isSafeInteger(saved.page) && saved.page > page &&
        Number.isFinite(saved.scrollY) && initial.remaining) {
      request.current = controller;
      setStatus('loading');
      const restore = async () => {
        let cursor = { ...initial, page };
        const end = Math.min(saved.page, page + Math.ceil(initial.remaining / NEWS_BATCH));
        while (cursor.page < end && cursor.remaining) {
          cursor = await append(cursor, filter, controller.signal);
        }
        if (controller.signal.aborted) return;
        target.current = { scrollY: saved.scrollY };
        setFeed(cursor);
        setStatus('idle');
      };
      void restore().catch(error => {
        if (!controller.signal.aborted) setStatus(problem(error));
      }).finally(() => {
        if (request.current === controller) request.current = null;
      });
    }
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [entry, filter, page, initial]);

  useEffect(() => {
    if (feed.page === page) return;
    function remember() {
      const newsArchive = { entry, page: feed.page, scrollY: window.scrollY };
      window.history.replaceState({ ...window.history.state, newsArchive }, '');
    }
    function leaving(e: Event) {
      if (e.target instanceof Element && e.target.closest('a[href]')) remember();
    }
    remember();
    document.addEventListener('click', leaving, true);
    window.addEventListener('pagehide', remember);
    return () => {
      document.removeEventListener('click', leaving, true);
      window.removeEventListener('pagehide', remember);
    };
  }, [entry, page, feed.page]);

  useLayoutEffect(() => {
    const next = target.current;
    target.current = undefined;
    if (!next) return;
    if ('scrollY' in next) window.scrollTo(0, next.scrollY);
    else {
      const first = list.current?.children[next.index]?.querySelector('a');
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: 'start' });
    }
  }, [feed]);

  async function showMore(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    try {
      const next = await append(feed, filter, controller.signal);
      if (controller.signal.aborted) return;
      target.current = { index: feed.rows.length };
      setFeed(next);
      setStatus('idle');
      trackArchiveBatch(filter, next.page, next.rows.length - feed.rows.length);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(problem(error));
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const shown = start + feed.rows.length;
  const total = shown + feed.remaining;
  const next = archiveHref(filter, feed.page + 1);
  const busy = status === 'loading';
  return (
    <>
      {feed.rows.length > 0 && (
        <section className={s.archive} aria-labelledby="more-stories">
          <h2 id="more-stories">{page === 1 ? 'More stories' : 'Earlier stories'}</h2>
          <ol ref={list} id="archive-rows" start={start + 1} aria-busy={busy}>
            {feed.rows.map(item => (
              <li key={item.id}>
                <ReportLink story={{ id: item.id, category: item.category }} origin="archive">
                  <time dateTime={item.published}>{date.format(new Date(item.published))}</time>
                  <div>
                    <h3>{item.title}</h3>
                    {item.automatic && <small>Published automatically</small>}
                    {item.archived && <small>From the archive</small>}
                  </div>
                  <strong>{item.label}</strong><span aria-hidden="true">→</span>
                </ReportLink>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className={s.pager}>
        <div role="status">
          {total ? <>Showing {page > 1 && (start + 1) + '–'}{shown} of {total} {total === 1 ? 'story' : 'stories'}</> : 'No stories yet.'}
        </div>
        {feed.remaining > 0 && status !== 'changed' && (
          <a href={next} rel="next" className={s.more} aria-controls="archive-rows" aria-disabled={busy || undefined}
            onClick={showMore}>
            {busy ? 'Loading…' : 'Show ' + Math.min(NEWS_BATCH, feed.remaining) + ' more'} <span aria-hidden="true">↓</span>
          </a>
        )}
        {status === 'changed' && (
          <p role="alert">The archive changed. <a href={archiveHref(filter)}>Refresh the list</a> to see the latest stories.</p>
        )}
        {status === 'error' && (
          <p role="alert">Couldn’t load more stories. Try again or <a href={next}>open the next page</a>.</p>
        )}
        {!feed.remaining && !!feed.rows.length && <a href="#news-archive">Back to top ↑</a>}
      </div>
    </>
  );
}
