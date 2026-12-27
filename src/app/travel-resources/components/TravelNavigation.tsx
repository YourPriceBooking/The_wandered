import { resourcePaths } from '@/defaultData/headerNavigation';
import s from '../Travel-resources.module.scss';

const sections = [
  { id: 'live-flights-map', label: 'Flight tracker', icon: <path d="M21 3c-1-1-3 0-4 1l-5 5-8-2-2 2 7 4-4 5-3-.4-1 1.4 4 1 1 3 1.5-1-.5-3 5-4 4 7 2-2-2-8 5-5c1-1 1-3 0-4Z" /> },
  { id: 'global-weather', label: 'Weather', icon: <path d="M7 12a5 5 0 1 1 8-5M2 9H1m3-5L3 3m7-1V1m6 3 1-1M7 21a4 4 0 1 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7Z" /> },
  { id: 'travel-news-trends', label: 'Travel news', icon: <path d="M19 21H5a3 3 0 0 1-3-3V4h15v14a2.5 2.5 0 0 0 5 0V8h-5M6 8h7m-7 4h7m-7 4h4" /> },
  { id: 'explore-world-map', label: 'World map', icon: <><circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4.5" ry="10" /><path d="M2 12h20" /></> },
  { id: 'map-guides', label: 'Travel guides', icon: <path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15" /> },
] as const;

export default function TravelNavigation({ exclude }: { exclude?: keyof typeof resourcePaths } = {}) {
  return (
    <nav aria-label="Travel tools and guides" className={s.shortcuts}>
      {sections.filter(section => section.id !== exclude).map(({ id, label, icon }) => (
        <a href={resourcePaths[id]} key={id}>
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
          {label}
        </a>
      ))}
    </nav>
  );
}
