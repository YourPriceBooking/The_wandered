# Travel Resources airport search

The airport picker lives at `/travel-resources#live-flights-map`. It loads `/data/airports-v1.json` on first use and searches in the browser. No airport queries go to third parties. A selection sends the airport coordinates to the existing ADS-B Exchange map. Opening a report or board takes a separate click and opens a new tab. The original 43-airport FAA form remains usable without JavaScript or if the directory fails to load.

## Guide links

The New York transit guide links to `/travel-resources?airport=JFK#live-flights-map`. The Montréal weekend guide links to `/travel-resources?airport=YUL#live-flights-map` independently of its Mount Royal forecast. These are standard article links in the initial HTML. Existing editorial links take precedence. If the source paragraph is removed or ambiguous, check the placement in `articleFlights.ts` before updating the guide.

A single known three-letter airport code, in either case, opens the matching reports and map on the server. The browser requests the full directory on first use of the picker or when a reader changes the city or compares two cities on the [world map](TRAVEL_MAP.md). Repeated, malformed or unknown codes keep the default global map and FAA fallback. Changing the selection is local to the page. The canonical stays `/travel-resources`. See [flights analytics](TRAVEL_AIRLINES.md#flights-analytics) for how manual and automatic selections differ.

## Coverage and checks on 2026-12-26

The [OurAirports directory](https://ourairports.com/data/) is public domain. The [scheduled service flag](https://ourairports.com/help/data-dictionary.html) is a proxy for regular service. It cannot guarantee passenger flights on a particular day. We keep small, medium and large airports with this flag and a three-letter IATA code. This leaves 4,009 entries in 233 countries and territories after excluding 129 entries without an IATA code and the fictional XXX entry. The directory can include seasonal or cargo services.

- The seven [FAA regions](https://www.fly.faa.gov/fly/Sitemap/sitemap) and state lookups yielded 306 matching codes. Each report was checked for the requested airport. 276 match the filtered U.S. directory. Look up the FAA code directly, including for Washington Dulles, which appears under DC in the FAA directory and VA geographically.
- [FlightStats](https://www.flightstats.com/v2/sitemap) lists condition reports and both board directions for 681 of our codes. FAA takes precedence for 151 of those. The remaining 530 receive a FlightStats delay link. These providers report airport conditions. Always confirm the individual flight with the carrier.
- For the other boards, we matched 2,767 codes to both directions at [FIDS.live](https://www.fids.live/sitemap/xml/en) and 313 at [AirportInfo](https://airportinfo.live/sitemap_airports_en.xml). [FlightView](https://www.flightview.com/sitemap.xml) provides another 233 primary and 2,948 alternate links. The last 15 have an OurAirports arrivals page with a matching airport code in its board widget.
- The audit matched 11,524 links to provider directories or airport pages. Live pages were sampled. A listed link does not guarantee current data. Some boards require JavaScript, a separate refresh or verification.

## Refresh

Run `python3 scripts/refresh-airports.py --audit-faa` from the repository root with Python 3.10 or newer. It uses the provider indexes, paces FAA report checks and validates the remaining individual arrivals pages. Omitting the flag reuses the existing FAA allowlist. Review removals, reassigned codes and changes in coverage before committing the JSON. Production builds and CI use the committed snapshot and need no airport data downloads.

Run `npm run build` and `npm run test:server-articles:http`. Check PHL, LHR, RZE and a multiple-airport city with a keyboard and on mobile. Confirm that changing the query clears the previous links and that a failed download still offers the native form. Country navigation should remain on the other pages.
