'use client';

import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { airportHref, resourcePaths } from '@/utils/resourcePaths';
import { tripLink } from '@/utils/trackTrip';
import type { Airport } from '@/utils/airports';
import { defaultCity } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';
import { useForecast, type WeatherState } from './useForecast';
import sections from './tripSections';
import './plan-trip.scss';

// Keep the search widgets and their styles out of the initial news archive.
const TripSearch = dynamic(() => import('./TripSearch'), {
  ssr: false, loading: () => <span role="status">Loading search…</span>,
});

function ForecastPreview({ place, metric, shared }: { place: Place; metric: boolean; shared?: WeatherState }) {
  const [now, setNow] = useState(0);
  const preview = useForecast(now && !shared ? place : undefined);
  const { forecast } = shared ?? preview;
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
  const hour = now > 0 && forecast && Date.parse(forecast.updated) >= now - 12 * 3600000
    ? forecast.hours.find(h => Date.parse(h.time) >= now) : undefined;
  const city = place.id === defaultCity.id ? 'New York' : place.name + ', ' + place.code;
  return (
    <span ref={target}>{city} · {hour ? (
      <time dateTime={hour.time}>
        {Math.round(metric ? hour.temp : 32 + hour.temp * 1.8)}°{metric ? 'C' : 'F'} {new Date(hour.time).toLocaleTimeString('en-US', {
          timeZone: place.timezone, weekday: 'short', hour: 'numeric',
        })}
      </time>
    ) : '7-day forecast'}</span>
  );
}

function MapPreview() {
  return (
    <svg aria-hidden="true" className="plan-trip__map" viewBox="0 0 100 50">
      <path d="M1 9 12 5 26 7 37 4 32 14 26 16 21 23 26 27 30 25 40 29 34 37 30 46 28 43 25 33 25 28 18 23 12 14 6 12 1 15ZM37 3 50 2 42 11 38 9ZM44 17 49 14 50 10 55 7 59 10 68 6 81 5 98 10 91 14 86 13 85 21 77 22 78 28 72 23 68 29 65 21 63 25 58 19 53 16 49 19ZM45 21 53 19 59 25 62 25 56 36 52 40 49 30 44 28ZM80 36 89 32 93 39 89 43 84 40 79 41Z" />
      <path d="M20 17 Q37 0 49 15" fill="none" stroke="currentColor" strokeDasharray="3 2" />
      <circle cx="20" cy="17" r="2"/><circle cx="49" cy="15" r="2"/>
    </svg>
  );
}

type Props = {
  current: keyof typeof resourcePaths | 'resources';
  dashboard?: { airport: Airport | null; place: Place; weather: WeatherState; metric: boolean };
};

export default function PlanYourTrip({ current, dashboard }: Props) {
  const [chosenAirport, setAirport] = useState<Airport>();
  const [chosenCity, setCity] = useState<Place>();
  const airport = chosenAirport ?? dashboard?.airport;
  const metric = dashboard?.metric ?? false;
  const city = chosenCity ?? dashboard?.place ?? defaultCity;
  const origin = sections.find(section => section.id === current)?.action ?? 'resources';
  const [panel, setPanel] = useState<'airport' | 'city' | null>(null);
  const flightLink = useRef<HTMLAnchorElement>(null);
  const weatherLink = useRef<HTMLAnchorElement>(null);

  function picker(kind: 'airport' | 'city', label: string) {
    return (
      <button type="button" aria-expanded={panel === kind} aria-controls="trip-search"
        onClick={() => setPanel(panel === kind ? null : kind)}>
        {label}<span aria-hidden="true">⌄</span>
      </button>
    );
  }

  return (
    <section className={dashboard ? 'plan-trip plan-trip--hub' : 'plan-trip'} aria-labelledby="plan-trip">
      <div className="plan-trip__heading">
        <h2 id="plan-trip">Plan your trip</h2>
        {current !== 'resources' && (
          <a href="/travel-resources" {...tripLink(origin, 'resources')}>All travel resources <span aria-hidden="true">→</span></a>
        )}
      </div>
      <nav className="plan-trip__cards" aria-label="Travel tools and guides">
        {sections.filter(section => section.id !== current).map(({ id, action, label, icon }) => {
          const flights = action === 'flights';
          const weather = action === 'weather';
          const href = flights && airport ? airportHref(airport.code, true)
            : weather && city.id !== defaultCity.id ? resourcePaths[id] + '?stop=' + city.id : resourcePaths[id];
          return (
            <div className="plan-trip__card" key={id}>
              <a ref={flights ? flightLink : weather ? weatherLink : undefined} href={href} {...tripLink(origin, action)}>
                <svg aria-hidden="true" viewBox="0 0 24 24">{icon}</svg>
                {action === 'map' && <MapPreview />}
                {(action === 'guides' || action === 'news') && (
                  <Image className="plan-trip__cover" alt="" width={72} height={36} unoptimized
                    src={action === 'guides' ? '/travel-news/singapore.webp' : '/travel-news/downeaster.webp'} />
                )}
                <b>{label}</b>
                {flights && <span>{airport ? airport.code + ' · ' + (airport.city || airport.name) : 'Check flights and delays'}</span>}
                {weather && <ForecastPreview place={city} metric={metric}
                  shared={dashboard?.place.id === city.id ? dashboard.weather : undefined} />}
                {action === 'news' && <span>Route changes and deals</span>}
                {action === 'map' && <span>Compare two cities</span>}
                {action === 'guides' && <span>Find an itinerary</span>}
              </a>
              {flights && picker('airport', 'Find airport')}
              {weather && picker('city', 'Find city')}
            </div>
          );
        })}
      </nav>
      <div className="plan-trip__search" id="trip-search" hidden={!panel}>
        {panel && (
          <TripSearch panel={panel}
            airport={item => {
              setAirport(item);
              setPanel(null);
              flightLink.current?.focus();
            }}
            city={item => {
              setCity(item);
              setPanel(null);
              weatherLink.current?.focus();
            }}
          />
        )}
      </div>
      <p className="plan-trip__sources">
        {origin !== 'weather' && (
          <>
            Forecast in local time and °{metric ? 'C' : 'F'} from <a href="https://api.met.no/">MET Norway</a>.
            {' '}Cities from <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
          </>
        )}
        {origin !== 'flights' && <> Airports from <a href="https://ourairports.com/data/">OurAirports</a>.</>}
      </p>
    </section>
  );
}
