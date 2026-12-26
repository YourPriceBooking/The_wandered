'use client';

import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import type { Airport } from '@/utils/airports';
import type { Place } from '@/utils/weatherCities';
import { routePoints } from '@/utils/tripMap';
import s from './TripCanvas.module.scss';

function pin(layers: L.LayerGroup, point: L.LatLngTuple, label: string, name: string, airport = false) {
  const badge = document.createElement('span');
  badge.textContent = label;
  const icon = L.divIcon({
    html: badge,
    className: airport ? s.airport : label === 'A' ? s.start : s.end,
    iconSize: airport ? [58, 28] : [36, 36],
    iconAnchor: airport ? [29, 14] : [18, 41],
    popupAnchor: airport ? [0, -12] : [0, -37],
  });
  const content = document.createElement('div');
  content.textContent = name;
  if (airport) {
    const link = document.createElement('a');
    link.href = '/travel-resources?airport=' + label + '#live-flights-map';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Check ' + label + ' flight boards ↗';
    content.append(link);
  }
  const marker = L.marker(point, { icon, title: name, zIndexOffset: airport ? 0 : 200 })
    .bindPopup(content, { maxWidth: 175, autoPanPadding: [24, 24] });
  marker.on('add', () => marker.getElement()?.setAttribute('aria-label', label + ' · ' + name));
  marker.addTo(layers);
}

export default function TripCanvas({ from, to, airports }: { from: Place; to?: Place; airports: Airport[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const map = useRef<L.Map>();
  const tiles = useRef<L.TileLayer>();
  const reset = useRef<() => void>();
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const view = L.map(canvas.current!, {
      scrollWheelZoom: false, dragging: !matchMedia('(pointer: coarse)').matches,
      zoomSnap: 0.25, trackResize: false, minZoom: 0, maxZoom: 19,
    });
    view.attributionControl.setPrefix(false);
    tiles.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19, updateWhenIdle: true,
    }).on('loading', () => setFailed(false)).on('tileerror', () => setFailed(true)).addTo(view);
    map.current = view;
    const resize = new ResizeObserver(() => {
      view.invalidateSize({ animate: false });
      reset.current?.();
    });
    resize.observe(canvas.current!);
    return () => { resize.disconnect(); view.remove(); };
  }, []);

  useEffect(() => {
    const view = map.current!;
    const layers = L.layerGroup().addTo(view);
    const points: L.LatLngTuple[] = to ? routePoints(from, to) : [[from.lat, from.lon]];
    pin(layers, points[0], 'A', from.name);
    if (to) {
      L.polyline(points, { interactive: false, color: 'white', weight: 6, opacity: 0.9 }).addTo(layers);
      L.polyline(points, { interactive: false, color: '#243f33', weight: 3, dashArray: '8 6' }).addTo(layers);
      pin(layers, points[points.length - 1], 'B', to.name);
    } else {
      for (const airport of airports) {
        const lon = airport.lon + 360 * Math.round((from.lon - airport.lon) / 360);
        const point: L.LatLngTuple = [airport.lat, lon];
        points.push(point);
        pin(layers, point, airport.code, airport.name, true);
      }
    }
    reset.current = () => {
      view.closePopup();
      view.fitBounds(L.latLngBounds(points), {
        paddingTopLeft: [48, 74], paddingBottomRight: [48, 46], maxZoom: 12, animate: false,
      });
    };
    reset.current();
    return () => { view.removeLayer(layers); };
  }, [from, to, airports]);

  useEffect(() => {
    if (!expanded) return;
    const view = map.current!;
    const button = toggle.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    view.dragging.enable();
    view.scrollWheelZoom.enable();
    button.focus({ preventScroll: true });
    function exit() { if (!document.fullscreenElement) setExpanded(false); }
    document.addEventListener('fullscreenchange', exit);
    return () => {
      document.removeEventListener('fullscreenchange', exit);
      document.body.style.overflow = overflow;
      if (matchMedia('(pointer: coarse)').matches) view.dragging.disable();
      view.scrollWheelZoom.disable();
      button.focus({ preventScroll: true });
    };
  }, [expanded]);

  function toggleScreen() {
    if (expanded) {
      if (document.fullscreenElement === frame.current) void document.exitFullscreen();
    } else {
      // The fixed layout also works on phones without element fullscreen.
      void frame.current?.requestFullscreen?.().catch(() => {});
    }
    setExpanded(!expanded);
  }

  return (
    <div className={s.slot}>
      <div ref={frame} className={expanded ? s.full : s.frame} role={expanded ? 'dialog' : 'region'}
        aria-label="Interactive travel map" aria-modal={expanded || undefined}
        onKeyDown={event => {
          if (!expanded) return;
          if (event.key === 'Escape') toggleScreen();
          if (event.key === 'Tab') {
            const items = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]');
            const first = items[0], last = items[items.length - 1];
            if (event.target === (event.shiftKey ? first : last)) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }
        }}>
        <div className={s.tools}>
          <button type="button" ref={toggle} onClick={toggleScreen}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
              <path d={expanded ? 'M3 3l14 14M17 3L3 17' : 'M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6'} />
            </svg>
            {expanded ? 'Exit full screen' : 'Full screen'}
          </button>
          <button type="button" title="Reset map view" aria-label="Reset map view" onClick={() => reset.current?.()}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="10" cy="10" r="6.6"/><circle cx="10" cy="10" r="2"/><path d="M10 0v5m0 10v5M0 10h5m10 0h5"/>
            </svg>
          </button>
        </div>
        <div className={s.map} ref={canvas} aria-label={to ? from.name + ' to ' + to.name : from.name} />
        {failed && <div className={s.notice} role="status">Some map tiles could not load.
          <button type="button" onClick={() => tiles.current?.redraw()}>Retry</button>
        </div>}
      </div>
    </div>
  );
}
