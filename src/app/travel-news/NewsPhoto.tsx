'use client';

import Image from 'next/image';
import { useState } from 'react';
import { licensedPhoto, type LicensedPhoto, type TravelStory } from '@/utils/travelNews';

type Photo = TravelStory['photo'];
type Placement = 'feature' | 'card' | 'thumbnail' | 'hero';

const sizes = {
  hero: '(max-width: 880px) 95vw, (max-width: 1140px) 65vw, 740px',
  feature: '(max-width: 730px) 95vw, (max-width: 1184px) 46vw, 542px',
  card: '(max-width: 730px) 95vw, (max-width: 1184px) 45vw, 370px',
  thumbnail: '(max-width: 730px) 38vw, 205px',
};

// The API already supplies two final WebPs. Let the browser select between
// those exact widths without sending the original through another optimizer.
function Derivative({ photo, placement, priority, onFailure }: {
  photo: LicensedPhoto; placement: Placement; priority: boolean; onFailure?: () => void;
}) {
  const small = photo.src.replace(/\.webp$/, '-768.webp');
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      srcSet={small + ' 768w, ' + photo.src + ' 1200w'}
      sizes={sizes[placement]} src={photo.src} width={photo.width} height={photo.height}
      alt={photo.alt} decoding="async" loading={priority ? 'eager' : 'lazy'}
      onError={() => onFailure ? onFailure() : setFailed(true)}
    />
  );
}

export function CardPhoto({ photo, placement, priority = false }: {
  photo: Photo; placement: Exclude<Placement, 'hero'>; priority?: boolean;
}) {
  return licensedPhoto(photo)
    ? <Derivative key={photo.src} photo={photo} placement={placement} priority={priority} />
    : <Image unoptimized priority={priority} src={photo.src} alt={photo.alt} width={640} height={320} />;
}

// An archive thumbnail is itself a link to the report and its full attribution.
// Keep the source and license hyperlinks out of that surrounding anchor.
export function CardCredit({ photo }: { photo: Photo }) {
  if (!licensedPhoto(photo)) return null;
  return <small>Photo by {photo.credit} · {photo.license} · Cropped</small>;
}

export function PhotoCredit({ photo }: { photo: Photo }) {
  const byline = <>Photo by <a href={photo.href} target="_blank" rel="noopener noreferrer">{photo.credit}</a></>;
  if (!licensedPhoto(photo)) return byline;
  return (
    <>
      <a href={photo.href} target="_blank" rel="noopener noreferrer">{photo.title}</a> by {photo.credit}
      {' · '}<a href={photo.licenseUrl} target="_blank" rel="license noopener noreferrer">{photo.license}</a>
      {' · '}Cropped and optimized by The Wandered
    </>
  );
}

export function ReportPhoto({ photo, hero }: {
  photo: Photo; hero: { url: string; width: number; height: number };
}) {
  const [failed, setFailed] = useState('');
  if (failed === photo.src) return null;
  return (
    <figure>
      {licensedPhoto(photo)
        ? <Derivative key={photo.src} photo={photo} placement="hero" priority onFailure={() => setFailed(photo.src)} />
        : <Image unoptimized priority src={new URL(hero.url).pathname} width={hero.width} height={hero.height} alt={photo.alt} />}
      <figcaption>
        {licensedPhoto(photo) && <>{photo.caption}<br /></>}
        <PhotoCredit photo={photo} />
      </figcaption>
    </figure>
  );
}
