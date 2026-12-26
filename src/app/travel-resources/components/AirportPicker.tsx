'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { airportIndex, flightLinks, searchAirports } from '@/utils/airports';
import type { Airport } from '@/utils/airports';
import s from './FlightMap.module.scss';

const pageSize = 40;
const location = (a: Airport) => [a.city, a.region, a.country].filter(Boolean).join(', ');

export default function AirportPicker({ selected, choose, children }: {
  selected: Airport | null;
  choose: (item: Airport | null) => void;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState<Airport[]>([]);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const matches = useMemo(() => searchAirports(index, text), [index, text]);
  const links = selected && flightLinks(selected);

  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (!open || index.length) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let disposed = false;
    fetch('/data/airports-v1.json', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(rows => { if (!disposed) setIndex(airportIndex(rows)); })
      .catch(() => { if (!disposed) { setFailed(true); setOpen(false); } })
      .finally(() => clearTimeout(timer));
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [open, index.length]);

  useEffect(() => {
    if (active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function search(query: string) {
    setText(query);
    setOpen(true);
    setActive(-1);
    setLimit(pageSize);
    if (list.current) list.current.scrollTop = 0;
  }

  function select(item: Airport) {
    choose(item);
    setText('');
    setOpen(false);
    input.current?.blur();
  }

  // Keep the original native FAA form usable before hydration and on a failed download.
  if (!ready || failed) return (
    <>
      {failed && <p role="status" className={s.notice}>Worldwide search unavailable. <button type="button"
        onClick={() => { setFailed(false); setOpen(true); }}>Retry</button></p>}
      {children}
    </>
  );

  return (
    <>
      <h3><label htmlFor="flight-airport">Airport delays &amp; flight boards</label></h3>
      <div className={s.lookup} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
        <input ref={input} type="search" id="flight-airport" autoComplete="off" spellCheck={false}
          role="combobox" aria-autocomplete="list" aria-controls="airport-list" aria-expanded={open}
          aria-activedescendant={open && active >= 0 ? 'airport-' + matches[active]?.code : undefined}
          placeholder="Search city, airport or code" maxLength={96}
          value={!open && selected ? selected.code + ' · ' + (selected.city || selected.name) : text}
          onFocus={() => search(selected ? '' : text)}
          onClick={() => { if (!open) search(text); }}
          onChange={event => { search(event.target.value); if (selected) choose(null); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              input.current?.blur();
            } else if (event.key === 'Enter' && open) {
              event.preventDefault();
              if (matches.length) select(matches[Math.max(active, 0)]);
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              if (!open) { search(''); return; }
              if (!matches.length) return;
              const next = event.key === 'ArrowDown' ? (active + 1) % matches.length
                : active <= 0 ? matches.length - 1 : active - 1;
              setLimit(n => Math.max(n, next + 1));
              setActive(next);
            }
          }}
        />
        <div className={s.dropdown} hidden={!open}>
          <div role="status">
            {!index.length ? <p>Loading airports…</p> : !matches.length ?
              <p>No matching airport. Try the three-letter airport code or another city.</p> : null}
          </div>
          <ul ref={list} id="airport-list" role="listbox" aria-label="Airports worldwide"
            onScroll={event => {
              const el = event.currentTarget;
              if (el.scrollTop + el.clientHeight > el.scrollHeight - 120) setLimit(n => n + pageSize);
            }}>
            {open && matches.slice(0, limit).map((item, i) => (
              <li key={item.code} id={'airport-' + item.code} role="option" aria-selected={active === i}
                aria-setsize={matches.length} aria-posinset={i + 1}
                onMouseDown={event => event.preventDefault()} onClick={() => select(item)}>
                <b>{item.code}</b><div>{item.name}<small>{location(item)}</small></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {selected && links && (
        <div className={s.selection} role="status">
          <p><b>{selected.name}</b> · {location(selected)}</p>
          <div className={s.actions}>
            {[...(links.delay ? [links.delay] : []), ...links.boards].map(({ label, url }) =>
              <a href={url} key={label} target="_blank" rel="noopener noreferrer"
                aria-label={label + ' for ' + selected.code + ' in a new tab'}>{label} <span aria-hidden="true">↗</span></a>
            )}
          </div>
          <small>{links.delay && selected.faa ? 'FAA · ' : ''}{links.provider}{selected.backup ? ' · Alternate board on FlightView' : ' · Coverage varies by airport.'}</small>
        </div>
      )}
    </>
  );
}
