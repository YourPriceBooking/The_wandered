import Image from 'next/image';
import StructuredData from '@/components/StructuredData/StructuredData';
import { travelNews } from '@/defaultData/travelNews';
import { archivePath, newsArchive, newsPolicyPath, storyLabel } from '@/utils/travelNews';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import { archiveDescription, archiveSchema, archiveTitle, details, heroImage, newsDate, updatesPath } from '@/utils/newsArchive';
import ArchiveList from './ArchiveList';
import { ReportLink } from './NewsLinks';
import Trail from './Trail';
import s from './News.module.scss';

export function generateMetadata() {
  const [first] = newsArchive(travelNews);
  return pageMetadata({
    title: archiveTitle, description: archiveDescription, path: archivePath,
    image: first ? heroImage(first) : socialImage('travel-resources', 'Travel resources'),
  });
}

export default function TravelNewsPage() {
  const stories = newsArchive(travelNews);
  return (
    <main className={s.main}>
      <Trail />
      <StructuredData value={archiveSchema(stories)} />
      <header className={s.masthead}>
        <div>
          <h1>Travel News</h1>
          <p>Route changes, deals and park guides for travelers. <a href={newsPolicyPath}>How we use AI and check sources</a></p>
        </div>
        <a href={updatesPath}>Latest official updates <span aria-hidden="true">→</span></a>
      </header>
      <ArchiveList entries={stories.map((story, i) => ({
        id: story.id, category: story.category,
        card: (
          <ReportLink origin="archive" story={{ id: story.id, category: story.category }}>
            <Image unoptimized priority={i === 0} src={story.photo.src} alt={story.photo.alt} width={640} height={320} />
            <div>
              <div className={s.kicker}>
                <strong>{storyLabel(story)}</strong><span>{story.country}</span>
              </div>
              <h2>{story.title}</h2>
              <p>{details[story.id].description}</p>
              <div className={s.date}>
                <time dateTime={story.published}>{newsDate(story.published)}</time>
                {story.archived && ' · From the archive'}
              </div>
            </div>
          </ReportLink>
        ),
      }))} />
    </main>
  );
}
