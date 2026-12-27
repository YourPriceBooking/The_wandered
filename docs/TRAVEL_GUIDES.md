# Travel Guides

The catalog at `/travel-guides` lists each article once. A multi-stop guide has a separate map, weather and airport selection for each stop. The six editorial pins on the [world map](TRAVEL_MAP.md) remain a short selection and link to the full catalog.

## How articles enter the catalog

1. A visit reads the public blog archive across all site sections. After 15 minutes the next visit refreshes it. The loader checks publication dates, section, canonical URL and duplicate IDs and URLs. It does not publish or edit articles.
2. The catalog uses article IDs in `src/defaultData/guideStops.ts` for reviewed itineraries, translations and locations whose names need context. These entries only apply while the article is present in the public inventory.
3. For new articles the headline or SEO title must indicate a practical guide and identify a city. Examples include “A weekend in Lisbon” and “48 hours in Paris, Texas”. The resolver checks exact names in the local GeoNames index. It skips unclear matches, small cities without a regional qualifier, and headlines about news, deals and alerts. It does not inspect private drafts or generate locations from the article body.
4. For a trek, a regional guide or an ambiguous name, add the published article ID, one or more reviewed GeoNames IDs or existing weather stops, trip types and optional aliases to `guideStops.ts`. Check the name, country and coordinates using `/api/travel-weather?q=Lisbon,PT`. Choose real route stops. A city mentioned in passing may be unsuitable for the forecast.

Guide language follows the editorial section. Country filters use the stops. English articles appear first, with the most recent publication first within each group. When a country filter is active only stops in that country are shown. Search matches accents, aliases and airport codes and brings the matching stop to the top.

## Operation and checks

The cache uses `SEO_CACHE_DIRECTORY` or `.cache/the-wandered-seo`. A complete, validated snapshot is written to `guide-inventory.json.gz`. A failed refresh keeps the last complete inventory and delays retries for one minute. A cold failure uses the original five articles covering six map stops. The deployment needs the same local GeoNames files as [weather](TRAVEL_WEATHER.md).

The GET form accepts `q`, `country`, `type` and `lang`. Filtered results retain the catalog canonical. The visible articles and the structured list use the same filters. Try `/travel-guides?country=CA&type=city&q=montreal` and `/travel-guides?country=UA&lang=pl&q=Kyiv`. Without JavaScript, submit Search and open extra stops with their disclosure controls.

Use `npm run test:server-articles` for the guide tests and other article checks. After `npm run build`, run `npm run test:server-articles:http` to check rendered content, search, canonical URLs and links. Test airport codes against the current [airport directory](TRAVEL_AIRPORTS.md). Stops without a listed major or regional airport within 100 km offer a general airport search.
