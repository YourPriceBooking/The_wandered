'use client';

import { sendGAEvent } from '@next/third-parties/google';
import { useEffect, useMemo, useRef, useState } from 'react';

import { stops, windyLinks, forecastDays, defaultTimes, amountLabel, drierTime } from '@/utils/weather';
import type { Forecast, Day, LocalHour } from '@/utils/weather';
import type { Place } from '@/utils/weatherCities';
import CitySearch from './CitySearch';
import styles from '../Travel-resources.module.scss';
import s from './Weather.module.scss';

const guideLabels: Record<string, string> = {
  'big-meadows': 'Shenandoah', 'mount-royal': 'Mount Royal',
};
type Result = Forecast & { place: Place };

function track(name: string, value: string) {
  sendGAEvent('event', name, { tool: 'weather', action: value });
}

function conditions(symbol: string) {
  const code = symbol.split('_')[0].replace(/^lights(sleet|snow)/, 'light$1');
  if (!code) return '';
  const parts = code.replace(/(light|heavy|partly|clear|fair|sky|rain|snow|sleet|showers|and|thunder)/g, ' $1 ').trim().replace(/ +/g, ' ');
  return parts[0].toUpperCase() + parts.slice(1);
}

function WeatherIcon({ symbol }: { symbol: string }) {
  if (!symbol) return null;
  const clear = symbol.startsWith('clearsky');
  const partly = symbol.startsWith('partlycloudy') || symbol.startsWith('fair');
  return (
    <svg aria-hidden="true" viewBox="0 0 50 48" width="42" height="40">
      {(clear || partly) && (
        <g transform={clear ? 'translate(25,23)' : 'translate(31,15) scale(.78)'}>
          {symbol.endsWith('_night')
            ? <path fill="#7891ad" d="M6 -13a14 14 0 1 0 8 18A13 13 0 0 1 6 -13" />
            : <><circle r="10" fill="#f3b754" /><path d="M0 -14v-4M0 14v4M14 0h4M-14 0h-4M10 -10l3 -3M10 10l3 3M-10 10l-3 3M-10 -10l-3 -3" stroke="#b76c14" strokeWidth="2.5" strokeLinecap="round" /></>}
        </g>
      )}
      {!clear && <path d="M12 34a8 8 0 0 1 0-16 12 12 0 0 1 23-1 9 9 0 0 1 2 17Z" fill={partly ? '#e6f3f6' : '#c8dce4'} stroke="#466777" strokeWidth="2" />}
      {symbol.includes('thunder') ? <path fill="#b8740a" d="M24 27h8l-7 8h5L18 48l4-10h-6z" />
        : symbol.includes('snow') ? <path fill="none" stroke="#467b94" strokeWidth="2" d="M14 38v8m-4-4h8m7-4v8m-4-4h8m7-4v8m-4-4h8" />
        : /rain|sleet/.test(symbol) ? <path stroke="#247196" strokeWidth="3" strokeLinecap="round" d="M16 38l-3 6m14-6-3 6m14-6-3 6" />
        : symbol === 'fog' && <path stroke="#67848b" strokeWidth="2" d="M2 39h38M9 44h39" />}
    </svg>
  );
}

function Reading({ hours, index, label, change, metric }: {
  hours: LocalHour[]; index: number; label: string; change: (value: number) => void; metric: boolean;
}) {
  const item = hours[index];
  const temp = Math.round(metric ? item.temp : 32 + item.temp * 1.8);
  const wind = item.wind === null ? '—' : Math.round(item.wind * (metric ? 3.6 : 2.236936)) + (metric ? ' km/h' : ' mph');
  return (
    <div className={s.reading}>
      <select aria-label={label} value={index} onChange={e => change(Number(e.target.value))}>
        {hours.map((h, i) => <option key={h.time} value={i}>{h.clock}</option>)}
      </select>
      <strong><WeatherIcon symbol={item.symbol} />{temp}°{metric ? 'C' : 'F'}</strong>
      <b>{conditions(item.symbol)}</b>
      <dl>
        <div><dt>Precip.{item.period && ' next ' + item.period + 'h'}</dt><dd>{amountLabel(item.amount, metric)}</dd></div>
        <div><dt>Wind</dt><dd>{wind}</dd></div>
      </dl>
    </div>
  );
}

