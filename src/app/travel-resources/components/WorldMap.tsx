'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { airportHref, resourcePaths } from '@/utils/resourcePaths';
import { airportIndex, type Airport } from '@/utils/airports';
import { mapGuides, type MapGuide } from '@/utils/mapGuides';
import { openMapPin, readMapPopup, trackMap } from '@/utils/trackMap';
import { distanceKm, nearbyAirports, timeDifference } from '@/utils/tripMap';
import { conditions, defaultCity } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';
import GuideList from './GuideList';
import CitySearch from './CitySearch';
import { useForecast, type WeatherState } from './useForecast';
import shared from '../Travel-resources.module.scss';
import s from './WorldMap.module.scss';

const TripCanvas = dynamic(() => import('./TripCanvas'), {
  ssr: false,
  loading: ({ error }) => <p className={s.placeholder} role="status">{error
    ? 'Map unavailable. Use the OpenStreetMap link below.' : 'Loading map…'}</p>,
});

type DashboardTools = {
  forecastCity: Place;
  weather: WeatherState;
  metric: boolean;
  showForecast: (place: Place) => void;
  showAirport: (airport: Airport) => void;
};

type Props = {
  initialGuide?: MapGuide;
  cityAirports: Airport[];
} & ({ standalone: true; initialPlace: Place } | ({ standalone?: false } & DashboardTools));

const flightsPath = resourcePaths['live-flights-map'];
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

