'use client';

import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import type { Airport } from '@/utils/airports';
import type { Place } from '@/utils/weatherCities';
import { mapGuides, type MapGuide } from '@/utils/mapGuides';
import { airportHref } from '@/utils/resourcePaths';
import { routePoints } from '@/utils/tripMap';
import s from './TripCanvas.module.scss';

function pin(layers: L.LayerGroup, point: L.LatLngTuple, label: string, name: string, airport?: string) {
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
    link.href = airport;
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

type GuideActions = {
  onGuideOpen: (guide: MapGuide) => void;
  onGuideRead: (guide: MapGuide) => void;
};

function guideCard(guide: MapGuide, onRead: () => void) {
  const card = document.createElement('div');
  card.className = s.story;
  const image = document.createElement('img');
  image.alt = guide.imageAlt;
  image.src = guide.image;
  image.onerror = () => { image.hidden = true; };
  card.append(image);
  if (guide.credit) {
    const credit = document.createElement('small');
    const source = (url: string, name: string) => {
      const a = document.createElement('a');
      a.href = url;
      a.textContent = name;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    };
    credit.append('Photo by ', source(guide.credit.source, guide.credit.name));
    if (guide.credit.license) credit.append(', ', source(guide.credit.license, 'CC BY-SA 4.0'), ', resized.');
    card.append(credit);
  }
  const read = document.createElement('a');
  read.href = guide.article;
  read.textContent = guide.linkText;
  read.addEventListener('click', onRead);
  read.addEventListener('auxclick', event => { if (event.button === 1) onRead(); });
  card.append(read);
  return card;
}

// Use the nearest copy of each place. Group close markers in screen space
// so the northeastern US and Canada remain selectable at a world scale.
function visibleGroups(view: L.Map, occupied: L.Point[], origin?: string) {
  const center = view.getCenter().lng;
  const bounds = view.getBounds();
  const groups: { guide: MapGuide; point: L.LatLng; pixel: L.Point }[][] = [];
  for (const guide of mapGuides) {
    const { lat, lon } = guide.place;
    const point = L.latLng(lat, lon + 360 * Math.round((center - lon) / 360));
    if (!bounds.contains(point)) continue;
    const pixel = view.latLngToContainerPoint(point);
    // A suburb search can place a story directly over the city or airport.
    if (guide.place.id !== origin && occupied.some(p => p.distanceTo(pixel) < 52)) continue;
    const group = groups.find(items => items.some(item => item.pixel.distanceTo(pixel) < 52));
    const entry = { guide, point, pixel };
    if (group) group.push(entry);
    else groups.push([entry]);
  }
  return groups;
}

function guideMarker(view: L.Map, group: ReturnType<typeof visibleGroups>[number], origin: string | undefined,
  actions: () => GuideActions) {
  const { guide } = group[0];
  const cluster = group.length > 1;
  const bounds = L.latLngBounds(group.map(item => item.point));
  const name = cluster ? 'Zoom to ' + group.length + ' guides: ' + group.map(item => item.guide.label).join(', ')
    : 'Open guide for ' + guide.label;
  const badge = document.createElement('span');
  badge.textContent = cluster ? String(group.length) : origin === guide.place.id ? 'A' : '';
  const icon = L.divIcon({
    html: badge, className: cluster ? s.cluster : s.guide,
    iconSize: [42, 42], iconAnchor: [21, 21], popupAnchor: [0, -17],
  });
  const marker = L.marker(bounds.getCenter(), { icon, title: name, zIndexOffset: 250 });
  marker.on('add', () => {
    const element = marker.getElement()!;
    element.setAttribute('aria-label', name);
    element.onkeydown = event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      L.DomEvent.stop(event);
      element.click();
    };
  });
  if (cluster) {
    marker.on('click', () => view.fitBounds(bounds, {
      paddingTopLeft: [80, 86], paddingBottomRight: [42, 52], maxZoom: 12, animate: false,
    }));
  } else {
    marker.bindPopup(() => guideCard(guide, () => actions().onGuideRead(guide)), {
      className: s.storyPopup, maxWidth: Math.min(225, view.getSize().x - 96),
      autoPanPaddingTopLeft: [62, 62], autoPanPaddingBottomRight: [8, 36],
    });
    // Leaflet opens/toggles the popup before this listener. Programmatic
    // opens, closing clicks and reflows must not count as reader selections.
    marker.on('click', () => { if (marker.isPopupOpen()) actions().onGuideOpen(guide); });
  }
  return marker.addTo(view);
}

