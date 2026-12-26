# Travel Resources airline search

On `/travel-resources#live-flights-map`, readers can search by airline, country, alias, IATA or ICAO code, or paste a flight like `LO26` or `6E 17`. Selecting a full flight prefills its number. The airport, map position and aircraft data stay independent. A shared code requires an explicit choice of operator. When a flight-like prefix has no matching carrier code, look for brands such as Fly91 and Jet2 before offering an unlisted flight lookup. Selecting a brand leaves the flight number blank.

The picker searches a local directory after first focus. Only an explicit click or form submission opens a provider in a new tab. There is no flight feed, paid API or booking lookup. Travelers should confirm the date, route and operating carrier, especially for codeshares. Coverage varies by service, day and operator.

## Flights analytics

Use the existing GA4 installation. Filter the following events by `tool=flights` to keep them separate from weather. Check the browser data layer locally with external requests blocked. After deployment, verify receipt in the site's GA4 property before relying on counts.

| Event | Trigger | Fields |
| --- | --- | --- |
| `article_to_tool` | A matching link in the New York or Montréal guide | `action=guide`, `guide_path`, `airport_code`, fixed `link_url` |
| `flights_view` | The flight section first enters the viewport | `action=visible`, or `preselected` with the initial `airport_code` |
| `airport_select` | A reader selects an airport in the picker | `action=manual`, `airport_code` |
| `airline_select` | A reader selects a carrier | `action=manual` or `flight_number`, `airline_code` |
| `flight_status_check` | A valid Track flight submission, including Enter | `action=track_flight`, `airline_code`, `provider` |
| `tool_source_click` | A source link, e.g. arrivals, departures, FAA, route search, official status, airline board or map | `action`, provider hostname and applicable directory code |

A preselection can also come from a bookmark. Use the article event to measure guide clicks and Search Console for organic entries. A status check measures the handoff to the tracker. It cannot tell whether the provider returned a live result. Clearing the picker, typing, invalid submissions and clicks inside external frames emit no custom events. These events omit free text, flight numbers and external destination URLs. Automatic GA4 form and outbound link measurement, if enabled, runs separately.

## Snapshot reviewed 2026-12-26

- 740 passenger, regional and charter operators across 175 countries and territories. This is a curated snapshot and can miss new or seasonal airlines. 730 have IATA codes and 725 have ICAO codes. Six IATA codes are shared by two operators each.
- The [OpenTravelData airline directory](https://github.com/opentraveldata/opentraveldata/blob/b047f22027815ebc75c0f201e9e7cead4952e595/opentraveldata/optd_airline_best_known_so_far.csv) was filtered and adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Country labels and additions use [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) and editorial corrections. The generator pins the upstream revision and checksum. The page displays attribution.
- For flight numbers of 1–4 digits, unique IATA codes go to [FlightStats](https://www.flightstats.com/v2/flight-tracker/LO/26). Shared IATA codes use the chosen ICAO operator and FlightAware. ICAO-only entries go to [Flightradar24](https://www.flightradar24.com/data/flights/ftr102). A number with the wrong airline prefix cannot be submitted. A complete unlisted flight can still be looked up using its typed code.
- 67 official status pages are keyed by both codes in `src/utils/airlineStatus.json`. The initial HTML and download failure state keep the six original shortcuts plus a worldwide route search.
- 531 operator links were matched to [FlightAware](https://www.flightaware.com/live/fleet/) or individual fleet pages, and 189 to the [Flightradar24 directory](https://www.flightradar24.com/data/airlines). For the other 20, offer [route search](https://www.flightstats.com/v2/flight-tracker/search). Published links and representative live results were checked. This does not guarantee a particular flight will be listed.

## Updating

Run `python3 scripts/refresh-airlines.py > /tmp/airlines-v1.json` and review the result before replacing `public/data/airlines-v1.json`. An optional local CSV argument avoids downloading the pinned data. Builds use the committed JSON. Each row holds IATA, ICAO, display name, country, aliases and the reviewed board type.

When moving to a new source revision, review closures, launches, reassigned codes, names, markets and shared codes. Check the [FAA company designators](https://www.faa.gov/air_traffic/publications/atpubs/cnt_html/chap3_section_3.html) alongside the operator and provider directories. A valid code can map to another company in older data. Keep links only when the destination identifies the intended carrier. A redirect to a generic page is insufficient. Recheck the status page forms and update the allowlists and snapshot counts together.

Run `npm run build`, `npx tsc --noEmit --incremental false` and `npm run test:server-articles:http`. Check keyboard and touch selection, duplicate codes, stale selections, invalid input, failed directory loads and retry. Verify that choosing an airline still leaves the selected airport and its map unchanged.
