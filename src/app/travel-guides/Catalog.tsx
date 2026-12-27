'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { sendGAEvent } from '@next/third-parties/google';
import StructuredData from '@/components/StructuredData/StructuredData';
import { siteUrl } from '@/utils/articleUrl';
import { airportHref, resourcePaths } from '@/utils/resourcePaths';
import { emptyFilters, filterGuides, filtersFrom, languages, tripTypes, type Filters, type Guide, type GuideStop } from '@/utils/guideCatalog';
import s from './Catalog.module.scss';

const path = resourcePaths['map-guides'];

function track(action: string, guide: Guide, stop?: GuideStop, airport?: string) {
  sendGAEvent('event', action === 'story' ? 'tool_to_guide' : 'guide_tool_click', {
    tool: 'guides', action, guide_path: guide.href, ...(stop && { stop_id: stop.id }),
    ...(airport && { airport_code: airport }),
  });
}

function Stop({ guide, stop }: { guide: Guide; stop: GuideStop }) {
  const place = stop.name === stop.country ? stop.name : stop.name + ', ' + stop.country;
  const map = resourcePaths['explore-world-map'] + (stop.mapId ? '?map=' + stop.mapId : '?stop=' + stop.id);
  return (
    <div className={s.stop}>
      <h3>{place}</h3>
      <div className={s.actions}>
        <a href={map} aria-label={'Map of ' + place} onClick={() => track('map', guide, stop)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6 3V6" /></svg>
          Map
        </a>
        <a href={resourcePaths['global-weather'] + '?stop=' + stop.id}
          aria-label={'7-day weather forecast for ' + place} onClick={() => track('weather', guide, stop)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20a4 4 0 0 1 0-8 6 6 0 0 1 11.8 0A4 4 0 0 1 18 20ZM6 8a4 4 0 1 1 8-3M4 3 3 2m7 0V1M2 8H1" /></svg>
          Weather
        </a>
      </div>
      {stop.airports.length ? (
        <div className={s.airports}>
          <span>Airports</span>
          {stop.airports.map(({ code, name, km, country }) => {
            const info = name + ', ' + country + ' · ' + Math.round(km / 1.609344) + ' mi / ' + km + ' km';
            return (
              <a key={code} href={airportHref(code, true)} title={info}
                aria-label={code + ' flight boards, ' + info} onClick={() => track('airport', guide, stop, code)}>
                {code}<small>{Math.round(km / 1.609344)} mi</small>
              </a>
            );
          })}
        </div>
      ) : (
        <div className={s.unlisted}>
          No airport listed within 62 mi. <a href={resourcePaths['live-flights-map']} onClick={() => track('search_airports', guide, stop)}>Search airports</a>
        </div>
      )}
    </div>
  );
}

function Card({ guide, first }: { guide: Guide; first: boolean }) {
  const [stop, ...more] = guide.stops;
  return (
    <li className={s.card}>
      <div className={s.photo}>
        <Image src={guide.image} alt={guide.alt} width={640} height={360} unoptimized priority={first} />
        <span>{languages[guide.language]}</span>
        {(guide.credit || guide.caption) && (
          <details className={s.credit}>
            <summary aria-label="Photo credit">ⓘ</summary>
            {guide.credit ? <p>Photo by <a href={guide.credit.source}>{guide.credit.name}</a>
              {guide.credit.license && <>, <a href={guide.credit.license}>CC BY-SA 4.0</a>, resized.</>}</p>
              : <p lang={guide.language}>{guide.caption}</p>}
          </details>
        )}
      </div>
      <div className={s.body}>
        <p className={s.category}>{guide.types.map(type => tripTypes[type]).join(' · ')}</p>
        <h2 lang={guide.language}>
          <a href={guide.href} hrefLang={guide.language} onClick={() => track('story', guide)}
            onAuxClick={e => { if (e.button === 1) track('story', guide); }}>{guide.heading}</a>
        </h2>
        {guide.description && guide.description !== guide.heading && <p lang={guide.language}>{guide.description}</p>}
      </div>
      <div className={s.places}>
        <Stop stop={stop} guide={guide} />
        {more.length > 0 && (
          <details key={stop.id} className={s.more}>
            <summary>{more.length === 1 ? '1 more stop' : more.length + ' more stops'}</summary>
            {more.map(other => <Stop key={other.id} stop={other} guide={guide} />)}
          </details>
        )}
      </div>
    </li>
  );
}

function listing(guides: Guide[]) {
  return {
    '@context': 'https://schema.org', '@type': 'ItemList', '@id': siteUrl + path + '#map-guides',
    name: 'Travel Guides by Destination', numberOfItems: guides.length,
    itemListElement: guides.map((guide, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': 'BlogPosting', headline: guide.heading, url: siteUrl + guide.href, inLanguage: guide.language,
        ...(guide.published && { datePublished: guide.published }),
        contentLocation: guide.stops.map(stop => ({
          '@type': 'Place', name: stop.name, address: { '@type': 'PostalAddress', addressCountry: stop.code },
        })),
      },
    })),
  };
}

