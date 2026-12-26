export interface Airport {
  code: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  faa: boolean;
  board: 'stats' | 'fids' | 'info' | 'view' | 'our';
  slug: string;
  backup: boolean;
  rank: number;
  words: string;
  place: string;
}

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/æ/g, 'ae')
    .replace(/[.'’]/g, '').replace(/[\s,()/-]+/g, ' ').trim();
}

// Compact rows from scripts/refresh-airports.py. Build the index on first use.
export function airportIndex(rows: unknown[]): Airport[] {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Missing airport directory');
  return rows.map(row => {
    if (!Array.isArray(row) || row.length !== 14) throw new Error('Unknown airport format');
    const [code, icao, name, city, country, region, aliases, rank, lat, lon, faa, board, slug, backup] = row;
    if (!/^[A-Z]{3}$/.test(code) || !name || !country || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      !Number.isFinite(lon) || Math.abs(lon) > 180 || !['stats','fids','info','view','our'].includes(board) ||
      (board === 'info' && !/^airport-[a-z0-9.%_-]+$/.test(slug)) ||
      (board === 'our' && !/^[A-Z0-9-]+$/.test(slug))) throw new Error('Invalid airport');
    const place = normalize(city);
    const words = ' ' + normalize([code, icao, city, name, aliases, region, country].join(' '));
    return { code, icao, name, city, country, region, lat, lon, faa, board, slug, backup, rank, place, words };
  }).sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'en'));
}

export function searchAirports(index: Airport[], text: string) {
  const q = normalize(text);
  if (!q) return index;
  const terms = q.split(' ').map(term => ' ' + term);
  const code = q.toUpperCase();
  const matches: Airport[][] = [[], [], [], [], []];
  for (const item of index) {
    if (item.code === code || item.icao === code) matches[0].push(item);
    else if (item.place === q || item.place.startsWith(q + ' ')) matches[1].push(item);
    else if (item.code.startsWith(code) || item.icao.startsWith(code)) matches[2].push(item);
    else if (item.place.startsWith(q)) matches[3].push(item);
    else if (terms.every(term => item.words.includes(term))) matches[4].push(item);
  }
  return matches.flat();
}

export function flightLinks(airport: Airport) {
  const { code, board, faa, slug } = airport;
  const lower = code.toLowerCase();
  const stats = 'https://www.flightstats.com/v2/';
  const delay = faa ? { label: 'Check FAA', url: 'https://www.fly.faa.gov/fly/flyfaa/flyfaaindex?ARPT=' + code + '&p=1' }
    : board === 'stats' ? { label: 'Check delays', url: stats + 'airport-conditions/' + code } : null;
  function link(side: string) {
    if (board === 'stats') return stats + 'flight-tracker/' + side + '/' + code;
    if (board === 'fids') return 'https://www.fids.live/' + lower + '/' + side;
    return 'https://airportinfo.live/' + side + '/' + lower + '/' + slug;
  }
  const view = 'https://www.flightview.com/airport/' + code;
  const boards = board === 'view'
    ? [{ label: 'Flight board', url: view }]
    : board === 'our'
      ? [{ label: 'Arrivals', url: 'https://ourairports.com/airports/' + slug + '/flights.html' }]
      : [{ label: 'Arrivals', url: link('arrivals') }, { label: 'Departures', url: link('departures') }];
  if (airport.backup) boards.push({ label: 'FlightView', url: view });
  const provider = { stats: 'FlightStats', fids: 'FIDS.live', info: 'AirportInfo', view: 'FlightView', our: 'OurAirports' }[board];
  return { delay, boards, provider };
}
