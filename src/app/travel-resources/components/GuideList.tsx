import Image from 'next/image';
import { mapGuides, mapHref, type MapGuide } from '@/utils/mapGuides';
import { trackMap } from '@/utils/trackMap';
import s from './GuideList.module.scss';

export default function GuideList({ pickGuide }: { pickGuide: (guide: MapGuide) => void }) {
  return (
    <section id="map-guides" className={s.guides} aria-labelledby="map-guides-title">
      <h3 id="map-guides-title">Places from our travel guides</h3>
      <ul>
        {mapGuides.map(guide => (
          <li key={guide.id}>
            <Image src={guide.image} unoptimized width={640} height={360} alt="" loading="lazy" />
            <div className={s.info}>
              <h4>{guide.label}</h4>
              <p>{guide.summary}</p>
              <div className={s.actions}>
                <a href={guide.article} aria-label={'Read guide: ' + guide.title + ' (' + guide.label + ')'}
                  onClick={() => trackMap('tool_to_guide', 'list', guide)}
                  onAuxClick={e => { if (e.button === 1) trackMap('tool_to_guide', 'list', guide); }}>
                  Read guide <span aria-hidden="true">→</span>
                </a>
                <a href={mapHref(guide.id)} aria-label={'View on map: ' + guide.label}
                  onClick={e => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    pickGuide(guide);
                  }}>View on map</a>
              </div>
              {guide.credit && <small>Photo by <a href={guide.credit.source}>{guide.credit.name}</a>
                {guide.credit.license && <>, <a href={guide.credit.license}>CC BY-SA 4.0</a>, resized.</>}</small>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
