import statusPages from '@/utils/airlineStatus.json';
import { normalize } from '@/utils/directorySearch';

export interface Airline {
  code: string;
  iata: string;
  icao: string;
  shared: boolean;
  board: '' | 'aware' | 'radar' | 'icao';
  name: string;
  country: string;
  title: string;
  words: string;
}

const favorites = ['AA', 'DL', 'UA', 'WN', 'B6', 'F9', 'AS', 'AC', 'BA', 'LH', 'AF', 'EK'];
const priority = (code: string) => favorites.includes(code) ? favorites.indexOf(code) : favorites.length;
const official: Record<string, string> = statusPages;
export const routeSearch = 'https://www.flightstats.com/v2/flight-tracker/search';

export function airlineIndex(rows: unknown[]): Airline[] {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Missing airline directory');
  const codes = new Set<string>();
  const shared = new Set<string>();
  const airlines = rows.map(row => {
    if (!Array.isArray(row) || row.length !== 6 || row.some(v => typeof v !== 'string')) {
      throw new Error('Unknown airline format');
    }
    const [iata, icao, name, country, aliases, board] = row;
    if ((!iata && !icao) || (iata && !/^[A-Z0-9]{2}$/.test(iata)) ||
        (icao && !/^[A-Z]{3}$/.test(icao)) || !name || !country ||
        (icao && codes.has(icao)) || !['', 'aware', 'radar', 'icao'].includes(board) ||
        (board && !icao) || (board === 'radar' && !iata)) {
      throw new Error('Invalid airline');
    }
    if (icao) codes.add(icao);
    if (iata && codes.has(iata)) shared.add(iata);
    if (iata) codes.add(iata);
    const title = normalize(name);
    const market = country === 'United States' ? 'United States USA US' : country;
    const words = ' ' + normalize([name, title.replace(/ /g, ''), iata, icao, aliases, market].join(' '));
    return { code: iata || icao, iata, icao, name, country, title, words, board, shared: false };
  });
  // A shared IATA designator cannot identify a flight unambiguously. Use the operator code.
  for (const item of airlines) {
    if (!shared.has(item.iata)) continue;
    if (!item.icao) throw new Error('Ambiguous airline');
    item.code = item.icao;
    item.shared = true;
  }
  return airlines.sort((a, b) => priority(a.code) - priority(b.code) || a.name.localeCompare(b.name, 'en'));
}

function fullNumber(value: string) {
  return /^([A-Z]{3}|[A-Z][A-Z0-9]|[0-9][A-Z])[ -]?([0-9]{1,4})$/.exec(value.trim().toUpperCase());
}

// Permit an explicit flight lookup even if its carrier is missing from this snapshot.
function byNumber(code: string, digits: string) {
  return code.length === 2 ? 'https://www.flightstats.com/v2/flight-tracker/' + code + '/' + digits
    : 'https://www.flightradar24.com/data/flights/' + code.toLowerCase() + digits;
}

export function unlistedFlight(query: string) {
  const match = fullNumber(query);
  if (!match || !Number(match[2])) return null;
  return { url: byNumber(match[1], String(Number(match[2]))), label: match[1] + match[2] };
}

export function searchAirlines(index: Airline[], text: string) {
  const q = normalize(text);
  if (!q) return index;
  const flight = fullNumber(text);
  if (flight) {
    const carriers = index.filter(a => a.iata === flight[1] || a.icao === flight[1]);
    if (carriers.length) return carriers;
    // Fly91 and Jet2 look like flight numbers. Check name prefixes before offering an unlisted flight.
    const prefix = q.replace(/ /g, '');
    return index.filter(a => a.title.replace(/ /g, '').startsWith(prefix));
  }
  const code = q.toUpperCase();
  const terms = q.split(' ').map(t => ' ' + t);
  const matches: Airline[][] = [[], [], [], []];
  for (const item of index) {
    if (code === item.iata || code === item.icao) matches[0].push(item);
    else if (item.title === q || item.title.startsWith(q + ' ')) matches[1].push(item);
    else if (item.title.startsWith(q) || item.words.includes(' ' + q)) matches[2].push(item);
    else if (terms.every(term => item.words.includes(term))) matches[3].push(item);
  }
  return matches.flat();
}

export function sharedCode(matches: Airline[], query: string) {
  const code = fullNumber(query)?.[1] || query.trim().toUpperCase();
  return matches.length > 1 && matches[0].shared && matches[0].iata === code;
}

export function flightNumber(item: Airline, value: string): string {
  const match = fullNumber(value);
  if (match && match[1] !== item.iata && match[1] !== item.icao) return '';
  const digits = match ? match[2] : value.trim();
  return /^[0-9]{1,4}$/.test(digits) && Number(digits) > 0 ? String(Number(digits)) : '';
}

export function airlineLinks(item: Airline, value: string) {
  const number = flightNumber(item, value);
  const { iata, icao, shared } = item;
  const provider = shared ? 'FlightAware' : iata ? 'FlightStats' : 'Flightradar24';
  const tracker = !number ? null : shared ? 'https://www.flightaware.com/live/flight/' + icao + number
    : byNumber(iata || icao, number);
  const airline = official[iata + '-' + icao];
  const board = item.board === 'aware'
    ? { url: 'https://www.flightaware.com/live/fleet/' + icao, label: 'Live flights on FlightAware' }
    : item.board ? {
      url: 'https://www.flightradar24.com/data/airlines/' +
        (item.board === 'radar' ? iata + '-' + icao : icao).toLowerCase(),
      label: 'Airline on Flightradar24',
    } : { url: routeSearch, label: 'Search by route on FlightStats' };
  return { provider, tracker, airline, board };
}