function Comparison({ day, metric, id }: { day: Day; metric: boolean; id: string }) {
  const { hours } = day;
  const [[a, b], setTimes] = useState(() => defaultTimes(hours));
  const first = hours[a], second = hours[b];
  const less = second && drierTime(first, second, metric);
  const same = second && first.period === second.period && first.amount !== null && second.amount !== null;
  function change(left: number, right: number) {
    setTimes([left, right]);
    track('weather_compare_change', 'time');
  }
  return (
    <>
      <div className={s.readings}>
        <Reading hours={hours} index={a} label="First local time" change={n => change(n, n === b ? a : b)} metric={metric} />
        {second && <Reading hours={hours} index={b} label="Second local time" change={n => change(n === a ? b : a, n)} metric={metric} />}
      </div>
      <div className={s.advice} role="status">
        {!second ? 'One forecast time left for this day. Choose another date to compare times.'
          : less ? 'Less precipitation expected in the ' + less.period + '-hour period starting at ' + less.clock + '.'
          : same ? 'Similar precipitation expected for both periods.'
          : 'Choose two times with the same precipitation interval to compare amounts.'}
        {id === 'big-meadows' && ' Fog and road closures can vary along Skyline Drive. Check park conditions before you go.'}
        {id === 'mount-royal' && less && Math.min(first.hour, second.hour) >= 7 && Math.max(first.hour, second.hour) < 18 && (less === (a < b ? first : second)
          ? ' Consider the lookout first, then Jean-Talon Market. Check opening hours before you go.'
          : ' Consider Jean-Talon Market first, once it opens, and the lookout later. Clouds may still affect the view.')}
      </div>
    </>
  );
}