function CityCard({ city, letter, now, airports, listFailed, dashboard }: {
  city: Place; letter: string; now: number; listFailed: boolean; airports?: ReturnType<typeof nearbyAirports>;
  dashboard?: DashboardTools;
}) {
  const CityHeading = dashboard ? 'h3' : 'h2';
  const metric = dashboard?.metric ?? false;
  const sharedWeather = city.id === dashboard?.forecastCity.id ? dashboard.weather : undefined;
  const extra = useForecast(now && !sharedWeather ? city : undefined);
  const { forecast, failed } = sharedWeather ?? extra;
  const hour = forecast?.hours.find(h => Date.parse(h.time) >= now && Date.parse(h.time) < now + 3600000);
  const units = metric ? '°C' : '°F';
  const clock = now ? new Intl.DateTimeFormat('en-US', {
    timeZone: city.timezone, weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(now) : '';
  return (
    <article className={s.card} aria-label={letter + ' · ' + city.name}>
      <CityHeading><span className={s.badge}>{letter}</span>{city.name}</CityHeading>
      <p>{[city.region, city.country].filter(Boolean).join(', ')}</p>
      {now > 0 && <>
        <strong>{clock}</strong>
        <p>{difference(timeDifference(Intl.DateTimeFormat().resolvedOptions().timeZone, city.timezone, now), 'your location')}</p>
      </>}
      {(now > 0 || !dashboard) && (
        <div className={s.forecast}>
          {now > 0 && (hour && forecast && now - Date.parse(forecast.updated) < 12 * 3600000
            ? <span>Next hour · <b>{Math.round(metric ? hour.temp : 32 + hour.temp * 1.8)}{units}</b>
              {' '}{conditions(hour.symbol)}</span>
            : (forecast || failed) ? 'Forecast unavailable' : 'Loading forecast…')}
          {dashboard ? (
            <button type="button" aria-label={'7-day forecast for ' + city.name}
              onClick={() => { trackMap('map_action', 'forecast'); dashboard.showForecast({ ...city }); jumpTo('global-weather'); }}>
              7-day forecast ↑
            </button>
          ) : (
            <a href={resourcePaths['global-weather'] + '?stop=' + encodeURIComponent(city.id)}
              aria-label={'7-day forecast for ' + city.name} onClick={() => trackMap('map_action', 'forecast')}
              onAuxClick={e => { if (e.button === 1) trackMap('map_action', 'forecast'); }}>
              7-day forecast →
            </a>
          )}
        </div>
      )}
      <div className={s.airports}>
        <b>Nearby airports</b>
        {airports?.length ? <div>{airports.map(({ airport, km }) =>
          <a key={airport.code} title={airport.name + ' · ' + distance(km)}
            aria-label={airport.code + ' flight boards, ' + airport.name + ', ' + distance(km)}
            href={airportHref(airport.code, !dashboard)}
            onAuxClick={event => { if (event.button === 1) trackMap('map_action', 'airport'); }}
            onClick={event => {
              trackMap('map_action', 'airport');
              if (!dashboard || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              dashboard.showAirport(airport);
              jumpTo('live-flights-map');
            }}>
            {airport.code}<small>{metric ? number.format(km) + ' km' : number.format(km / 1.609344) + ' mi'}</small>
          </a>
        )}</div> : <p>{airports ? 'No major or regional airports listed within 62 mi.' : listFailed ? 'Airport list unavailable' : 'Loading airports…'}</p>}
      </div>
    </article>
  );
}

// Keep the selected guide shareable without reloading the flight and weather tools.
function updateMapLink(standalone: boolean, guide?: MapGuide, city?: Place) {
  const url = new URL(window.location.href);
  // On the shared dashboard, stop belongs to the separate weather widget.
  if (standalone) {
    if (city) url.searchParams.set('stop', city.id);
    else url.searchParams.delete('stop');
  }
  if (guide) {
    url.searchParams.set('map', guide.id);
    url.hash = standalone ? '' : 'explore-world-map';
  } else {
    url.searchParams.delete('map');
  }
  if (url.href !== window.location.href) window.history.replaceState(null, '', url);
}

export default function WorldMap(props: Props) {
  const { initialGuide, cityAirports, standalone = false } = props;
  const dashboard = props.standalone ? undefined : props;
  const MapHeading = standalone ? 'h1' : 'h2';
  const GroupHeading = standalone ? 'h2' : 'h3';
  const initialCity = props.standalone ? props.initialPlace : initialGuide?.place ?? defaultCity;
  const [from, setFrom] = useState(initialCity);
  const [selectedGuide, setSelectedGuide] = useState(initialGuide);
  const [overview, setOverview] = useState(false);
  const [to, setTo] = useState<Place>();
  const [now, setNow] = useState(0);
  const [directory, setDirectory] = useState<Airport[]>();
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);

  function pickGuide(guide: MapGuide, source: 'overview' | 'list' = 'list') {
    setOverview(false);
    setFrom(guide.place);
    setTo(undefined);
    // A second click should reopen a popup the reader previously closed.
    setSelectedGuide({ ...guide });
    updateMapLink(standalone, guide);
    trackMap('map_guide_open', source, guide);
    requestAnimationFrame(() => {
      canvas.current?.focus({ preventScroll: true });
      canvas.current?.scrollIntoView({ block: 'center' });
    });
  }

  function choose(city: Place, field: 'from' | 'to') {
    setSelectedGuide(undefined);
    if (field === 'from') {
      setFrom(city);
      updateMapLink(standalone, undefined, city);
    } else {
      setTo(city);
      // A catalog link still refers to A while comparing it with another city.
      if (!standalone) updateMapLink(false);
    }
    trackMap('map_city_select', field);
    if (field === 'to' || to) trackMap('map_compare', 'cities');
  }

  useEffect(() => {
    if (!canvas.current || !('IntersectionObserver' in window)) { setNow(Date.now()); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setNow(Date.now());
      trackMap('map_view', initialGuide ? 'preselected' : 'visible', initialGuide);
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [initialGuide]);

  const active = now > 0;
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [active]);

  const needDirectory = from.id !== initialCity.id || (!!to && to.id !== initialCity.id);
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
      const index = city.id === initialCity.id ? cityAirports : directory;
      return index && nearbyAirports(city, index);
    }
    return { start: nearby(from), end: to && nearby(to) };
  }, [from, to, cityAirports, directory, initialCity.id]);
  const markers = useMemo(() => to ? noMarkers : options.start?.map(x => x.airport) ?? noMarkers, [options, to]);

  return (
    <section id="explore-world-map" aria-labelledby="explore-world-map-title" className={s.world}>
      <noscript><style>{`.${s.heading} button, .${s.search} { display: none; }`}</style></noscript>
      <div className={s.heading}>
        <MapHeading id="explore-world-map-title" className={standalone ? shared.headerTitle : shared.title}>
          Interactive World Map &amp; Distance Calculator
        </MapHeading>
        <button type="button" onClick={() => {
          trackMap('map_action', overview ? 'back' : 'overview');
          setOverview(!overview);
        }}>{overview ? 'Back to city search' : 'Show all ' + mapGuides.length + ' guide locations'}</button>
      </div>
      <p className={shared.description}>{overview
        ? 'Select a book icon to read a guide. Select a number to zoom in, or choose a place from the list.'
        : 'Choose a city for A to see local time, weather and nearby airports. Add a second city for B to compare clocks and see the straight-line distance in miles and kilometers. Select a book icon to read a guide.'}</p>
      <div className={s.search} hidden={overview}>
        <div className={s.field}>
          <span className={s.badge}>A</span>
          <CitySearch field="from" selection={from.name} choose={city => choose(city, 'from')} />
        </div>
        <button type="button" className={s.swap} aria-label="Swap cities" title="Swap cities"
          disabled={!to} onClick={() => {
            if (!to) return;
            trackMap('map_action', 'swap');
            setFrom(to);
            setTo(from);
            updateMapLink(standalone, undefined, to);
          }}>
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
            <path d="M3 8h17l-5-5M21 16H4l5 5" />
          </svg>
        </button>
        <div className={s.field}>
          <span className={s.badge}>B</span>
          <CitySearch field="to" selection={to?.name} choose={city => choose(city, 'to')} />
          {to && <button type="button" aria-label="Clear second city" onClick={() => { trackMap('map_action', 'clear'); setTo(undefined); }}>×</button>}
        </div>
      </div>
      <div role="status">
        {!overview && to && <div className={s.summary}>
          <span>Straight-line distance <b>{distance(distanceKm(from, to))}</b></span>
          {now > 0 && <span>{to.name} · {difference(timeDifference(from.timezone, to.timezone, now), from.name)}</span>}
        </div>}
      </div>
      <div className={s.layout}>
        <div className={s.canvas} ref={canvas} tabIndex={-1}>
          {active ? <TripCanvas standalone={standalone} from={from} to={to} airports={markers} overview={overview}
            selectedGuide={selectedGuide} onGuideOpen={openMapPin} onGuideRead={readMapPopup} /> :
            <div className={s.placeholder}><noscript>Enable JavaScript to search and compare cities or open the map below.</noscript></div>}
        </div>
        {overview ? <div className={s.locations}>
          <GroupHeading>Explore a place</GroupHeading>
          {mapGuides.map(guide => <button type="button" key={guide.id} onClick={() => pickGuide(guide, 'overview')}>
            <span>{guide.label}<small>{guide.place.region || guide.place.country}</small></span>
            <span aria-hidden="true">→</span>
          </button>)}
        </div> : <div className={s.cards}>
          <CityCard key={from.id} city={from} letter="A" now={now} listFailed={failed} airports={options.start} dashboard={dashboard} />
          {to && <CityCard key={to.id === from.id ? 'repeat' : to.id} city={to} letter="B" now={now} listFailed={failed} airports={options.end} dashboard={dashboard} />}
          {needDirectory && failed && <button type="button" onClick={() => setFailed(false)}>Retry airport list</button>}
        </div>}
      </div>
      <div className={s.links}>
        <a href={standalone ? flightsPath : '#live-flights-map'} onClick={() => trackMap('map_action', 'flights')}
          onAuxClick={event => { if (event.button === 1) trackMap('map_action', 'flights'); }}>
          Check flight status {standalone ? '→' : '↑'}
        </a>
        {!overview && <a href={mapUrl(from)} target="_blank" rel="noopener noreferrer">Open {from.name} in OpenStreetMap ↗</a>}
        {!overview && to && <a href={mapUrl(to)} target="_blank" rel="noopener noreferrer">Open {to.name} in OpenStreetMap ↗</a>}
      </div>
      <p className={s.credit}>Airport distances are measured from the selected locations. Select a code for delays and flight boards.
        {' '}Cities by <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),
        airports by <a href="https://ourairports.com/data/">OurAirports</a>, forecasts by <a href="https://api.met.no/">MET Norway</a>.</p>
      <GuideList pickGuide={pickGuide} standaloneMap={standalone} />
    </section>
  );
}
