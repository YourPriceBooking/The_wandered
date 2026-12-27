import StructuredData from '@/components/StructuredData/StructuredData';
import { siteUrl } from '@/utils/articleUrl';
import { archiveUrl } from '@/utils/newsArchive';
import { newsHref, type TravelStory } from '@/utils/travelNews';
import { breadcrumbStructuredData } from '@/utils/structuredData';
import { ArchiveLink } from './NewsLinks';
import s from './News.module.scss';

export default function Trail({ story, section }: { story?: TravelStory; section?: { name: string; path: string } }) {
  const crumbs = [
    { name: 'Home', url: siteUrl + '/' },
    { name: 'Travel News', url: archiveUrl },
    ...(section ? [{ name: section.name, url: siteUrl + section.path }] : []),
    ...(story ? [{ name: story.title, url: siteUrl + newsHref(story.id) }] : []),
  ];
  return (
    <nav aria-label="Breadcrumbs" className={s.trail}>
      <StructuredData value={breadcrumbStructuredData(crumbs)} />
      <ol>
        <li><a href="/">Home</a></li>
        {section && <li><a href="/travel-news">Travel News</a></li>}
        {story && <li><ArchiveLink>Travel News</ArchiveLink></li>}
        <li aria-current="page">{crumbs[crumbs.length - 1].name}</li>
      </ol>
    </nav>
  );
}
