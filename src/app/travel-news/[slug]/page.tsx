import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import StructuredData from '@/components/StructuredData/StructuredData';
import { siteUrl } from '@/utils/articleUrl';
import { readEdition, withoutAttribution } from '@/services/newsEdition';
import { resolveReading } from '@/services/newsReading';
import { readingTip } from '@/utils/newsTools';
import { coverChoices } from '@/utils/newsCovers';
import { newsHref, newsPolicyPath, newsSlug, storyLabel } from '@/utils/travelNews';
import { editorialUrl, getReport, heroImage, newsDate, reportSchema, updatesPath } from '@/utils/newsArchive';
import { pageMetadata } from '@/utils/seoMetadata';
import { ArchiveLink, ReportLink, ResourceLink, StoryLink } from '../NewsLinks';
import Trail from '../Trail';
import { CardCredit, CardPhoto, Cover, ReportPhoto } from '../NewsPhoto';
import s from '../News.module.scss';

type Props = { params: { slug: string }; searchParams: Record<string, string | string[] | undefined> };

const readReport = cache(async (segment: string, hasQuery: boolean) => {
  // The App Router can pass a percent-encoded place name. Compare decoded
  // text with the headline and encode only when constructing the public URL.
  let slug: string;
  try { slug = decodeURIComponent(segment); } catch { notFound(); }
  const inventory = await readEdition();
  const report = getReport(withoutAttribution(slug), inventory.now, inventory);
  // A temporary upstream outage cannot establish that a published URL was withdrawn.
  if (!report && !inventory.complete) {
    throw new Error('Travel News is temporarily unavailable.');
  }
  // Resolve against the published inventory first. Never redirect withdrawn
  // IDs or copy an incoming query into a public article URL.
  if (report && (slug !== newsSlug(report.story) || hasQuery)) permanentRedirect(newsHref(report.story));
  return report;
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const report = await readReport(params.slug, Object.keys(searchParams).length > 0);
  if (!report) notFound();
  const { story, description } = report;
  const author = siteUrl + editorialUrl;
  const common = pageMetadata({
    title: story.title, description, path: newsHref(story), image: heroImage(story),
  });
  return {
    ...common,
    robots: { index: true, follow: true, 'max-image-preview': 'large' },
    authors: [{ name: 'The Wandered', url: author }],
    openGraph: {
      ...common.openGraph, type: 'article', authors: [author], publishedTime: story.published, section: story.category,
      ...(report.modified && { modifiedTime: report.modified }),
    },
  };
}

export default async function TravelReport({ params, searchParams }: Props) {
  const report = await readReport(params.slug, Object.keys(searchParams).length > 0);
  if (!report) notFound();
  const { story, actions, sections, references, related } = report;
  const { id, title, category, country, published, source, archived } = story;
  const subject = { id, slug: story.slug, category };
  const hero = heroImage(story);
  const reading = await resolveReading(report);
  const tip = readingTip(story, actions, sections);
  const sidebar = actions.filter(link => link !== tip?.link);
  return (
    <main className={s.main}>
      <Trail story={story} />
      <StructuredData value={reportSchema(report)} />
      <article>
        <header className={s.headline}>
          <div className={s.kicker}><strong>{storyLabel(story)}</strong><span>{country}</span></div>
          <h1>{title}</h1>
          <p className={s.date}>
            <span>By <a href={editorialUrl}>The Wandered</a></span>
            <span>Published <time dateTime={published}>{newsDate(published)}</time></span>
            {story.aiDrafted && (
              <a href={newsPolicyPath}>{story.autoPublished ? 'Drafted with AI · Published automatically' : 'Drafted with AI'}</a>
            )}
          </p>
        </header>
        {id === 'badwater-road-december-2026' && (
          <p className={s.warning} role="note" aria-label="Death Valley road closures">
            <strong>Flooding · <time dateTime="2027-01-02T10:26:00-08:00">January 2, 2027, 10:26 a.m. PT</time>.</strong>{' '}
            The National Park Service reported that all park roads were closed and advised visitors already
            in the park to shelter in place. Badwater Road closed again on January 1. The December travel
            advice below predates these closures. For current conditions, check the{' '}
            <ResourceLink story={subject} link={{
              kind: 'source', label: 'NPS road status map',
              href: 'https://www.nps.gov/deva/planyourvisit/conditions.htm#npmap_4280097e-4545-4e0e-bf36-5f5129b007e7',
            }} /> and{' '}
            <ResourceLink story={subject} link={{
              kind: 'source', label: 'Caltrans SR 190 report', href: 'https://roads.dot.ca.gov/?roadnumber=190',
            }} />.
          </p>
        )}
        {archived && (
          <p className={s.warning}>
            <strong>From the archive.</strong> Dates, offers and conditions may have changed. Check the
            {' '}<a href="#sources">original sources</a> and <a href={updatesPath}>latest updates</a> before you travel.
          </p>
        )}
        <div className={s.columns}>
          <div className={s.copy}>
            <Cover choices={coverChoices(story)}><ReportPhoto hero={hero} /></Cover>
            <p className={s.lead}>{story.summary}</p>
            {sections.map((section, index) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i}>{reading?.section === index && reading.paragraph === i
                    ? <>{reading.before}<StoryLink story={subject} href={reading.path}>{reading.anchor}</StoryLink>{reading.after}</>
                    : paragraph}</p>
                ))}
                {tip?.index === index && (
                  <p>{tip.before}<ResourceLink story={subject} link={tip.link} />{tip.after}</p>
                )}
              </section>
            ))}
          </div>
          <aside aria-label="Travel tools and references" className={s.sidebar}>
            {sidebar.length > 0 && (
              <section>
                <h2>Plan your trip</h2>
                {sidebar.map(link => (
                  <div key={link.href}>
                    <ResourceLink story={subject} link={link} />
                    {link.sourceUpdated && (
                      <p className={s.date}>Report cited from <time dateTime={link.sourceUpdated}>{newsDate(link.sourceUpdated)}</time></p>
                    )}
                  </div>
                ))}
              </section>
            )}
            <section id="sources">
              <h2>Sources</h2>
              <ResourceLink story={subject} link={{ label: source.name, href: source.href, kind: 'source' }} />
              <div className={s.date}>
                {source.updated ? 'Source updated' : 'Source published'} <time dateTime={source.date}>{newsDate(source.date)}</time>
              </div>
              {references?.map(link => <ResourceLink key={link.href} story={subject} link={{ ...link, kind: 'source' }} />)}
            </section>
          </aside>
        </div>
      </article>
      <section className={s.related} aria-labelledby="more-reports">
        <h2 id="more-reports">More travel news</h2>
        <ul>
          {related.map(item => (
            <li key={item.id}>
              <Cover choices={coverChoices(item)}>
                <ReportLink story={{ id: item.id, slug: item.slug, category: item.category }} origin="related">
                  <CardPhoto placement="card" />
                  <div className={s.kicker}><strong>{storyLabel(item)}</strong><span>{item.archived ? 'Archive' : item.country}</span></div>
                  <h3>{item.title}</h3>
                  <CardCredit />
                </ReportLink>
              </Cover>
            </li>
          ))}
        </ul>
        <ArchiveLink>Browse the travel news archive <span aria-hidden="true">→</span></ArchiveLink>
      </section>
    </main>
  );
}
