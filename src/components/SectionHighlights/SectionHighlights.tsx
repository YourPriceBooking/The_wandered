import Image from 'next/image';
import { getHeaderCopy } from '@/defaultData/headerNavigation';
import { getSectionHighlights } from '@/services/getSectionHighlights';
import { languageForCountry } from '@/utils/seoMetadata';
import s from './SectionHighlights.module.scss';

const copy = {
  en: { heading: 'Section highlights', home: 'Travel stories' },
  uk: { heading: 'Головне з розділів', home: 'Історії подорожей' },
  pl: { heading: 'Z innych działów', home: 'Historie z podróży' },
};

// A picture source prevents hidden desktop thumbnails loading even without JavaScript.
const emptyPixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export default async function SectionHighlights({ currentSection }: { currentSection: string }) {
  const leads = await getSectionHighlights(currentSection);
  if (!leads.length) return null;
  const labels = copy[languageForCountry(currentSection)];
  const navigation = getHeaderCopy(currentSection);
  const sectionNames = { ...navigation.countryNames, home: labels.home, 'uncharted-planet': navigation.planet };

  return (
    <section className={s.panel} aria-labelledby="section-highlights">
      <h2 className={s.heading} id="section-highlights">{labels.heading}</h2>
      <ul className={s.list}>
        {leads.map(({ section, href, heading, image }) => (
          <li key={section}>
            <a className={s.row} href={href} hrefLang={languageForCountry(section)}>
              <div className={s.text}>
                <span className={s.label}>{sectionNames[section]}</span>
                <h3 className={s.title} lang={languageForCountry(section)}>{heading}</h3>
              </div>
              <picture className={s.photo}>
                <source media="(max-width: 900px)" srcSet={emptyPixel} />
                <Image src={image} width={50} height={50} alt="" loading="lazy" />
              </picture>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
