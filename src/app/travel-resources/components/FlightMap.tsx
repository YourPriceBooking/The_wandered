'use client';

import { useEffect, useRef, useState } from 'react';

import { flightSource, trackFlight } from '@/utils/trackFlights';
import type { Airport } from '@/utils/airports';
import AirlinePicker from './AirlinePicker';
import AirportPicker from './AirportPicker';
import shared from '../Travel-resources.module.scss';
import s from './FlightMap.module.scss';

// A small native fallback for readers without JavaScript.
const airports = [
  ['ATL', 'Atlanta'], ['AUS', 'Austin'], ['BWI', 'Baltimore'], ['BOS', 'Boston'],
  ['CLT', 'Charlotte'], ['MDW', 'Chicago Midway'], ['ORD', 'Chicago O’Hare'],
  ['CVG', 'Cincinnati'], ['CLE', 'Cleveland'], ['DAL', 'Dallas Love Field'],
  ['DFW', 'Dallas–Fort Worth'], ['DEN', 'Denver'], ['DTW', 'Detroit'],
  ['FLL', 'Fort Lauderdale'], ['HNL', 'Honolulu'], ['IAH', 'Houston Bush'],
  ['HOU', 'Houston Hobby'], ['IND', 'Indianapolis'], ['MCI', 'Kansas City'],
  ['LAS', 'Las Vegas'], ['LAX', 'Los Angeles'], ['MIA', 'Miami'],
  ['MSP', 'Minneapolis–St. Paul'], ['BNA', 'Nashville'], ['EWR', 'Newark'],
  ['JFK', 'New York Kennedy'], ['LGA', 'New York LaGuardia'], ['OAK', 'Oakland'],
  ['MCO', 'Orlando'], ['PHL', 'Philadelphia'], ['PHX', 'Phoenix'], ['PIT', 'Pittsburgh'],
  ['PDX', 'Portland, OR'], ['RDU', 'Raleigh–Durham'], ['SLC', 'Salt Lake City'],
  ['SAN', 'San Diego'], ['SFO', 'San Francisco'], ['SJC', 'San Jose, CA'],
  ['SEA', 'Seattle–Tacoma'], ['STL', 'St. Louis'], ['TPA', 'Tampa'],
  ['IAD', 'Washington Dulles'], ['DCA', 'Washington Reagan'],
];

export function FlightTracker({ initialAirport }: { initialAirport: Airport | null }) {
  const [selected, setSelected] = useState(initialAirport);
  return <FlightMap standalone selected={selected} setSelected={setSelected} />;
}

export default function FlightMap({ selected, setSelected, standalone = false }: {
  standalone?: boolean;
  selected: Airport | null; setSelected: (airport: Airport | null) => void;
}) {
  const Heading = standalone ? 'h1' : 'h2';
  const Subheading = standalone ? 'h2' : 'h3';
  const initialAirport = useRef(selected).current;
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!section.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (initialAirport) trackFlight('flights_view', 'preselected', { airport_code: initialAirport.code });
      else trackFlight('flights_view', 'visible');
    });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [initialAirport]);

  function choose(item: Airport | null) {
    setSelected(item);
    if (item) trackFlight('airport_select', 'manual', { airport_code: item.code });
  }

  const mapUrl = 'https://globe.adsbexchange.com/' +
    (selected ? '?lat=' + selected.lat + '&lon=' + selected.lon + '&zoom=11' : '');
  return (
    <section id="live-flights-map" aria-labelledby="live-flights-map-title" className={s.flights} ref={section}>
      <div className={s.heading}>
        <Heading id="live-flights-map-title" className={standalone ? shared.headerTitle : shared.title}>
          Live Flight Tracker &amp; Airport Delays
        </Heading>
        <a {...flightSource('aircraft_map', selected ? { airport_code: selected.code } : {})}
          href={mapUrl} target="_blank" rel="noopener noreferrer">
          Open ADS-B Exchange in a new tab <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className={shared.description}>
        Search by city, airport or code to see nearby aircraft and open available flight boards and delay reports.
        For a specific flight, enter a number like AA100 and select the airline to check its status in a new tab.
      </p>
      <div className={s.checks}>
        <div>
          <AirportPicker Heading={Subheading} selected={selected} choose={choose}>
            <Subheading><label htmlFor="flight-airport">U.S. airport delays</label></Subheading>
            <form action="https://www.fly.faa.gov/fly/flyfaa/flyfaaindex" method="get" target="_blank" rel="noopener noreferrer"
              onSubmit={() => trackFlight('tool_source_click', 'faa_form', {}, 'www.fly.faa.gov')}>
              <select id="flight-airport" name="ARPT" defaultValue="" required>
                <option value="" disabled>Choose an airport</option>
                {airports.map(([code, city]) => (
                  <option key={code} value={code}>{code} · {city}</option>
                ))}
              </select>
              <input type="hidden" name="p" value="1" />
              <button type="submit">Check FAA <span aria-hidden="true">↗</span></button>
            </form>
          </AirportPicker>
          <a {...flightSource('national_delays')} className={s.national} href="https://nasstatus.faa.gov/" target="_blank" rel="noopener noreferrer">
            See U.S. delays on FAA <span aria-hidden="true">↗</span>
          </a>
        </div>
        <AirlinePicker Heading={Subheading} />
      </div>
      <iframe className={shared.iframe} title={'Live aircraft tracking map from ADS-B Exchange' + (selected ? ' near ' + selected.code : '')}
        src={mapUrl} width={960} height={450} loading="lazy" />
      <p className={s.credit}>
        Aircraft data courtesy of ADS-B Exchange. Coverage varies by location. Airport directory from{' '}
        <a href="https://ourairports.com/data/" target="_blank" rel="noopener noreferrer">OurAirports <span aria-hidden="true">↗</span></a>.{' '}
        Airline directory adapted from <a href="https://github.com/opentraveldata/opentraveldata" target="_blank" rel="noopener noreferrer">OpenTravelData</a>{' '}
        (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>) and Wikidata.
      </p>
    </section>
  );
}
