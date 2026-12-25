# Travel Resources weather

The city selector at `/travel-resources#global-weather` opens New York City by default. A valid guide stop takes priority. Automatic selections do not fire a manual selection event. The guide shortcuts also accept `?stop=big-meadows#global-weather` and `?stop=mount-royal#global-weather`. Regular searches stay on the original page. No browser location permission or provider key is needed.

## Run and test

- Use Node 20+, run `npm ci`, then `npm run dev`. Production uses `npm run build` and `npm start` in the same release directory.
- The predev and prebuild scripts populate the private `.weather-data/` directory. A cold release needs outbound HTTPS to `download.geonames.org` for the [cities500 archive and administrative divisions](https://download.geonames.org/export/dump/). The two files total roughly 14 MB in transit. Offline builders can supply the extracted `cities500.txt` and `admin1CodesASCII.txt` there. Retain both alongside the running app, outside `public/`.
- Local builds reuse a validated copy for 30 days. If refresh fails, a validated existing copy remains usable. Without a valid copy, the build stops before release. Run `npm run weather:refresh` and restart the Node process to use new files. Each worker lazily builds one in-memory index on first use.
- Run `npm run test:weather` for fixture tests, then `npm run build`, `npx tsc --noEmit --incremental false` and `npm run test:server-articles:http`. The HTTP tests use local city data and check the three remaining embeds and legacy redirects.
- Smoke test two cities called Paris, select a result with the keyboard, compare times on a later day, switch units and try a failed forecast. Check that the selected city and local date agree on mobile and desktop.

The embedded Windy map starts at the selected destination and remains available even when the point forecast fails. Its timeline is independent of the two comparison times. The browser contacts Windy when the widget loads, sharing the city center and unit settings. Keep the [official widget](https://www.windy.com/widgets) and its clickable branding intact for this [editorial use](https://account.windy.com/agreements/windy-terms-of-use).

## Guide links and GA4

The Richmond to Chicago and Montréal articles include a server-rendered forecast link next to the relevant stop. The link uses the same tab and works without JavaScript. Existing CMS links to the exact forecast take precedence. After changing the Skyline Drive or Kondiaronk Lookout source link in the CMS, check the placement again. An absent or ambiguous marker skips automatic insertion.

- `article_to_tool` counts a click from the body of a supported article to its matching forecast. Opening the dashboard from the main menu or a bookmark does not count.
- `tool_to_guide` counts a click on the guide link below the selected forecast. A browser Back action does not count.
- Both events use `tool=weather`, the article path (`guide_path`), the destination (`stop_id` of `big-meadows` or `mount-royal`) and the fixed target (`link_url`). No city search, referring query string or campaign tag is copied into these parameters.
- After deployment, use [DebugView](https://support.google.com/analytics/answer/7201382) with debug mode on a test device. For each guide, expect one `article_to_tool`, then `weather_view` once the forecast section is visible and one `tool_to_guide` on return. Automatic preselection must not emit `destination_select`.
- For the US test, filter by Country = United States and event name. Break down event count by page path for outbound clicks and Link URL for the linked destination. To use `stop_id` or `guide_path` directly in reports, register them as [event-scoped dimensions](https://support.google.com/analytics/answer/14239696) if needed. Track organic landings separately from these internal clicks.

## Data and operating limits

- [GeoNames](https://www.geonames.org/export/) supplies locality names, aliases, regions, time zones and coordinates. The [cities500 selection](https://download.geonames.org/export/dump/readme.txt) covers populated places over 500 inhabitants and qualifying administrative centers. For smaller communities, try a nearby city. Search returns up to eight places. Add a comma and state or country to narrow a search.
- The app sends the selected public place coordinates to [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) via `/api/travel-weather`. Arbitrary coordinates are rejected. Search text stays on the same origin. Weather events report interaction types and source hostnames. Guide clicks also include the fixed routes described above. Ordinary HTTP access logs may contain city searches.
- Both sources use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the visible source credits and modification notice. Forecasts are model estimates. The widget omits elapsed hours, distinguishes 1-hour and 6-hour totals and hides results more than 12 hours old. It does not report hazards or road closures.
- Per Node process, identical calls are coalesced and cached for at least three hours and through Expires. Revalidation uses the original Last-Modified. Cold calls are limited to six starts per second, 12 in flight and 2,000 unexpired locations. For multiple workers or replicas, use a shared cache and global limiter before scaling. [MET terms](https://api.met.no/doc/TermsOfService) apply across the whole application, including the aggregate limit below 20 requests per second.
- Keep the named shortcuts separate from city centroids. Locations refer to [the Big Meadows area at mile 51](https://www.nps.gov/shen/planyourvisit/weather.htm) and [Kondiaronk Lookout](https://geonames.nrcan.gc.ca/search-place-names/unique?id=ERGRR).
