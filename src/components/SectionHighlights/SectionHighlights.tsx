import Image from 'next/image';
import Link from 'next/link';
import { getHeaderCopy, resourcePaths, travelTools } from '@/defaultData/headerNavigation';
import { getSectionHighlights } from '@/services/getOtherSectionStories';
import { journalPath } from '@/utils/journalSeo';
import { languageForCountry } from '@/utils/seoMetadata';
import s from './SectionHighlights.module.scss';
import artwork from './travel-cards.webp';

const copy = {
  en: {
    heading: 'Section highlights', home: 'Travel stories',
    resources: 'Travel resources', games: 'Online games, no download required',
  },
  uk: {
    heading: 'Головне з розділів', home: 'Історії подорожей',
    resources: 'Сервіси для подорожей', games: 'Ігри онлайн без завантаження',
  },
  pl: {
    heading: 'Z innych działów', home: 'Historie z podróży',
    resources: 'Narzędzia podróżne', games: 'Gry online bez pobierania',
  },
};

// A picture source prevents hidden desktop thumbnails loading even without JavaScript.
const emptyPixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export default async function SectionHighlights({ currentSection }: { currentSection: string }) {
  const groups = await getSectionHighlights(currentSection);
  const labels = copy[languageForCountry(currentSection)];
  const navigation = getHeaderCopy(currentSection);
  const sectionNames = { ...navigation.countryNames, home: labels.home, 'uncharted-planet': navigation.planet };

  const cards = [
    ...travelTools.map((id, index) => ({
      id, name: navigation.toolNames[index], href: resourcePaths[id],
    })),
    { id: 'game-zone', name: 'Game Zone', href: `${journalPath}#game-zone` },
  ];

  return (
    <>
      {groups.length > 0 && (
        <section className={s.panel} aria-labelledby="section-highlights">
          <h2 className={s.heading} id="section-highlights">{labels.heading}</h2>
          <ul className={s.list}>
            {groups.map(stories => {
              const { section } = stories[0];
              const language = languageForCountry(section);
              return (
                <li key={section}>
                  <h3 className={s.label}>{sectionNames[section]}</h3>
                  {stories.map(({ href, heading, image }) => (
                    <a key={href} className={s.row} href={href} hrefLang={language} lang={language}>
                      <span className={s.title}>{heading}</span>
                      <picture className={s.photo}>
                        <source media="(max-width: 900px)" srcSet={emptyPixel} />
                        <Image src={image} width={50} height={50} alt="" loading="lazy" />
                      </picture>
                    </a>
                  ))}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className={s.resources} aria-labelledby="highlight-resources">
        <h2 className={s.heading} id="highlight-resources">
          <Link href="/travel-resources" hrefLang="en" prefetch={false}>{labels.resources}</Link>
        </h2>
        <div className={s.cards}>
          {cards.map(({ id, name, href }) => (
            <Link key={id} href={href} hrefLang="en" prefetch={false}
              className={id === 'game-zone' ? `${s.card} ${s.game}` : s.card}>
              <picture className={s.art} data-scene={id}>
                <source media="(max-width: 900px)" srcSet={emptyPixel} />
                <Image src={artwork} alt="" unoptimized loading="lazy" />
              </picture>
              <span className={s.caption}>
                <span lang={id === 'game-zone' ? 'en' : undefined}>{name}</span>
                <span aria-hidden="true">→</span>
              </span>
              {id === 'game-zone' && <span className={s.subtitle}>{labels.games}</span>}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
