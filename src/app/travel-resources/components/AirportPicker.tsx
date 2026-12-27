import type { ReactNode } from 'react';
import { airportIndex, flightLinks, searchAirports } from '@/utils/airports';
import { flightSource } from '@/utils/trackFlights';
import type { Airport } from '@/utils/airports';
import DirectoryPicker from './DirectoryPicker';
import s from './FlightMap.module.scss';

const location = (a: Airport) => [a.city, a.region, a.country].filter(Boolean).join(', ');

export default function AirportPicker({ selected, choose, children, Heading }: {
  Heading: 'h2' | 'h3';
  selected: Airport | null;
  choose: (item: Airport | null) => void;
  children: ReactNode;
}) {
  const links = selected && flightLinks(selected);
  return (
    <>
      <DirectoryPicker Heading={Heading}
        kind="airport" label="Airport delays & flight boards" placeholder="Search city, airport or code"
        empty="No matching airport. Try the three-letter airport code or another city."
        buildIndex={airportIndex} find={searchAirports} details={location}
        selection={selected ? selected.code + ' · ' + (selected.city || selected.name) : ''}
        choose={choose}
      >
        {selected ? <Heading>Airport delays &amp; flight boards</Heading> : children}
      </DirectoryPicker>
      {selected && links && (
        <div className={s.selection} role="status">
          <p><b>{selected.code} · {selected.name}</b> · {location(selected)}</p>
          <div className={s.actions}>
            {[...(links.delay ? [links.delay] : []), ...links.boards].map(({ action, label, url }) =>
              <a {...flightSource(action, { airport_code: selected.code })} href={url} key={label} target="_blank" rel="noopener noreferrer"
                aria-label={label + ' for ' + selected.code + ' in a new tab'}>{label} <span aria-hidden="true">↗</span></a>
            )}
          </div>
          <small>{links.delay && selected.faa ? 'FAA · ' : ''}{links.provider}{selected.backup ? ' · Alternate board on FlightView' : ' · Coverage varies by airport.'}</small>
        </div>
      )}
    </>
  );
}
