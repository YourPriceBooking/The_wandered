'use client';

import { useState } from 'react';
import { airlineIndex, airlineLinks, flightNumber, routeSearch, searchAirlines, sharedCode, unlistedFlight } from '@/utils/airlines';
import type { Airline } from '@/utils/airlines';
import { flightSource, trackFlight } from '@/utils/trackFlights';
import official from '@/utils/airlineStatus.json';
import DirectoryPicker from './DirectoryPicker';
import s from './FlightMap.module.scss';

const shortcuts = [
  ['American', official['AA-AAL']], ['Delta', official['DL-DAL']], ['Frontier', official['F9-FFT']],
  ['JetBlue', official['B6-JBU']], ['Southwest', official['WN-SWA']], ['United', official['UA-UAL']],
];

const details = (a: Airline) => [a.country, a.iata, a.icao].filter(Boolean).join(' · ');

function noMatch(query: string) {
  const flight = unlistedFlight(query);
  return flight ? (
    <>Airline not listed. <a {...flightSource('unlisted_flight')} href={flight.url} target="_blank" rel="noopener noreferrer">
      Look up {flight.label} <span aria-hidden="true">↗</span>
    </a></>
  ) : 'No matching airline. Try its code or search by route below.';
}

export default function AirlinePicker({ Heading }: { Heading: 'h2' | 'h3' }) {
  const [selected, setSelected] = useState<Airline | null>(null);
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const links = selected && airlineLinks(selected, value);

  function choose(item: Airline | null, query: string) {
    setSelected(item);
    setInvalid(false);
    const number = item && /[a-z]/i.test(query) ? flightNumber(item, query) : '';
    setValue(number);
    if (item) trackFlight('airline_select', number ? 'flight_number' : 'manual', { airline_code: item.code });
  }

  return (
    <div>
      <DirectoryPicker Heading={Heading}
        kind="airline" label="Flight status by airline" placeholder="Airline, code or flight number"
        empty={noMatch} disambiguate={sharedCode}
        buildIndex={airlineIndex} find={searchAirlines} details={details}
        selection={selected ? selected.code + ' · ' + selected.name : ''} choose={choose}
      >
        <Heading>Flight status by airline</Heading>
        <ul className={s.airlines}>
          {shortcuts.map(([name, url]) => (
            <li key={name}>
              <a {...flightSource('airline_shortcut')} href={url} target="_blank" rel="noopener noreferrer" aria-label={name + ' flight status in a new tab'}>
                {name} <span aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
      </DirectoryPicker>
      {selected && links ? (
        <div className={s.selection}>
          <label htmlFor="flight-number">Flight number on {selected.name} ({selected.code})</label>
          <form action={links.tracker || undefined} target="_blank" rel="noopener noreferrer" method="get"
            onSubmit={event => {
              if (!links.tracker) {
                event.preventDefault();
                setInvalid(true);
                event.currentTarget.querySelector('input')?.focus();
                return;
              }
              trackFlight('flight_status_check', 'track_flight', { airline_code: selected.code },
                new URL(links.tracker).hostname);
            }}>
            <input id="flight-number" inputMode="numeric" autoComplete="off" spellCheck={false}
              maxLength={16} value={value} placeholder={'e.g. ' + selected.code + ' 123'}
              aria-invalid={invalid} aria-describedby="flight-hint"
              onChange={event => { setValue(event.target.value); setInvalid(false); }} />
            <button type="submit">Track flight <span aria-hidden="true">↗</span></button>
          </form>
          <small id="flight-hint" role="status">
            {invalid ? 'Enter 1–4 digits, with or without ' + selected.code + '.'
              : 'Check the date and route on ' + links.provider + '.'}
          </small>
          <div className={s.alternatives}>
            {links.airline && <a {...flightSource('official_status', { airline_code: selected.code })}
              href={links.airline} target="_blank" rel="noopener noreferrer">
              Official flight status <span aria-hidden="true">↗</span>
            </a>}
            <a {...flightSource(links.board.url === routeSearch ? 'route_search' : 'airline_board', { airline_code: selected.code })}
              href={links.board.url} target="_blank" rel="noopener noreferrer">
              {links.board.label} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      ) : (
        <a {...flightSource('route_search')} className={s.national} href={routeSearch} target="_blank" rel="noopener noreferrer">
          Search by route on FlightStats <span aria-hidden="true">↗</span>
        </a>
      )}
    </div>
  );
}
