import type { ReactNode } from 'react';
import Link from 'next/link';
import { getHeaderCopy } from '@/defaultData/headerNavigation';
import { articleCountries } from '@/utils/articleUrl';
import { documentLanguage } from '@/utils/documentLanguage';
import s from './ExploreLayout.module.scss';

const copy = {
  en: {
    explore: 'Explore The Wandered', next: 'Where to next?',
    resources: 'A little help for your next adventure',
    description: 'Explore maps, weather and travel resources as you plan your next journey.',
    link: 'Explore travel resources',
  },
  uk: {
    explore: 'Розділи The Wandered', next: 'Куди далі?',
    resources: 'Сплануйте наступну подорож',
    description: 'Перегляньте карти, прогноз погоди й туристичні новини перед поїздкою.',
    link: 'Сервіси для подорожей',
  },
  pl: {
    explore: 'Odkrywaj The Wandered', next: 'Dokąd dalej?',
    resources: 'Zaplanuj kolejną podróż',
    description: 'Sprawdź mapy, prognozę pogody i wiadomości podróżnicze przed wyjazdem.',
    link: 'Narzędzia podróżne',
  },
};

export default function ExploreLayout({ path, lead, sectionHighlights, children }: {
  path: string; lead?: ReactNode; sectionHighlights?: ReactNode; children?: ReactNode;
}) {
  if (path === '/travel-resources') return <div className={s.layout}>{lead}{children}</div>;

  const labels = copy[documentLanguage(path)];
  const navigation = getHeaderCopy(path.split('/')[1]);
  return (
    <div className={s.layout}>
      {lead}
      <div className={s.columns}>
        {children && <div className={s.content}>{children}</div>}
        <aside className={s.sidebar} aria-label={labels.explore}>
          <nav aria-label={navigation.destinations}>
            <h2 className={s.sidebarTitle}>{labels.next}</h2>
            <ul className={s.destinations}>
              {articleCountries.map((section) => {
                const href = section === 'home' ? '/' : `/${section}`;
                if (href === path) return null;
                const label = section === 'home' ? navigation.home
                  : section === 'uncharted-planet' ? navigation.planet : navigation.countryNames[section];
                return <li key={section}><Link href={href}>{label}</Link></li>;
              })}
            </ul>
          </nav>
          <div>
            <div className={s.resourceBlock}>
              <h2 className={s.sidebarTitle}>{labels.resources}</h2>
              <p>{labels.description}</p>
              <Link href="/travel-resources">{labels.link} →</Link>
            </div>
            {sectionHighlights}
          </div>
        </aside>
      </div>
    </div>
  );
}
