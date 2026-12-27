'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import s from './FlightMap.module.scss';

const pageSize = 40;

interface Props<T> {
  kind: 'airport' | 'airline';
  focusOnMount?: boolean;
  idPrefix?: string;
  Heading: 'h2' | 'h3';
  label: string;
  placeholder: string;
  empty: string | ((query: string) => ReactNode);
  disambiguate?: (matches: T[], query: string) => boolean;
  buildIndex: (rows: unknown[]) => T[];
  find: (index: T[], text: string) => T[];
  details: (item: T) => string;
  selection: string;
  choose: (item: T | null, query: string) => void;
  children: ReactNode;
}

export default function DirectoryPicker<T extends { code: string; name: string }>({
  kind, focusOnMount, idPrefix = '', Heading, label, placeholder, empty, disambiguate, buildIndex, find, details, selection, choose, children,
}: Props<T>) {
  const id = idPrefix + 'flight-' + kind;
  const optionPrefix = idPrefix + kind + '-';
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState<T[]>([]);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const matches = useMemo(() => find(index, text), [find, index, text]);

  const ambiguous = disambiguate?.(matches, text);

  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (ready && focusOnMount) input.current?.focus();
  }, [ready, focusOnMount]);
  useEffect(() => {
    if (!open || index.length) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let disposed = false;
    fetch('/data/' + kind + 's-v1.json', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(rows => { if (!disposed) setIndex(buildIndex(rows)); })
      .catch(() => { if (!disposed) { setFailed(true); setOpen(false); } })
      .finally(() => clearTimeout(timer));
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [open, index.length, kind, buildIndex]);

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

  function select(item: T) {
    choose(item, text);
    setText('');
    setOpen(false);
    input.current?.blur();
  }

  // Keep the server-rendered controls usable before hydration and on a failed download.
  if (!ready || failed) return (
    <>
      {failed && <p role="status" className={s.notice}>Worldwide {kind} search unavailable. <button type="button"
        onClick={() => { setFailed(false); setOpen(true); }}>Retry</button></p>}
      {children}
    </>
  );

  return (
    <>
      <Heading><label htmlFor={id}>{label}</label></Heading>
      <div className={s.lookup} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
        <input ref={input} type="search" id={id} autoComplete="off" spellCheck={false}
          role="combobox" aria-autocomplete="list" aria-controls={optionPrefix + 'list'} aria-expanded={open}
          aria-activedescendant={open && active >= 0 ? optionPrefix + matches[active]?.code : undefined}
          placeholder={placeholder} maxLength={96}
          value={!open && selection ? selection : text}
          onFocus={() => search(selection ? '' : text)}
          onClick={() => { if (!open) search(text); }}
          onChange={event => { search(event.target.value); if (selection) choose(null, event.target.value); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              input.current?.blur();
            } else if (event.key === 'Enter' && open) {
              event.preventDefault();
              if (matches.length && (!ambiguous || active >= 0)) select(matches[Math.max(active, 0)]);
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
            {!index.length ? <p>Loading {kind}s…</p> : !matches.length ?
              <p>{typeof empty === 'function' ? empty(text) : empty}</p> :
              ambiguous ? <p>Shared code. Choose your airline from the list.</p> : null}
          </div>
          <ul ref={list} id={optionPrefix + 'list'} role="listbox" aria-label={kind === 'airport' ? 'Airports worldwide' : 'Airlines worldwide'}
            onScroll={event => {
              const el = event.currentTarget;
              if (el.scrollTop + el.clientHeight > el.scrollHeight - 120) setLimit(n => n + pageSize);
            }}>
            {open && matches.slice(0, limit).map((item, i) => (
              <li key={item.code} id={optionPrefix + item.code} role="option" aria-selected={active === i}
                aria-setsize={matches.length} aria-posinset={i + 1}
                onMouseDown={event => event.preventDefault()} onClick={() => select(item)}>
                <b>{item.code}</b><div>{item.name}<small>{details(item)}</small></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
