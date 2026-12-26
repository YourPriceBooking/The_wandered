'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { airportIndex, type Airport } from '@/utils/airports';
import { distanceKm, nearbyAirports, timeDifference } from '@/utils/tripMap';
import { conditions, defaultCity } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';
import CitySearch from './CitySearch';
import { useForecast, type WeatherState } from './useForecast';
import shared from '../Travel-resources.module.scss';
import s from './WorldMap.module.scss';

const TripCanvas = dynamic(() => import('./TripCanvas'), {
  ssr: false,
  loading: ({ error }) => <p className={s.placeholder} role="status">{error
    ? 'Map unavailable. Use the OpenStreetMap link below.' : 'Loading map…'}</p>,
});

type Props = {
  cityAirports: Airport[];
  forecastCity: Place;
  weather: WeatherState;
  metric: boolean;
  showForecast: (place: Place) => void;
  showAirport: (airport: Airport) => void;
};

const noMarkers: Airport[] = [];
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
function distance(km: number) {
  const format = (n: number) => n > 0 && n < 1 ? '<1' : number.format(n);
  return format(km / 1.609344) + ' mi · ' + format(km) + ' km';
}

function difference(minutes: number, reference: string) {
  if (minutes === 0) return 'Same time as ' + reference;
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  return [h && h + 'h', m && m + 'm', minutes > 0 ? 'ahead of' : 'behind', reference].filter(Boolean).join(' ');
}

function jumpTo(section: string) {
  if (window.location.hash === '#' + section) document.getElementById(section)?.scrollIntoView();
  else window.location.hash = section;
}

function mapUrl(city: Place) {
  return 'https://www.openstreetmap.org/?mlat=' + city.lat + '&mlon=' + city.lon +
    '#map=12/' + city.lat + '/' + city.lon;
}

function CityCard({ city, letter, now, airports, listFailed, forecastCity, weather, metric, showForecast, showAirport }: {
  city: Place; letter: string; now: number; listFailed: boolean; airports?: ReturnType<typeof nearbyAirports>;
} & Omit<Props, 'cityAirports'>) {
  const sharedWeather = city.id === forecastCity.id;
  const extra = useForecast(now && !sharedWeather ? city : undefined);
  const { forecast, failed } = sharedWeather ? weather : extra;
  const hour = forecast?.hours.find(h => Date.parse(h.time) >= now && Date.parse(h.time) < now + 3600000);
  const units = metric ? '°C' : '°F';
  const clock = now ? new Intl.DateTimeFormat('en-US', {
    timeZone: city.timezone, weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(now) : '';
  return (
    <article className={s.card} aria-label={letter + ' · ' + city.name}>
      <h3><span className={s.badge}>{letter}</span>{city.name}</h3>
      <p>{[city.region, city.country].filter(Boolean).join(', ')}</p>
      {now > 0 && <>
        <strong>{clock}</strong>
        <p>{difference(timeDifference(Intl.DateTimeFormat().resolvedOptions().timeZone, city.timezone, now), 'your location')}</p>
        <div className={s.forecast}>
          {hour && forecast && now - Date.parse(forecast.updated) < 12 * 3600000
            ? <span>Next hour · <b>{Math.round(metric ? hour.temp : 32 + hour.temp * 1.8)}{units}</b>
              {' '}{conditions(hour.symbol)}</span>
            : (forecast || failed) ? 'Forecast unavailable' : 'Loading forecast…'}
          <button type="button" aria-label={'7-day forecast for ' + city.name}
            onClick={() => { showForecast({ ...city }); jumpTo('global-weather'); }}>
            7-day forecast ↑
          </button>
        </div>
      </>}
      <div className={s.airports}>
        <b>Nearby airports</b>
        {airports?.length ? <div>{airports.map(({ airport, km }) =>
          <a key={airport.code} title={airport.name + ' · ' + distance(km)}
            aria-label={airport.code + ' flight boards, ' + airport.name + ', ' + distance(km)}
            href={'/travel-resources?airport=' + airport.code + '#live-flights-map'}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              showAirport(airport);
              jumpTo('live-flights-map');
            }}>
            {airport.code}<small>{metric ? number.format(km) + ' km' : number.format(km / 1.609344) + ' mi'}</small>
          </a>
        )}</div> : <p>{airports ? 'No major or regional airports listed within 62 mi.' : listFailed ? 'Airport list unavailable' : 'Loading airports…'}</p>}
      </div>
    </article>
  );
}