type Props = GuideActions & {
  from: Place;
  to?: Place;
  airports: Airport[];
  standalone: boolean;
  overview: boolean;
  selectedGuide?: MapGuide;
};

export default function TripCanvas({ from, to, airports, standalone, overview, selectedGuide, onGuideOpen, onGuideRead }: Props) {
  const callbacks = useRef({ onGuideOpen, onGuideRead });
  useEffect(() => { callbacks.current = { onGuideOpen, onGuideRead }; }, [onGuideOpen, onGuideRead]);
  const nearby = overview || selectedGuide || to ? undefined : airports;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const map = useRef<L.Map>();
  const tiles = useRef<L.TileLayer>();
  const reset = useRef<(resizing?: boolean) => void>();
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
      reset.current?.(true);
    });
    resize.observe(canvas.current!);
    return () => { resize.disconnect(); view.remove(); };
  }, []);

  useEffect(() => {
    const view = map.current!;
    const layers = L.layerGroup().addTo(view);
    const points: L.LatLngTuple[] = [];
    const guides = new Map<string, L.Marker>();
    const origin = overview ? undefined : selectedGuide?.place.id ?? from.id;
    if (overview) {
      for (const { place } of mapGuides) points.push([place.lat, place.lon]);
    } else if (selectedGuide) {
      points.push([selectedGuide.place.lat, selectedGuide.place.lon]);
    } else if (to) {
      points.push(...routePoints(from, to));
      pin(layers, points[0], 'A', from.name);
      L.polyline(points, { interactive: false, color: 'white', weight: 6, opacity: 0.9 }).addTo(layers);
      L.polyline(points, { interactive: false, color: '#243f33', weight: 3, dashArray: '8 6' }).addTo(layers);
      pin(layers, points[points.length - 1], 'B', to.name);
    } else {
      points.push([from.lat, from.lon]);
      if (!mapGuides.some(g => g.place.id === from.id)) pin(layers, points[0], 'A', from.name);
      for (const airport of nearby ?? []) {
        const lon = airport.lon + 360 * Math.round((from.lon - airport.lon) / 360);
        const point: L.LatLngTuple = [airport.lat, lon];
        points.push(point);
        pin(layers, point, airport.code, airport.name, airportHref(airport.code, standalone));
      }
    }

    // Retain existing markers during popup auto-pan and keyboard navigation.
    function showGuides() {
      if (to && !overview) return;
      const stale = new Set(guides.keys());
      const occupied = overview ? [] : points.map(point => view.latLngToContainerPoint(point));
      for (const group of visibleGroups(view, occupied, origin)) {
        const key = group.map(g => g.guide.id + '@' + g.point.lng).join(',');
        stale.delete(key);
        if (!guides.has(key)) guides.set(key, guideMarker(view, group, origin, () => callbacks.current));
      }
      stale.forEach(key => {
        guides.get(key)?.remove();
        guides.delete(key);
      });
    }

    view.on('moveend', showGuides);
    reset.current = resizing => {
      const open = resizing && Array.from(guides.values()).find(marker => marker.isPopupOpen());
      if (open) {
        const popup = open.getPopup()!;
        popup.options.maxWidth = Math.min(225, view.getSize().x - 96);
        popup.update();
        return;
      }
      view.closePopup();
      view.fitBounds(L.latLngBounds(points), {
        paddingTopLeft: overview ? [84, 96] : selectedGuide ? [64, 242] : [48, 74],
        paddingBottomRight: [48, 46], maxZoom: 12, animate: false,
      });
      showGuides();
      if (selectedGuide && !overview) {
        guides.get(selectedGuide.id + '@' + selectedGuide.place.lon)?.openPopup();
      }
    };
    reset.current();
    return () => {
      view.off('moveend', showGuides);
      guides.forEach(marker => marker.remove());
      view.removeLayer(layers);
    };
  }, [from, to, nearby, overview, selectedGuide, standalone]);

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
        <div className={s.map} ref={canvas} aria-label={overview ? 'Travel guide locations' : to ? from.name + ' to ' + to.name : from.name} />
        {failed && <div className={s.notice} role="status">Some map tiles could not load.
          <button type="button" onClick={() => tiles.current?.redraw()}>Retry</button>
        </div>}
      </div>
    </div>
  );
}
