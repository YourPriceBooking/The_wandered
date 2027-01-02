'use client';

import { newsLink, newsNavigation } from '@/utils/trackNews';
import { archivePath, newsHref, type NewsLink, type TravelStory } from '@/utils/travelNews';

type Subject = Pick<TravelStory, 'id' | 'slug' | 'category'>;
type Label = { children: React.ReactNode };

export function ArchiveLink({ children }: Label) {
  return <a href={archivePath} {...newsNavigation('story')}>{children}</a>;
}

export function ReportLink({ children, story, origin }: Label & { story: Subject; origin: 'related' | 'archive' }) {
  return <a href={newsHref(story)} {...newsNavigation(origin, story)}>{children}</a>;
}

export function StoryLink({ children, story, href }: Label & { story: Subject; href: string }) {
  return <a href={href} {...newsLink(story, 'article', href)}>{children}</a>;
}

export function ResourceLink({ story, link }: { story: Subject; link: NewsLink }) {
  const { kind, href, label } = link;
  const external = kind !== 'guide';
  return (
    <a href={href} {...newsLink(story, kind, href, 'article')}
      {...(external && { target: '_blank', rel: 'noopener noreferrer', 'aria-label': label + ' (opens in a new tab)' })}>
      {label}{external && <span aria-hidden="true">&nbsp;↗︎</span>}
    </a>
  );
}
