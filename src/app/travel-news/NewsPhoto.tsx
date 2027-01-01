'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { illustrationCredit, licensedPhoto, newsCover, type TravelStory } from '@/utils/travelNews';

type Photo = NonNullable<TravelStory['photo']>;
type Hero = { url: string; width: number; height: number };
type Placement = 'feature' | 'card' | 'thumbnail' | 'hero';
const sizes = {
  hero: '(max-width: 880px) 95vw, (max-width: 1140px) 65vw, 740px',
  feature: '(max-width: 730px) 95vw, (max-width: 1184px) 46vw, 542px',
  card: '(max-width: 730px) 95vw, (max-width: 1184px) 45vw, 370px',
  thumbnail: '(max-width: 730px) 38vw, 205px',
};

const CoverContext = createContext<{ photo?: Photo; next?: () => void } | null>(null);

// The image and its credit can sit in different parts of a card. Change
// both together when a derivative is missing or the media service is down.
export function Cover({ choices, children }: { choices: Photo[]; children: ReactNode }) {
  const [failed, setFailed] = useState<string[]>([]);
  const photo = choices.find(item => !failed.includes(item.src));
  const next = photo ? () => setFailed(old => old.includes(photo.src) ? old : [...old, photo.src]) : undefined;
  return <CoverContext.Provider value={{ photo, next }}>{children}</CoverContext.Provider>;
}

function useCover() {
  const context = useContext(CoverContext);
  if (!context) throw new Error('Missing Travel News cover');
  return context;
}

export function CardPhoto({ placement, priority = false, hero }: {
  placement: Placement; priority?: boolean; hero?: Hero;
}) {
  const { photo, next } = useCover();
  const [retry, setRetry] = useState<string>();
  if (!photo) return null;
  const cover = newsCover(photo);
  const pair = retry !== photo.src && (licensedPhoto(photo) || photo.src.startsWith('/travel-news/photos/'));
  const small = photo.src.replace(/\.webp$/, '-768.webp');
  const src = !cover && hero ? new URL(hero.url).pathname : photo.src;
  const fail = (image: HTMLImageElement) => {
    // Retry a failed responsive 768px derivative with its matching large
    // original only. If that fails remove the image and attribution together.
    if (pair && image.currentSrc && new URL(image.currentSrc, image.baseURI).pathname === small) {
      setRetry(photo.src);
    } else next?.();
  };
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src + (pair ? ':pair' : ':single')} src={src} alt={photo.alt} decoding="async" loading={priority ? 'eager' : 'lazy'}
      width={cover ? photo.width : hero?.width ?? 640} height={cover ? photo.height : hero?.height ?? 320}
      srcSet={pair ? small + ' 768w, ' + photo.src + ' 1200w' : undefined}
      sizes={pair ? sizes[placement] : undefined}
      ref={image => {
        // A server-rendered image can fail before React hydrates.
        if (image?.complete && !image.naturalWidth) fail(image);
      }}
      onError={event => fail(event.currentTarget)}
    />
  );
}

// A contextual photo can show another place or date. Keep the actual
// setting visible even on cards where the report caption is normally absent.
function contextCaption(photo: Photo) {
  return licensedPhoto(photo) && /^(?:Context|Archive) photo\b/i.test(photo.caption) ? photo.caption : '';
}

// Thumbnails sit inside the report link, which leads to the full attribution.
export function CardCredit() {
  const { photo } = useCover();
  if (!photo || !newsCover(photo)) return null;
  if (photo.provider === 'illustration') return <small>{illustrationCredit}</small>;
  const context = contextCaption(photo);
  return <small>{context && <>{context}<br /></>}Photo by {photo.credit} · {photo.license} · Cropped</small>;
}

export function PhotoCredit({ captionShown = false }: { captionShown?: boolean } = {}) {
  const { photo } = useCover();
  if (!photo) return null;
  if (!newsCover(photo)) {
    return <>Photo by <a href={photo.href} target="_blank" rel="noopener noreferrer">{photo.credit}</a></>;
  }
  if (photo.provider === 'illustration') return <a href={photo.href}>{illustrationCredit}</a>;
  const context = !captionShown && contextCaption(photo);
  return (
    <>
      {context && <>{context}<br /></>}
      <a href={photo.href} target="_blank" rel="noopener noreferrer">{photo.title}</a> by {photo.credit}
      {' · '}<a href={photo.licenseUrl} target="_blank" rel="license noopener noreferrer">{photo.license}</a>
      {' · '}Cropped and optimized by The Wandered
      {photo.license.startsWith('CC BY-SA ') && ' · Adaptation shared under the same license'}
    </>
  );
}

export function ReportPhoto({ hero }: { hero?: Hero }) {
  const { photo } = useCover();
  if (!photo) return null;
  return (
    <figure>
      <CardPhoto placement="hero" priority hero={hero} />
      <figcaption>
        {newsCover(photo) && <>{photo.caption}<br /></>}
        <PhotoCredit captionShown />
      </figcaption>
    </figure>
  );
}
