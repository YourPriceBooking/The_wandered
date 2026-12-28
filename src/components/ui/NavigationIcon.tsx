const iconPaths = {
  resources: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'live-flights-map': 'm22 2-7 20-4-9-9-4L22 2ZM22 2 11 13',
  'global-weather': 'M12 2v2m7 1-1.5 1.5M22 12h-2M5 5l1.5 1.5M2 12h2m5 1a5 5 0 1 1 9 3M6 20a4 4 0 1 1 1-8 5 5 0 0 1 9 3h1a2.5 2.5 0 0 1 0 5H6Z',
  'travel-news-trends': 'M4 3h16v18H4V3Zm4 4h8M8 11h8m-8 4h3m3 0h2m-8 3h8',
  'explore-world-map': 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18ZM5 7h14M5 17h14',
  'map-guides': 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  booking: 'M3 4v16m18-8v8M3 16h18M6 12V8h4v4H6Zm7 0V8h5a3 3 0 0 1 3 3v1H3',
  external: 'M5 19 19 5M6 5h13v13',
  games: 'M8 7h8c3 0 4 2 5 6l1 4c.5 3-2 4-4 2l-3-3H9l-3 3c-2 2-4.5 1-4-2l1-4c1-4 2-6 5-6Zm0 3v4m-2-2h4m6-1h.01m2 2h.01',
  authors: 'm4 15-1 6 6-1L21 8l-5-5L4 15Zm9-9 5 5',
};

export default function NavigationIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}
