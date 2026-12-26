'use client';

import { useState } from 'react';
import { newsCategories, type NewsFilter, type TravelStory } from '@/utils/travelNews';
import { trackNews } from '@/utils/trackNews';
import s from './News.module.scss';

type Entry = Pick<TravelStory, 'id' | 'category'> & { card: React.ReactNode };

export default function ArchiveList({ entries }: { entries: Entry[] }) {
  const [filter, setFilter] = useState<NewsFilter>('All News');
  const options: NewsFilter[] = ['All News', ...newsCategories.filter(cat => entries.some(item => item.category === cat))];
  const matches = entries.filter(entry => filter === 'All News' || entry.category === filter);
  return (
    <>
      <div className={s.filters} role="group" aria-label="Filter the news archive">
        {options.map(option => (
          <button key={option} type="button" aria-pressed={option === filter} onClick={() => {
            if (option === filter) return;
            setFilter(option);
            trackNews('news_archive_filter', option);
          }}>{option}</button>
        ))}
      </div>
      <div className={s.count} role="status">{matches.length} {matches.length === 1 ? 'story' : 'stories'}</div>
      <ol className={s.edition}>
        {matches.map(entry => <li key={entry.id}>{entry.card}</li>)}
      </ol>
    </>
  );
}