export default function Catalog({ guides, initial }: { guides: Guide[]; initial: Filters }) {
  const [filters, setFilters] = useState(initial);
  const visible = useMemo(() => filterGuides(guides, filters), [guides, filters]);
  const countries = useMemo(() => Array.from(new Map(guides.flatMap(g => g.stops.map(stop => [stop.code, stop.country] as const))))
    .sort((a, b) => a[1].localeCompare(b[1], 'en')), [guides]);
  const active = Object.values(filters).some(Boolean);

  // A GET form works before hydration. Afterwards, filtering stays local and
  // the same URL restores the selection on reload or after reading a story.
  useEffect(() => {
    function restore() {
      setFilters(filtersFrom(Object.fromEntries(new URLSearchParams(window.location.search)), guides));
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [guides]);

  function change(next: Partial<Filters>) {
    const selected = { ...filters, ...next };
    setFilters(selected);
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(selected)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, '', url);
  }

  return (
    <section id="map-guides" className={s.catalog} aria-label="Guide catalog">
      <form action={path} role="search" aria-label="Search travel guides" className={s.filters}
        onSubmit={event => { event.preventDefault(); document.getElementById('guide-count')?.focus(); }}>
        <label>Destination
          <input name="q" type="search" placeholder="City, country or guide" autoComplete="off" maxLength={96}
            value={filters.q} onChange={e => change({ q: e.target.value })} />
        </label>
        <label>Country
          <select name="country" value={filters.country} onChange={e => change({ country: e.target.value })}>
            <option value="">All countries</option>
            {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <label>Trip type
          <select name="type" value={filters.type} onChange={e => change({ type: e.target.value })}>
            <option value="">All trip types</option>
            {Object.entries(tripTypes).map(([id, label]) =>
              <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <label>Guide language
          <select name="lang" value={filters.lang} onChange={e => change({ lang: e.target.value })}>
            <option value="">All languages</option>
            {Object.entries(languages).map(([id, label]) =>
              <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <button type="submit">Search</button>
      </form>
      <div className={s.results}>
        <p id="guide-count" role="status" tabIndex={-1}>
          {visible.length === 1 ? '1 guide' : visible.length + ' guides'}
          {!active && ' across ' + countries.length + (countries.length === 1 ? ' country' : ' countries')}
        </p>
        {active && <a href={path} onClick={e => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          change(emptyFilters);
          document.querySelector<HTMLInputElement>('#map-guides input')?.focus();
        }}>Clear filters</a>}
      </div>
      {visible.length ? (
        <ul className={s.grid}>
          {visible.map((guide, i) => <Card guide={guide} first={!i} key={guide.href} />)}
        </ul>
      ) : (
        <p className={s.none}>No guides match these filters. Try a different destination or clear the filters.</p>
      )}
      <p className={s.source}>
        Map and forecast links use the named stop. Airport codes open flight boards for major airports within 62 miles (100 km)
        or regional airports when no major ones are nearby. Distances are straight-line. Check available routes with the airline.
        {' '}Locations from <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)
        and airport data from <a href="https://ourairports.com/data/">OurAirports</a>.
      </p>
      <StructuredData value={listing(visible)} />
    </section>
  );
}
