const sections = [
  { id: 'live-flights-map', action: 'flights', label: 'Flight tracker', icon: <path d="M21 3c-1-1-3 0-4 1l-5 5-8-2-2 2 7 4-4 5-3-.4-1 1.4 4 1 1 3 1.5-1-.5-3 5-4 4 7 2-2-2-8 5-5c1-1 1-3 0-4Z" /> },
  { id: 'global-weather', action: 'weather', label: 'Weather', icon: <path d="M7 12a5 5 0 1 1 8-5M2 9H1m3-5L3 3m7-1V1m6 3 1-1M7 21a4 4 0 1 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7Z" /> },
  { id: 'travel-news-trends', action: 'news', label: 'Travel news', icon: <path d="M19 21H5a3 3 0 0 1-3-3V4h15v14a2.5 2.5 0 0 0 5 0V8h-5M6 8h7m-7 4h7m-7 4h4" /> },
  { id: 'explore-world-map', action: 'map', label: 'World map', icon: <path d="M2 5 9 2l6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17" /> },
  { id: 'map-guides', action: 'guides', label: 'Travel guides', icon: <path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15" /> },
] as const;

export default sections;
