'use client';

import { useEffect, useRef, useState } from 'react';
import { coverChoices } from '@/utils/newsCovers';
import { archivePath, newsCategories, newsHref, newsSlug, newsPolicyPath, newsTitle, storyLabel, type NewsFilter, type OfficialNotice, type TravelStory } from '@/utils/travelNews';
import { newsLink, newsNavigation, trackNews } from '@/utils/trackNews';
import { CardPhoto, Cover, PhotoCredit } from '../../travel-news/NewsPhoto';
import shared from '../Travel-resources.module.scss';
import s from './NewsFeed.module.scss';

const filters: NewsFilter[] = ['All News', ...newsCategories];
const initialCount = 6;
const checkTime = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone: 'UTC',
});
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
// A separate tab opens the exact preset even if the reader changed a selection on this page.
function newTab(label: string) {
  return { target: '_blank', rel: 'noopener noreferrer', 'aria-label': label + ' (opens in a new tab)' };
}

function NewsCards({ stories }: { stories: TravelStory[] }) {
  return (
    <div className={s.cards}>
      {stories.map(story => {
        const { id, title, source } = story;
        return (
          <article key={id} id={'news-' + newsSlug(story)}>
            <Cover choices={coverChoices(story)}>
              <CardPhoto placement="card" />
              <div className={s.body}>
                <div className={s.meta}>
                  <strong>{storyLabel(story)}</strong>
                  <span>{story.country}</span>
                </div>
                <h3><a href={newsHref(story)} {...newsNavigation('feed', story)}>{title}</a></h3>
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
                      {source.updated ? 'Source updated ' : 'Source published '}{dateFormat.format(new Date(source.date))}
                    </time>
                  </div>
                  <PhotoCredit />
                  {story.autoPublished && <a href={newsPolicyPath}>Drafted with AI · Published automatically</a>}
                </footer>
              </div>
            </Cover>
          </article>
        );
      })}
    </div>
  );
}

function NoticeList({ notices }: { notices: OfficialNotice[] }) {
  return (
    <ul className={s.notices}>
      {notices.map(notice => (
        <li key={notice.id} data-checked-at={notice.checkedAt}>
          <a href={notice.href} {...newTab(notice.title)} {...newsLink(notice, 'official', notice.href)}>
            <div>
              <strong>{notice.category}</strong>
              <span>{notice.publisher}</span>
              <time dateTime={notice.date}>
                {notice.updated && 'Updated '}{dateFormat.format(new Date(notice.date))}
              </time>
            </div>
            <span>{notice.title} <span aria-hidden="true">↗︎</span></span>
          </a>
          {notice.urgent && <>
            {notice.periods?.map(({ status, range }, index) => (
              <p key={index}><strong>{status}</strong> · {range}</p>
            ))}
            <small>Checked <time dateTime={notice.checkedAt}>{checkTime.format(new Date(notice.checkedAt))}</time></small>
          </>}
        </li>
      ))}
    </ul>
  );
}

function OfficialUpdates({ notices, category }: { notices: OfficialNotice[]; category: NewsFilter }) {
  const priority = notices.filter(item => item.urgent);
  const regular = notices.filter(item => !item.urgent);
  const remaining = regular.length - 3;
  return (
    <section aria-labelledby="official-news-title" className={s.official}>
      <h3 id="official-news-title">Official updates</h3>
      {priority.length > 0 && <>
        <h4>Time-sensitive notices</h4>
        <NoticeList notices={priority} />
      </>}
      {regular.length > 0 && <>
        {priority.length > 0 && <h4>Other official updates</h4>}
        <NoticeList notices={regular.slice(0, 3)} />
      </>}
      {remaining > 0 && (
        <details key={category}>
          <summary onClick={event => {
            if (!event.currentTarget.closest('details')?.open) trackNews('news_more_official', category);
          }}>
            <span>More official updates ({remaining})</span><span>Fewer official updates</span>
          </summary>
          <NoticeList notices={regular.slice(3)} />
        </details>
      )}
    </section>
  );
}

export default function NewsFeed({ stories, notices, scan, issues }: {
  stories: TravelStory[]; notices: OfficialNotice[]; scan?: string; issues?: string;
}) {
  const [category, setCategory] = useState<NewsFilter>('All News');
  const section = useRef<HTMLElement>(null);
  const matches = category === 'All News' ? stories : stories.filter(item => item.category === category);

  const updates = category === 'All News' ? notices : notices.filter(item => item.category === category);
  const count = matches.length + updates.length;
  const hasNews = stories.length + notices.length > 0;

  useEffect(() => {
    if (!section.current || !hasNews || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      trackNews('news_view', 'All News');
    });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [hasNews]);

  return (
    <section id="travel-news-trends" data-news-scan={scan} data-news-issues={issues} ref={section} aria-labelledby="travel-news-trends-title" className={s.feed}>
      <div className={s.heading}>
        <h2 id="travel-news-trends-title" className={shared.title}>{newsTitle}</h2>
        <a href={archivePath} {...newsNavigation('feed')}>Travel news archive <span aria-hidden="true">→</span></a>
      </div>
      {hasNews ? (
        <>
          <p className={shared.description}>
            Official updates link directly to the publisher. Our stories and guides open on The Wandered.
            Dates here refer to the original sources. <a href={newsPolicyPath}>How we use AI and check sources</a>
          </p>
          <div className={s.filters} role="group" aria-label="Filter travel news">
            {filters.map(filter => (
              <button type="button" key={filter} aria-pressed={category === filter}
                disabled={filter !== 'All News' && ![...stories, ...notices].some(item => item.category === filter)}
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
            {category} · {count} {count === 1 ? 'update' : 'updates'}
          </div>
          {updates.length > 0 && <OfficialUpdates notices={updates} category={category} />}
          {matches.length > 0 && <NewsCards stories={matches.slice(0, initialCount)} />}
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
