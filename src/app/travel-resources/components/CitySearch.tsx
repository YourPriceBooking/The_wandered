import { useEffect, useRef, useState } from 'react';

import type { Place } from '@/utils/weatherCities';
import s from './Weather.module.scss';

type SearchState = 'idle' | 'loading' | 'done' | 'failed';

type SearchProps = {
  choose: (city: Place) => void;
  field?: 'from' | 'to';
  selection?: string;
  focusOnMount?: boolean;
  idPrefix?: string;
  formLabel?: string;
};

export default function CitySearch({ choose, field, selection, focusOnMount, idPrefix = '', formLabel }: SearchProps) {
  const id = idPrefix + (field ? 'map-' + field : 'weather');
  const label = field ? field === 'from' ? 'From city' : 'To city' : 'Search for a city';
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>('idle');
  const [items, setItems] = useState<Place[]>([]);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (focusOnMount) input.current?.focus();
  }, [focusOnMount]);

  function search(value: string) {
    setQuery(value);
    setItems([]);
    setActive(-1);
    setState(value ? 'loading' : 'idle');
  }

  useEffect(() => {
    if (!query) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await fetch('/api/travel-weather?q=' + encodeURIComponent(query), { signal: request.signal });
        if (!result.ok) throw new Error();
        const cities = await result.json();
        if (request.signal.aborted) return;
        setItems(cities);
        setState('done');
      } catch {
        if (!request.signal.aborted) { setState('failed'); setQuery(''); }
      }
    }, 260);
    return () => { clearTimeout(timer); request.abort(); };
  }, [query]);

  function select(city: Place) {
    search('');
    setText('');
    input.current?.blur();
    choose(city);
  }

  const open = state !== 'idle';
  return (
    <form role="search" aria-label={formLabel ?? (field ? label : 'Destination weather')} className={s.search}
      onBlur={e => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        search('');
        setEditing(false);
        if (field) setText('');
      }}
      onSubmit={e => {
        e.preventDefault();
        if (items.length) select(items[Math.max(active, 0)]);
        else if (!query) { search(text.trim()); input.current?.focus(); }
      }}>
      <input ref={input} role="combobox" type="search" aria-label={label}
        placeholder={field === 'to' ? 'Add a city to compare' : 'City, e.g. Paris, TX'} autoComplete="off" spellCheck="false"
        aria-autocomplete="list" aria-expanded={open} aria-controls={id + '-places'}
        aria-activedescendant={active < 0 ? undefined : id + '-place-' + active}
        value={field && !editing ? selection ?? '' : text} maxLength={96} required
        onFocus={() => { setEditing(true); if (!open && text.trim().length >= 2) search(text.trim()); }}
        onChange={e => {
          const value = e.currentTarget.value;
          setText(value);
          const word = value.trim();
          // Ignore padding edits, so an existing request doesn't get cleared.
          const next = word.length >= 2 ? word : '';
          if (next !== query || !next) search(next);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            search('');
            if (field) input.current?.blur();
            return;
          }
          if (!items.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'ArrowDown' ? (active + 1) % items.length
            : (active <= 0 ? items.length : active) - 1;
          setActive(next);
          list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
        }}
      />
      {!field && <button type="submit">Search</button>}
      <div hidden={!open} className={s.results}>
        <div role="status">
          {state === 'loading' && <p>Searching cities…</p>}
          {state === 'failed' && <p>City search is unavailable. Try again in a moment.</p>}
          {state === 'done' && !items.length && <p>No matches. Check the spelling or try a nearby city.</p>}
        </div>
        <ul ref={list} id={id + '-places'} role="listbox" aria-label="Matching cities">
          {items.map((city, i) => (
            <li key={city.id} role="option" id={id + '-place-' + i} aria-selected={active === i}
              onMouseDown={e => e.preventDefault()} onClick={() => select(city)}>
              <b>{city.name}</b> <span>{[city.region, city.country].filter(Boolean).join(', ')}</span>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
