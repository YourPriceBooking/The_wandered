import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import StructuredData from '@/components/StructuredData/StructuredData';
import { readNewsPage } from '@/services/newsArchivePage';
import { archiveHref, FIRST_CARDS, newsAddress, type NewsQuery } from '@/utils/newsPagination';
import { archivePath, newsPolicyPath } from '@/utils/travelNews';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import { archiveDescription, archiveSchema, archiveTitle, heroImage, newsDate, updatesPath } from '@/utils/newsArchive';
import PlanYourTrip from '../travel-resources/components/PlanYourTrip';
import ArchiveList, { ArchiveFilters } from './ArchiveList';
import { ReportLink } from './NewsLinks';
import Trail from './Trail';
import TravelWindows from './TravelWindows';
import { CardCredit, CardPhoto, Cover } from './NewsPhoto';
import s from './News.module.scss';
import a from './Archive.module.scss';

type Props = { searchParams: NewsQuery };

const readArchive = cache(async (category: NewsQuery['category'], number: NewsQuery['page']) => {
  const address = newsAddress({ category, page: number });
  if (!address) notFound();
  const { filter, page } = address;
  const path = archiveHref(filter, page);
  if (number === '1') permanentRedirect(path);
  const data = await readNewsPage(address);
  if (!data) notFound();
  const topic = filter === 'All News' ? 'Travel News' : filter;
  const name = topic + (page > 1 ? ' · Page ' + page : '');
  const description = path === archivePath ? archiveDescription :
    name + ' from The Wandered. Browse dated reports and practical advice for planning your trip.';
  return { ...address, ...data, path, name, description };
});

export async function generateMetadata({ searchParams }: Props) {
  const { items: [first], filter, name, description, path } = await readArchive(searchParams.category, searchParams.page);
  return pageMetadata({
    title: path === archivePath ? archiveTitle : name + ' | The Wandered', description, path,
    image: first ? heroImage(first) : socialImage('travel-resources', 'Travel resources'),
    index: filter === 'All News',
  });
}

export default async function TravelNewsPage({ searchParams }: Props) {
  const { items, filter, categories, name, path, description, cards, rows, page, start, remaining, active } =
    await readArchive(searchParams.category, searchParams.page);
  const features = cards.map((story, i) => (
    <li key={story.id}>
      <Cover choices={story.covers}>
        <ReportLink origin="archive" story={{ id: story.id, slug: story.slug, category: story.category }}>
          <CardPhoto placement={i < 2 ? 'feature' : i < FIRST_CARDS ? 'thumbnail' : 'card'} priority={i === 0} />
          <div>
            <div className={s.kicker}>
              <strong>{story.label}</strong><span>{story.country}</span>
            </div>
            <h2>{story.title}</h2>
            {story.description && <p>{story.description}</p>}
            <div className={s.date}>
              <time dateTime={story.published}>{newsDate(story.published)}</time>
              {story.automatic && ' · Published automatically'}
              {story.archived && ' · From the archive'}
            </div>
            <CardCredit />
          </div>
        </ReportLink>
      </Cover>
    </li>
  ));
  return (
    <main className={s.main} id="news-archive">
      <Trail section={path === archivePath ? undefined : { name, path }} />
      <StructuredData value={archiveSchema(items, path, name, description)} />
      <header className={s.masthead}>
        <div>
          <h1>{name}</h1>
          <p>Route changes, deals and park guides for travelers. <a href={newsPolicyPath}>How we use AI and check sources</a></p>
        </div>
        <a href={updatesPath}>Latest official updates <span aria-hidden="true">→</span></a>
      </header>
      {page === 1 && (filter === 'All News' || filter === 'Travel Alerts') && <TravelWindows items={active} />}
      <ArchiveFilters filter={filter} categories={categories} />
      {page > 1 && (
        <a className={a.previous} href={archiveHref(filter, page - 1)} rel="prev">← Newer stories</a>
      )}
      {features.length > 0 && <ol className={s.edition}>{features.slice(0, FIRST_CARDS)}</ol>}
      {features.length > FIRST_CARDS && (
        <ol className={a.medium} start={FIRST_CARDS + 1}>{features.slice(FIRST_CARDS)}</ol>
      )}
      <ArchiveList key={path} initial={{ rows, remaining }} start={start + cards.length} page={page} filter={filter} />
      <PlanYourTrip current="travel-news-trends" />
    </main>
  );
}