export default function WorldMap({ cityAirports, ...tools }: Props) {
  const [from, setFrom] = useState(defaultCity);
  const [to, setTo] = useState<Place>();
  const [now, setNow] = useState(0);
  const [directory, setDirectory] = useState<Airport[]>();
  const [failed, setFailed] = useState(false);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!section.current || !('IntersectionObserver' in window)) { setNow(Date.now()); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setNow(Date.now());
    }, { rootMargin: '200px' });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  const active = now > 0;
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [active]);

  const needDirectory = from.id !== defaultCity.id || !!to;
  useEffect(() => {
    if (!needDirectory || directory || failed) return;
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 15000);
    let cancelled = false;
    fetch('/data/airports-v1.json', { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(rows => { if (!cancelled) setDirectory(airportIndex(rows)); })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => clearTimeout(timer));
    return () => { cancelled = true; request.abort(); clearTimeout(timer); };
  }, [needDirectory, directory, failed]);

  const options = useMemo(() => {
    function nearby(city: Place) {
      const index = city.id === defaultCity.id ? cityAirports : directory;
      return index && nearbyAirports(city, index);
    }
    return { start: nearby(from), end: to && nearby(to) };
  }, [from, to, cityAirports, directory]);
  const markers = useMemo(() => to ? noMarkers : options.start?.map(x => x.airport) ?? noMarkers, [options, to]);

  return (
    <section id="explore-world-map" aria-labelledby="explore-world-map-title" ref={section} className={s.world}>
      <h2 id="explore-world-map-title" className={shared.title}>Explore World Map</h2>
      <p className={shared.description}>Find a city to see its local time, weather and nearby airports. Add a second city to compare clocks and measure the straight-line distance.</p>
      <div className={s.search}>
        <div className={s.field}>
          <span className={s.badge}>A</span>
          <CitySearch field="from" selection={from.name} choose={setFrom} />
        </div>
        <button type="button" className={s.swap} aria-label="Swap cities" title="Swap cities"
          disabled={!to} onClick={() => { if (to) { setFrom(to); setTo(from); } }}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
            <path d="M3 8h17l-5-5M21 16H4l5 5" />
          </svg>
        </button>
        <div className={s.field}>
          <span className={s.badge}>B</span>
          <CitySearch field="to" selection={to?.name} choose={setTo} />
          {to && <button type="button" aria-label="Clear second city" onClick={() => setTo(undefined)}>×</button>}
        </div>
      </div>
      <div role="status">
        {to && <div className={s.summary}>
          <span>Straight-line distance <b>{distance(distanceKm(from, to))}</b></span>
          {now > 0 && <span>{to.name} · {difference(timeDifference(from.timezone, to.timezone, now), from.name)}</span>}
        </div>}
      </div>
      <div className={s.layout}>
        <div className={s.canvas}>
          {active ? <TripCanvas from={from} to={to} airports={markers} /> :
            <div className={s.placeholder}><noscript>Enable JavaScript to search and compare cities or open the map below.</noscript></div>}
        </div>
        <div className={s.cards}>
          <CityCard key={from.id} city={from} letter="A" now={now} listFailed={failed} airports={options.start} {...tools} />
          {to && <CityCard key={to.id === from.id ? 'repeat' : to.id} city={to} letter="B" now={now} listFailed={failed} airports={options.end} {...tools} />}
          {needDirectory && failed && <button type="button" onClick={() => setFailed(false)}>Retry airport list</button>}
        </div>
      </div>
      <div className={s.links}>
        <a href="#live-flights-map">Check flight status ↑</a>
        <a href={mapUrl(from)} target="_blank" rel="noopener noreferrer">Open {from.name} in OpenStreetMap ↗</a>
        {to && <a href={mapUrl(to)} target="_blank" rel="noopener noreferrer">Open {to.name} in OpenStreetMap ↗</a>}
      </div>
      <p className={s.credit}>Airport distances are measured from city centers. Select a code for delays and flight boards.
        {' '}Cities by <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),
        airports by <a href="https://ourairports.com/data/">OurAirports</a>, forecasts by <a href="https://api.met.no/">MET Norway</a>.</p>
    </section>
  );
}
