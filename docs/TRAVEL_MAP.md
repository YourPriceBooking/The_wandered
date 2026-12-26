# World map and city comparison

Open `/travel-resources#explore-world-map`. The initial HTML contains two city searches, New York City, links to three airport boards and an external OpenStreetMap link. The map uses Leaflet with raster images and SVG lines and works without WebGL. The separate ADS-B aircraft viewer still requires WebGL 2.

## Data and scope

- Search uses the same local GeoNames index as the [weather tool](TRAVEL_WEATHER.md). Enter a city, optionally followed by a comma and region or country. The city index does not cover individual street addresses.
- The map starts when its canvas enters the viewport. Panning and zooming contact the [OpenStreetMap tile service](https://operations.osmfoundation.org/policies/tiles/). Retain visible attribution, standard browser caching and the Referer header. Do not prefetch, bulk download or use these tiles offline. Service is best effort. For higher traffic move to a provider with appropriate capacity and update the attribution in TripCanvas.
- The browser's time zone supplies the reference clock. No location permission is requested. Both city clocks use the same instant, DST rules and local calendar dates.
- A city card shows the next hourly forecast available within an hour, using the dashboard temperature units. Opening the full forecast selects the city in the existing weather tool. The two search fields stay independent.
- Nearby airports come from the [airport directory](TRAVEL_AIRPORTS.md). Show up to three large airports within 100 km of the city center, using medium airports if no large ones qualify. Choices indicate proximity, not daily passenger service. The default HTML includes LGA, EWR and JFK. Airport links in the cards select the airport in the dashboard without clearing an airline or flight number.
- The city comparison uses the shortest arc on a sphere with mean radius 6,371.0088 km, displayed in miles and kilometers. The line and distances are estimates between city centers. They do not represent road distances or actual flight paths. Both markers use the same continuous copy of the globe across the date line.

## Guide locations

The map uses six editorial stops from five published stories. The two stops in Australia lead to the same article. Use `/travel-resources?map=uluru#explore-world-map` for a direct link. The valid IDs are `new-york`, `montreal`, `shenandoah`, `uluru`, `daintree` and `singapore`. Unknown or repeated map IDs fall back to the standard New York view. An explicit valid `stop` sets the weather widget independently and `airport` selects the flight board.

- The initial HTML includes a list of places with real links to the articles and a matching JSON-LD ItemList. All selections share the canonical URL `/travel-resources`.
- A book marker opens a guide. Numbered markers zoom to nearby places. A comparison retains A and B when switching to the overview and back. Choosing a specific place starts a new single-place view. Its airport links remain in the card beside or below the map.
- To add a place, verify the published URL, image rights, credit and license, location and time zone in `src/utils/mapGuides.ts`. The map and forecast use the same place. The weather route looks up the registered ID without accepting browser-supplied coordinates.
- Add a unique reference URL from a top-level paragraph of the published article in `src/components/Post/helpers/articleMap.ts`. The article renderer skips ambiguous or missing references and existing links. Check the rendered article after CMS edits. No changes to stored HTML are required.

## Analytics

Each event uses `tool=map`. Check the browser data layer and then the target GA4 property after release.

| Event | Action |
| --- | --- |
| `map_view` | `visible` or `preselected` once when the canvas enters the viewport |
| `article_to_tool` | `guide` for the matching link within a published article |
| `map_guide_open` | `pin`, `overview` or `list` for an explicit selection |
| `tool_to_guide` | `popup` or `list` for opening an article |
| `map_city_select` | `from` or `to` for a search selection |
| `map_compare` | `cities` when a search selection creates or changes a pair |
| `map_action` | `overview`, `back`, `swap`, `clear`, `forecast`, `airport` or `flights` |

Guide events include the published `stop_id` and `guide_path`. The article link event also includes its fixed destination URL. Custom parameters omit search text, coordinates and route pairs. Opening a popup on arrival or resizing the map does not count as a selection.

## Checks

Run `npm run test:server-articles`, `npm run build`, and `npm run test:server-articles:http`. For browser testing disable WebGL, open the map on desktop and phone, check the attribution and try full screen, Escape and reset. Compare New York City with London, then Tokyo with San Francisco. Swap the endpoints, clear B, try Paris in Texas and a city without a nearby airport. Check forecast and airport selection, then simulate unavailable weather, tile and airport responses independently. The other tools should remain usable.

Open each direct link on a phone and desktop. Check the popup, credit, article destination, nearby airports and forecast. Verify the return links in all five stories, both Australian stops, keyboard activation and the guide list with JavaScript disabled.
