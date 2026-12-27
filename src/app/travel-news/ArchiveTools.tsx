'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { airportHref, resourcePaths } from '@/utils/resourcePaths';
import { archiveTool } from '@/utils/trackNews';
import { airportIndex, searchAirports, type Airport } from '@/utils/airports';
import { defaultCity } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';
import CitySearch from '../travel-resources/components/CitySearch';
import DirectoryPicker from '../travel-resources/components/DirectoryPicker';
import { useForecast } from '../travel-resources/components/useForecast';
import s from './ArchiveTools.module.scss';

function ForecastPreview({ place }: { place: Place }) {
  const [now, setNow] = useState(0);
  const { forecast } = useForecast(now ? place : undefined);
  const target = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!target.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNow(Date.now());
        observer.disconnect();
      }
    });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!forecast) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [forecast]);

  // An upcoming forecast is not an observation of current conditions.
  const hour = forecast && Date.parse(forecast.updated) >= now - 12 * 3600000
    ? forecast.hours.find(h => Date.parse(h.time) >= now) : undefined;
  const city = place === defaultCity ? 'New York' : place.name + ', ' + place.code;
  return (
    <span ref={target}>{city} · {hour ? (
      <time dateTime={hour.time}>
        {Math.round(32 + hour.temp * 1.8)}°F {new Date(hour.time).toLocaleTimeString('en-US', {
          timeZone: place.timezone, weekday: 'short', hour: 'numeric',
        })}
      </time>
    ) : '7-day forecast'}</span>
  );
}

export default function ArchiveTools() {
  const [airport, setAirport] = useState<Airport | null>(null);
  const [city, setCity] = useState(defaultCity);
  const [panel, setPanel] = useState<'airport' | 'city' | null>(null);
  const flightLink = useRef<HTMLAnchorElement>(null);
  const weatherLink = useRef<HTMLAnchorElement>(null);
  const search = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (panel) search.current?.querySelector<HTMLInputElement>('[data-field]:not([hidden]) input')?.focus();
  }, [panel]);

  function picker(kind: 'airport' | 'city', label: string) {
    return (
      <button type="button" aria-expanded={panel === kind} aria-controls="trip-search"
        onClick={() => setPanel(panel === kind ? null : kind)}>
        {label}<span aria-hidden="true">⌄</span>
      </button>
    );
  }

  return (
    <section className={s.tools} aria-labelledby="plan-trip">
      <div className={s.heading}>
        <h2 id="plan-trip">Plan your trip</h2>
        <a href="/travel-resources" {...archiveTool('resources')}>All travel resources <span aria-hidden="true">→</span></a>
      </div>
      <div className={s.grid}>
        <div className={s.card}>
          <a ref={flightLink} href={airport ? airportHref(airport.code, true) : resourcePaths['live-flights-map']}
            {...archiveTool('flights')}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M21 3c-1-1-3 0-4 1l-5 5-8-2-2 2 7 4-4 5-3-.4-1 1.4 4 1 1 3 1.5-1-.5-3 5-4 4 7 2-2-2-8 5-5c1-1 1-3 0-4Z" /></svg>
            <b>Flight tracker</b>
            <span>{airport ? airport.code + ' · ' + (airport.city || airport.name) : 'Check flights and delays'}</span>
          </a>
          {picker('airport', 'Find airport')}
        </div>
        <div className={s.card}>
          <a ref={weatherLink} href={resourcePaths['global-weather'] + (city === defaultCity ? '' : '?stop=' + city.id)}
            {...archiveTool('weather')}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 12a5 5 0 1 1 8-5M2 9H1m3-5L3 3m7-1V1m6 3 1-1M7 21a4 4 0 1 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7Z" /></svg>
            <b>Weather</b>
            <ForecastPreview place={city} />
          </a>
          {picker('city', 'Find city')}
        </div>
        <div className={s.card}>
          <a href={resourcePaths['explore-world-map']} {...archiveTool('map')}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 5 9 2l6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17" /></svg>
            <svg aria-hidden="true" className={s.map} viewBox="0 0 100 50">
              <path d="M1 9 12 5 26 7 37 4 32 14 26 16 21 23 26 27 30 25 40 29 34 37 30 46 28 43 25 33 25 28 18 23 12 14 6 12 1 15ZM37 3 50 2 42 11 38 9ZM44 17 49 14 50 10 55 7 59 10 68 6 81 5 98 10 91 14 86 13 85 21 77 22 78 28 72 23 68 29 65 21 63 25 58 19 53 16 49 19ZM45 21 53 19 59 25 62 25 56 36 52 40 49 30 44 28ZM80 36 89 32 93 39 89 43 84 40 79 41Z" />
              <path d="M20 17 Q37 0 49 15" fill="none" stroke="currentColor" strokeDasharray="3 2" />
              <circle cx="20" cy="17" r="2"/><circle cx="49" cy="15" r="2"/>
            </svg>
            <b>World map</b><span>Compare two cities</span>
          </a>
        </div>
        <div className={s.card}>
          <a href={resourcePaths['map-guides']} {...archiveTool('guides')}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15" /></svg>
            <Image className={s.cover} src="/travel-news/singapore.webp" alt="" width={72} height={36} unoptimized />
            <b>Travel guides</b><span>Find an itinerary</span>
          </a>
        </div>
      </div>
      <div className={s.search} ref={search} id="trip-search" hidden={!panel}>
        <div data-field="airport" hidden={panel !== 'airport'}>
          <DirectoryPicker Heading="h3" kind="airport" label="Choose an airport for the flight tracker"
            placeholder="City, airport or code" empty="No matching airport. Try its three-letter code."
            buildIndex={airportIndex} find={searchAirports} selection=""
            details={item => [item.city, item.region, item.country].filter(Boolean).join(', ')}
            choose={item => {
              if (!item) return;
              setAirport(item);
              setPanel(null);
              flightLink.current?.focus();
            }}>{null}</DirectoryPicker>
        </div>
        <div data-field="city" hidden={panel !== 'city'}>
          <h3>Choose a city for the forecast</h3>
          <CitySearch choose={item => {
            setCity(item);
            setPanel(null);
            weatherLink.current?.focus();
          }} />
        </div>
      </div>
      <p className={s.sources}>
        Forecast in local time and °F from <a href="https://api.met.no/">MET Norway</a>.
        {' '}Cities from <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
        {' '}Airports from <a href="https://ourairports.com/data/">OurAirports</a>.
      </p>
    </section>
  );
}
