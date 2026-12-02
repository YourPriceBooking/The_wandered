import ExploreLayout from '@/components/ExploreLayout/ExploreLayout';
import SectionHighlights from '@/components/SectionHighlights/SectionHighlights';
import type { postsDataType } from '@/types/postTypes';
import { documentLanguage } from '@/utils/documentLanguage';
import { pagePath } from '@/utils/pagination';
import ArchiveCard from './ArchiveCard';
import ArchiveFeed from './ArchiveFeed';
import s from './ArchiveFeed.module.scss';

const copy = {
  en: { more: 'More travel stories', empty: 'There are no stories in this section yet.' },
  uk: { more: 'Ще історії розділу', empty: 'У цьому розділі ще немає публікацій.' },
  pl: { more: 'Więcej historii z działu', empty: 'W tym dziale nie ma jeszcze artykułów.' },
};

export default function ArchiveLanding({ section, initial }: {
  section: string; initial: postsDataType & { page: number };
}) {
  const path = section === 'home' ? '/' : `/${section}`;
  const labels = copy[documentLanguage(path)];
  const featured = initial.page === 1 ? initial.result[0] : undefined;
  const showFeed = section === 'home' || initial.result.length > (featured ? 1 : 0);
  return (
    <ExploreLayout
      path={path}
      lead={featured && <ArchiveCard post={featured} section={section} featured priority />}
      sectionHighlights={initial.page === 1 && <SectionHighlights currentSection={section} />}
    >
      {showFeed ? (
        <section aria-labelledby="latest-stories">
          <h2 id="latest-stories" className={s.feedHeading}>{labels.more}</h2>
          <ArchiveFeed key={pagePath(path, initial.page)} section={section} initial={initial}
            firstStoryFeatured={Boolean(featured)} className={s.cards} />
        </section>
      ) : !featured && <p className={s.empty}>{labels.empty}</p>}
    </ExploreLayout>
  );
}
