import Image from 'next/image';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import StructuredData from '@/components/StructuredData/StructuredData';
import { siteUrl } from '@/utils/articleUrl';
import { readEdition } from '@/services/newsEdition';
import { hasNewsPhoto, newsHref, newsPolicyPath, storyLabel } from '@/utils/travelNews';
import { editorialUrl, getReport, heroImage, newsDate, reportSchema, updatesPath } from '@/utils/newsArchive';
import { pageMetadata } from '@/utils/seoMetadata';
import { ArchiveLink, ReportLink, ResourceLink } from '../NewsLinks';
import Trail from '../Trail';
import s from '../News.module.scss';

type Props = { params: { slug: string } };

const readReport = cache(async (slug: string) => {
  const inventory = await readEdition();
  const report = getReport(slug, inventory.now, inventory);
  // A temporary upstream outage cannot establish that a published URL was withdrawn.
  if (!report && !inventory.complete && /^[a-z0-9-]{1,64}-[a-f0-9]{10}$/.test(slug)) {
    throw new Error('Travel News is temporarily unavailable.');
  }
  return report;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await readReport(params.slug);
  if (!report) notFound();
  const { story, description } = report;
  const author = siteUrl + editorialUrl;
  const common = pageMetadata({
    title: story.title, description, path: newsHref(story.id), image: heroImage(story),
  });
  return {
    ...common,
    authors: [{ name: 'The Wandered', url: author }],
    openGraph: {
      ...common.openGraph, type: 'article', authors: [author], publishedTime: story.published, section: story.category,
    },
  };
}

export default async function TravelReport({ params }: Props) {
  const report = await readReport(params.slug);
  if (!report) notFound();
  const { story, actions, sections, references, related } = report;
  const { id, title, category, country, published, photo, source, archived } = story;
  const subject = { id, category };
  const hero = heroImage(story);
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
        {archived && (
          <p className={s.warning}>
            <strong>From the archive.</strong> Dates, offers and conditions may have changed. Check the
            {' '}<a href="#sources">original sources</a> and <a href={updatesPath}>latest updates</a> before you travel.
          </p>
        )}
        <div className={s.columns}>
          <div className={s.copy}>
            {hasNewsPhoto(photo) && (
              <figure>
                <Image unoptimized priority src={new URL(hero.url).pathname} width={hero.width} height={hero.height} alt={hero.alt} />
                <figcaption>Photo by <a href={photo.href} target="_blank" rel="noopener noreferrer">{photo.credit}</a></figcaption>
              </figure>
            )}
            <p className={s.lead}>{story.summary}</p>
            {sections.map(section => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
          </div>
          <aside aria-label="Travel tools and references" className={s.sidebar}>
            {actions.length > 0 && (
              <section>
                <h2>Plan your trip</h2>
                {actions.map(link => (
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
              <ReportLink story={{ id: item.id, category: item.category }} origin="related">
                {hasNewsPhoto(item.photo) && (
                  <Image unoptimized loading="lazy" src={item.photo.src} alt={item.photo.alt} width={640} height={320} />
                )}
                <div className={s.kicker}><strong>{storyLabel(item)}</strong><span>{item.archived ? 'Archive' : item.country}</span></div>
                <h3>{item.title}</h3>
              </ReportLink>
            </li>
          ))}
        </ul>
        <ArchiveLink>Browse the travel news archive <span aria-hidden="true">→</span></ArchiveLink>
      </section>
    </main>
  );
}
