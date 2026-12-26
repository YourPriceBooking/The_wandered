# World map and city comparison

Open `/travel-resources#explore-world-map`. The initial HTML contains two city searches, New York City, links to three airport boards and an external OpenStreetMap link. The map uses Leaflet with raster images and SVG lines and works without WebGL. The separate ADS-B aircraft viewer still requires WebGL 2.

## Data and scope

- Search uses the same local GeoNames index as the [weather tool](TRAVEL_WEATHER.md). Enter a city, optionally followed by a comma and region or country. The city index does not cover individual street addresses.
- The map starts when the section approaches the viewport. Panning and zooming contact the [OpenStreetMap tile service](https://operations.osmfoundation.org/policies/tiles/). Retain visible attribution, standard browser caching and the Referer header. Do not prefetch, bulk download or use these tiles offline. Service is best effort. For higher traffic move to a provider with appropriate capacity and update the attribution in TripCanvas.
- The browser's time zone supplies the reference clock. No location permission is requested. Both city clocks use the same instant, DST rules and local calendar dates.
- A city card shows the next hourly forecast available within an hour, using the dashboard temperature units. Opening the full forecast selects the city in the existing weather tool. The two search fields stay independent.
- Nearby airports come from the [airport directory](TRAVEL_AIRPORTS.md). Show up to three large airports within 100 km of the city center, using medium airports if no large ones qualify. Choices indicate proximity, not daily passenger service. The default HTML includes LGA, EWR and JFK. Airport links in the cards select the airport in the dashboard without clearing an airline or flight number.
- The city comparison uses the shortest arc on a sphere with mean radius 6,371.0088 km, displayed in miles and kilometers. The line and distances are estimates between city centers. They do not represent road distances or actual flight paths. Both markers use the same continuous copy of the globe across the date line.

## Checks

Run `node --test tests/trip-map.test.cjs`, `npm run build`, and `npm run test:server-articles:http`. For browser testing disable WebGL, open the map on desktop and phone, check the attribution and try full screen, Escape and reset. Compare New York City with London, then Tokyo with San Francisco. Swap the endpoints, clear B, try Paris in Texas and a city without a nearby airport. Check forecast and airport selection, then simulate unavailable weather, tile and airport responses independently. The other tools should remain usable.
