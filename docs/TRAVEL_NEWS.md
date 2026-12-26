# Travel news on Travel Resources

The first edition is curated in English for U.S. travelers. It lives at `/travel-resources#travel-news-trends`. No feed request, API key or scheduled job is involved. The six newest items appear first. A native disclosure exposes the remaining items even without JavaScript. Category buttons filter the entire edition.

## Update the edition

1. Edit `src/defaultData/travelNews.ts`. Use a stable, unique ID and an original 50–80 word brief. Include actionable dates and relevant restrictions. Link the original publisher directly. Mark an explicitly updated page with `source.updated`. The date next to the source belongs to that source.
2. Set `through` to the last day the item should be shown, inclusive in New York time. Use a conservative cutoff if an event ends during the day. Check terms and dates again before publication. The server checks the range on each request and uses the same selection for HTML and JSON-LD. An already open tab keeps its edition until reload.
3. Link a related guide, a preset for a travel tool or an official action such as a sale or road report. Tools open in a separate tab so a reader can keep an existing search. Avoid tracking parameters. Check both the page content and the final destination.
4. Verify image rights. Store an optimized 640 × 320 WebP in `public/travel-news/`, include meaningful alt text and link to the credit. Record licenses below. Remove unused files when retiring entries.
5. Run `npm run test:server-articles`, `npm run build` and `npm run test:server-articles:http`. Check filters, opening and closing more stories, and navigation with a keyboard and touch. Verify source links without signing in.

The first review is due by January 2, 2027 for the Badwater Road item. Review changing closures sooner if the park issues a new report. Replenish the feed manually. Expiration hides a story and its structured data on the next request. It cannot add a replacement. Empty categories are disabled and an empty feed offers the flight and weather tools.

## Photo provenance

All eight images are resized crops. Dates on archival transport and park credits distinguish them from current conditions. Original links are also attached to each card.

| File | Credit and source | Reuse |
| --- | --- | --- |
| silver-star.webp | [SPUI, 2005](https://commons.wikimedia.org/wiki/File:Amtrak_139_south_across_Central.jpg) | Public domain, author release |
| shannon.webp | [Fish Cop, 2007](https://commons.wikimedia.org/wiki/File:Shannon_0586.JPG) | Public domain, author release |
| montreal.webp | [CanadianPhotographer](https://commons.wikimedia.org/wiki/File:Montreal_Skyline.jpg) | CC0 |
| downeaster.webp | [William J. Grimes, 2004](https://commons.wikimedia.org/wiki/File:AMTKdowneastern.JPG) | Public domain, author release |
| skyline-drive.webp | [National Park Service, 2010](https://npgallery.nps.gov/AssetDetail/1B49E610-155D-451F-675B2555F00C9A3A) | NPS public domain grant |
| badwater.webp | [National Park Service, 2026](https://www.nps.gov/deva/learn/news/12-9-2026.htm) | NPS staff photo, public domain |
| singapore.webp | [DvTor8303](https://commons.wikimedia.org/wiki/File:Skyline_of_Singapore_Central_Business_District_20250903.jpg) | CC0 |
| manhattan.webp | [CommunistSquared](https://commons.wikimedia.org/wiki/File:Midtown_Manhattan_2019.jpg) | CC0 |

See the [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/) and [NPS disclaimer](https://www.nps.gov/aboutus/disclaimer.htm). Check the credit of each new image individually.

## Analytics

Inspect GA4 DebugView after deployment. Use `tool = news` to isolate these events. The custom payloads omit the page query string, search terms, flight numbers and coordinates.

| Event | Trigger | Additional parameters |
| --- | --- | --- |
| news_view | First intersection with the feed | news_category |
| news_filter | Change the selected category | news_category |
| news_show_more | Expand the additional stories | news_category |
| news_source_click | Open an announcement or official action | news_id, news_category, provider |
| news_tool_click | Open a preset | news_id, news_category, action |
| tool_to_guide | Open a related article | news_id, news_category, action, guide_path |

Photo credits do not count as source clicks. Browser tests can verify local event dispatch. Receipt in the live GA4 property is a separate check.
