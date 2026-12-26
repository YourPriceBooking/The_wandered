'use client';

import { useState } from 'react';

import type { Airport } from '@/utils/airports';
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

const airlines = [
  ['American', 'https://www.aa.com/travelInformation/flights/status'],
  ['Delta', 'https://www.delta.com/flightstatus/search'],
  ['Frontier', 'https://www.flyfrontier.com/travel/my-trips/flight-status/'],
  ['JetBlue', 'https://www.jetblue.com/flight-tracker-and-status'],
  ['Southwest', 'https://www.southwest.com/air/flight-status/'],
  ['United', 'https://www.united.com/en/us/flightstatus'],
];

export default function FlightMap() {
  const [selected, choose] = useState<Airport | null>(null);
  const mapUrl = 'https://globe.adsbexchange.com/' +
    (selected ? '?lat=' + selected.lat + '&lon=' + selected.lon + '&zoom=11' : '');
  return (
    <section id="live-flights-map" aria-labelledby="live-flights-map-title" className={s.flights}>
      <div className={s.heading}>
        <h2 id="live-flights-map-title" className={shared.title}>✈️ Live Flights Map</h2>
        <a href={mapUrl} target="_blank" rel="noopener noreferrer">
          Open ADS-B Exchange in a new tab <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className={shared.description}>
        Find an airport worldwide to see nearby aircraft and open its flight board. Check both airports for delays and confirm your flight with the airline.
      </p>
      <div className={s.checks}>
        <div>
          <AirportPicker selected={selected} choose={choose}>
            <h3><label htmlFor="flight-airport">U.S. airport delays</label></h3>
            <form action="https://www.fly.faa.gov/fly/flyfaa/flyfaaindex" method="get" target="_blank" rel="noopener noreferrer">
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
          <a className={s.national} href="https://nasstatus.faa.gov/" target="_blank" rel="noopener noreferrer">
            See U.S. delays on FAA <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div>
          <h3>Flight status by airline</h3>
          <ul className={s.airlines}>
            {airlines.map(([name, url]) => (
              <li key={name}>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={name + ' flight status in a new tab'}>
                  {name} <span aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <iframe className={shared.iframe} title={'Live aircraft tracking map from ADS-B Exchange' + (selected ? ' near ' + selected.code : '')}
        src={mapUrl} width={960} height={450} loading="lazy" />
      <p className={s.credit}>
        Aircraft data courtesy of ADS-B Exchange. Coverage varies by location. Airport directory from{' '}
        <a href="https://ourairports.com/data/" target="_blank" rel="noopener noreferrer">OurAirports <span aria-hidden="true">↗</span></a>.
      </p>
    </section>
  );
}
