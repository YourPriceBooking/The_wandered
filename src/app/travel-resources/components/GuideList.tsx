'use client';

import Image from 'next/image';
import { resourcePaths } from '@/defaultData/headerNavigation';
import { mapGuides, mapHref, type MapGuide } from '@/utils/mapGuides';
import { trackMap } from '@/utils/trackMap';
import s from './GuideList.module.scss';

export default function GuideList({ pickGuide, standaloneMap }: {
  pickGuide?: (guide: MapGuide) => void;
  standaloneMap?: boolean;
}) {
  const GroupHeading = standaloneMap ? 'h2' : 'h3';
  const PlaceHeading = !pickGuide ? 'h2' : standaloneMap ? 'h3' : 'h4';
  return (
    <section id="map-guides" className={s.guides} aria-labelledby={pickGuide ? 'map-guides-title' : undefined}
      aria-label={pickGuide ? undefined : 'Destinations'}>
      {pickGuide && <GroupHeading id="map-guides-title">Explore Destinations &amp; Travel Guides</GroupHeading>}
      <ul>
        {mapGuides.map((guide, index) => (
          <li key={guide.id}>
            <Image src={guide.image} unoptimized width={640} height={360} alt={guide.imageAlt} priority={!pickGuide && index === 0} />
            <div className={s.info}>
              <PlaceHeading>{guide.label}</PlaceHeading>
              <p>{guide.summary}</p>
              <div className={s.actions}>
                <a href={guide.article}
                  onClick={() => trackMap('tool_to_guide', 'list', guide)}
                  onAuxClick={e => { if (e.button === 1) trackMap('tool_to_guide', 'list', guide); }}>
                  {guide.linkText}
                </a>
                <a href={pickGuide && !standaloneMap ? mapHref(guide.id) : resourcePaths['explore-world-map'] + '?map=' + guide.id}
                  onAuxClick={e => { if (e.button === 1) trackMap('map_guide_open', 'list', guide); }}
                  onClick={e => {
                    if (!pickGuide || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                      trackMap('map_guide_open', 'list', guide);
                      return;
                    }
                    e.preventDefault();
                    pickGuide(guide);
                  }}>View {guide.label} on the map</a>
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