function WeatherCard({ result, metric, now }: { result: Result; metric: boolean; now: number }) {
  const { place, updated, hours } = result;
  const days = useMemo(() => forecastDays(hours, place.timezone, now), [hours, place.timezone, now]);
  const [key, setKey] = useState('');
  const day = days.find(d => d.key === key) ?? days[0];
  if (!day || Date.parse(updated) < now - 12 * 3600000) return <p role="status">Forecast unavailable. Check the map below.</p>;
  const stamp = new Intl.DateTimeFormat('en-US', { timeZone: place.timezone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  return (
    <article className={s.card} aria-label="Destination forecast">
      <div className={s.destination}>
        <div>
          <h3>{place.name}</h3>
          <p>{[place.region, place.country].filter(Boolean).join(', ')}</p>
          <small>Forecast updated {stamp.format(Date.parse(updated))}</small>
        </div>
        <svg aria-hidden="true" viewBox="0 0 250 100" preserveAspectRatio="xMaxYMax slice">
          <circle cx="166" cy="32" r="21" fill="#efb36f"/>
          <path fill="#b7cab7" d="M0 77 61 50 81 55 108 44 144 62 205 35 250 55V105H0Z"/>
          <path fill="#799e89" d="M0 90 45 68 76 73 145 52 165 59 199 47 250 63V105H0Z"/>
          <path fill="#325a4a" d="M0 100Q70 70 135 73T250 54V105H0Z"/>
          <path fill="#f6e7be" d="M65 100Q62 91 112 88T107 79Q89 76 137 73Q103 77 117 79C175 86 155 89 116 93Q90 96 91 100Z"/>
        </svg>
      </div>
      <div className={s.days} role="group" aria-label="Local forecast date">
        {days.map(d => <button key={d.key} type="button" aria-pressed={day === d} onClick={() => {setKey(d.key); track('weather_compare_change', 'date');}}>
          {d.weekday}<span>{d.date}</span>
        </button>)}
      </div>
      <Comparison key={day.hours[0].time} day={day} metric={metric} id={place.id} />
    </article>
  );
}

export default function WeatherWidget({ initialPlace }: { initialPlace: Place }) {
  const [metric, setMetric] = useState(false);
  const [selected, setSelected] = useState(initialPlace);
  const map = windyLinks(selected, metric);
  const [forecast, setForecast] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!section.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        track('weather_view', 'visible');
        observer.disconnect();
      }
    });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  function select(place: Place, action: string) {
    setForecast(undefined);
    setFailed(false);
    setSelected({ ...place });
    if (action !== 'retry') track('destination_select', action);
  }

  useEffect(() => {
    const request = new AbortController();
    const id = selected.id;
    async function load() {
      try {
        const response = await fetch('/api/travel-weather?id=' + id, { signal: request.signal });
        if (!response.ok) throw new Error();
        const data: Result = await response.json();
        if (request.signal.aborted) return;
        if (data.place.id !== id || !data.hours.length) throw new Error();
        setNow(Date.now());
        setForecast(data);
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => request.abort();
  }, [selected]);

  useEffect(() => {
    if (!forecast) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [forecast]);

  return (
    <section id="global-weather" aria-labelledby="global-weather-title" className={s.weather} ref={section}>
      <div className={s.heading}>
        <h2 className={styles.title} id="global-weather-title">Travel Weather Forecasts by Destination</h2>
        <div role="group" aria-label="Weather units">
          {[false, true].map(si => <button key={String(si)} type="button" aria-pressed={metric === si}
            onClick={() => setMetric(si)}>{si ? '°C' : '°F'}</button>)}
        </div>
      </div>
      <p className={styles.description}>Find a city worldwide and compare two times on any of the next seven days. All times are local to your destination.</p>
      <CitySearch choose={city => select(city, 'search')} />
      <div className={s.quick} role="group" aria-label="Quick destinations">
        {stops.map(p => <button key={p.id} type="button" aria-pressed={selected.id === p.id}
          onClick={() => select(p, 'shortcut')}>{guideLabels[p.id] ?? p.name}</button>)}
      </div>
      <noscript>Enable JavaScript to search cities, or use the Windy map link below.</noscript>
      <div aria-live="polite">
        {forecast && <span className={s.sr}>Forecast loaded for {forecast.place.name}, {forecast.place.country}.</span>}
        {!forecast && (failed
          ? <p className={s.retry}>Forecast unavailable for {selected.name}. <button type="button" onClick={() => select(selected, 'retry')}>Try again</button></p>
          : <p className={s.loading}>Loading forecast for {selected.name}…</p>)}
      </div>
      {forecast && <WeatherCard key={forecast.place.id} result={forecast} now={now} metric={metric} />}
      <h3 className={s.mapTitle}>Windy map · {selected.name}</h3>
      <p className={s.mapNote}>Explore nearby conditions. Windy uses its own forecast model and timeline.</p>
      <iframe
        className={styles.iframe}
        title={`Windy weather map centered on ${selected.name}, ${selected.country}`}
        src={map.embed}
        width={960}
        height={450}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <div className={s.links} onClick={e => {
        const link = (e.target as HTMLElement).closest('a');
        if (link) track(link.pathname.startsWith('/usa/') || link.pathname.startsWith('/canada/') ? 'tool_to_guide' : 'tool_source_click', link.hostname);
      }}>
        {selected.id === 'big-meadows' && <>
          <a href="/usa/richmond-to-chicago-road-trip">Richmond to Chicago guide</a>
          <a href="https://www.nps.gov/shen/planyourvisit/conditions.htm">Road conditions</a>
        </>}
        {selected.id === 'mount-royal' && <>
          <a href="/canada/48-hours-in-montreal-without-a-car">Montréal weekend guide</a>
          <a href="https://www.marchespublics-mtl.com/en/markets/jean-talon-market">Market hours</a>
        </>}
        <a href={map.full} target="_blank" rel="noopener noreferrer">Open Windy map ↗︎</a>
      </div>
      <p className={s.credit}>Forecast comparison by <a href="https://api.met.no/">MET Norway</a>. City data from <a href="https://www.geonames.org/">GeoNames</a>.
        {' '}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The Wandered indexes locations and converts times and units. Check local alerts before traveling.</p>
    </section>
  );
}
