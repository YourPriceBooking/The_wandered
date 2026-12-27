import { resourcePaths } from '@/utils/resourcePaths';
import sections from './tripSections';
import s from '../Travel-resources.module.scss';

export default function TravelNavigation() {
  return (
    <nav aria-label="Travel resource shortcuts" className={s.shortcuts}>
      {sections.map(({ id, label, icon }) => (
        <a href={resourcePaths[id]} key={id}>
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
          {label}
        </a>
      ))}
    </nav>
  );
}
