'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { newsCategories, newsTitle, type NewsFilter, type TravelStory } from '@/utils/travelNews';
import { newsLink, trackNews } from '@/utils/trackNews';
import shared from '../Travel-resources.module.scss';
import s from './NewsFeed.module.scss';

const filters: NewsFilter[] = ['All News', ...newsCategories];
const initialCount = 6;
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
// A separate tab opens the exact preset even if the reader changed a selection on this page.
function newTab(label: string) {
  return { target: '_blank', rel: 'noopener noreferrer', 'aria-label': label + ' (opens in a new tab)' };
}

function NewsCards({ stories }: { stories: TravelStory[] }) {
  return (
    <div className={s.cards}>
      {stories.map(story => {
        const { id, title, photo, source } = story;
        return (
          <article key={id} id={'news-' + id}>
            <Image unoptimized loading="lazy" src={photo.src} width={640} height={320} alt={photo.alt} />
            <div className={s.body}>
              <div className={s.meta}>
                <strong>{story.category}</strong>
                <span>{story.country}</span>
              </div>
              <h3>{title}</h3>
              <p>{story.summary}</p>
              <div className={s.links}>
                {story.links.map(({ href, label, kind }) => (
                  <a href={href} key={href} {...(kind !== 'guide' && newTab(label))} {...newsLink(story, kind, href)}>
                    {label}{kind !== 'guide' && <span aria-hidden="true"> ↗︎</span>}
                  </a>
                ))}
              </div>
              <footer>
                <div className={s.source}>
                  <a href={source.href} {...newTab('Source · ' + source.name)} {...newsLink(story, 'source', source.href)}>
                    {source.name} <span aria-hidden="true">↗︎</span>
                  </a>
                  <time dateTime={source.date}>
                    {source.updated && 'Updated '}{dateFormat.format(new Date(source.date))}
                  </time>
                </div>
                Photo by <a href={photo.href} {...newTab('Photo by ' + photo.credit)}>{photo.credit}</a>
              </footer>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function NewsFeed({ stories }: { stories: TravelStory[] }) {
  const [category, setCategory] = useState<NewsFilter>('All News');
  const section = useRef<HTMLElement>(null);
  const matches = category === 'All News' ? stories : stories.filter(item => item.category === category);

  useEffect(() => {
    if (!section.current || !stories.length || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      trackNews('news_view', 'All News');
    });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [stories.length]);

  return (
    <section id="travel-news-trends" ref={section} aria-labelledby="travel-news-trends-title" className={s.feed}>
      <h2 id="travel-news-trends-title" className={shared.title}>{newsTitle}</h2>
      {stories.length ? (
        <>
          <p className={shared.description}>
            Plan around route changes, park closures and limited-time deals. Dates refer to the original announcements
            or updates. Check the linked sources before you travel.
          </p>
          <div className={s.filters} role="group" aria-label="Filter travel news">
            {filters.map(filter => (
              <button type="button" key={filter} aria-pressed={category === filter}
                disabled={filter !== 'All News' && !stories.some(item => item.category === filter)}
                onClick={() => {
                  if (category === filter) return;
                  setCategory(filter);
                  trackNews('news_filter', filter);
                }}>
                {filter}
              </button>
            ))}
          </div>
          <div role="status" className={s.status}>
            {category} · {matches.length} {matches.length === 1 ? 'story' : 'stories'}
          </div>
          <NewsCards stories={matches.slice(0, initialCount)} />
          {matches.length > initialCount && (
            <details key={category}>
              <summary onClick={event => {
                if (!event.currentTarget.closest('details')?.open) trackNews('news_show_more', category);
              }}>
                <span>Show more news</span><span>Show fewer stories</span>
              </summary>
              <NewsCards stories={matches.slice(initialCount)} />
            </details>
          )}
        </>
      ) : (
        <p>No current updates. Check the <a href="#live-flights-map">flight tracker</a> or
          the <a href="#global-weather">local forecast</a> for your trip.</p>
      )}
    </section>
  );
}
