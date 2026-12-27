# Travel News and the editorial archive

The section at `/travel-resources#travel-news-trends` combines a compact list of official notices with original reporting. Category filters cover both lists. Native disclosures expose all items without JavaScript. The server renders the same notices in the page and the WebPageElement citations. The first three official notices and six authored briefs are visible by default.

## Permanent reports

The Archive link on Travel Resources and the Travel News footer link point to `/travel-news`. Each authored card links to one stable `/travel-news/<id>` report. The archive, the reports, internal links and citation links work without JavaScript. Topic links preserve the category in the URL and reset the reader to the first page. Official notices link directly to their publishers. Only a separately published report gets its own page and sitemap entry. Publishing a report hides its matching notice from the public list.

All published reports, including those retired from Travel Resources, belong to the standard XML sitemap. Unknown and unpublished IDs return HTTP 404 and noindex. The archive includes a CollectionPage and ItemList. Use `format: 'news'` for a dated announcement (NewsArticle) and `format: 'guide'` for a practical guide (Article). Both include breadcrumbs, the publication date, an editorial byline and linked sources. Tracking parameters resolve to the same clean canonical URL.

## Reading older stories

The archive starts with up to 21 stories in publication order. The first two have summaries, followed by six compact cards, three medium cards and ten text rows. Short editions omit empty sections. “Plan your trip” appears below the list with four tool links, airport and city lookup, and a link to all travel resources. The forecast loads when it comes into view. The flight map and weather map load only on their own pages.

A normal click on “Show 50 more” appends up to 50 rows. The API reads the same public edition as the HTML and resumes after the last visible ID to handle insertions. If that ID disappears, refresh the archive. A failed request also offers a regular HTML link. The browser records the expanded depth and reading position in its history entry so Back can restore the list.

Without JavaScript, or in a new tab, the link opens a server-rendered page. For instance, `/travel-news?page=2` contains stories 22–71, with a link back to the first page. Each unfiltered page has its own canonical URL, metadata, breadcrumbs and ItemList. Topic views such as `/travel-news?category=flights&page=2` allow following links and opt out of indexing. Page 1 redirects to the clean URL. Invalid or out-of-range pages return 404. Published articles retain their individual sitemap entries.

## Editorial transparency

Set `aiDrafted` on each report. A true value adds the disclosure beside the byline and links to `/authors#travel-news-policy`. The policy explains drafting, source checks, timing and how the automated list differs from the archive. It is available in English, Ukrainian and Polish. Only claim personal authorship or human review when confirmed.

The eight December 26, 2026 reports retain their first publication date and original URLs. Seven cover dated announcements. Shenandoah is a winter guide because a change to the NPS webpage does not establish when phone updates stopped. For Montréal the release and FAQ disagree on closing time, so the article explains both times.

For a dated status report linked as an action, `sourceUpdated` records the version cited in the text. For example, Death Valley links to a December 9 release and a December 17 road report. The page displays each date separately. Only visible official links are included in article citations. Retired booking actions also leave the structured data.

## Travel News desk

The desk adds reports to the original eight. A published report appears in the archive, its own page, the XML sitemap and the active Travel Resources feed. The homepage for the editor is **Blog → Travel News** in Adminka. The source list and the original eight reports keep working without any desk settings. The HTML archive, topic filters and incremental pages all read the published edition. Drafts and withdrawn reports stay private. The shared Plan your trip block remains at the end of each archive page.

### Server setup

Deploy this project before updating Adminka. Both the Next server and the existing PM2 collector must use the same private, persistent directory and service account. The deployment already links `.cache/travel-news` to the shared folder. Keep this directory outside the web root, back it up and restrict permissions. This implementation targets one host with local filesystem semantics.

Set the following in the server's shared `.env.production`. Never put values into git, chat, browser build variables, URLs, or logs. Restart the Next server and `the-wandered-travel-news` after changes.

| Variable | Value |
| --- | --- |
| TRAVEL_NEWS_ADMIN_KEY | Generate a unique random editor secret, e.g. with `openssl rand -hex 32`. Only the selected editor needs access via a password manager. |
| TRAVEL_NEWS_OPENAI_KEY | Dedicated OpenAI project key with a configured budget. This is a separate secret. |
| TRAVEL_NEWS_MODEL | An enabled Responses API model supporting strict Structured Outputs. No model is selected by default. |
| TRAVEL_NEWS_ADMIN_ORIGIN | Optional exact HTTPS origin. Defaults to `https://ypbooking.chost.com.ua`, with no path or trailing slash. |

`GET` and `POST /api/travel-news-desk` require the editor secret. Adminka's Blog permission controls navigation. The separate secret authorizes server changes and is shared across editors, so the activity log records actions, not per-user identity. The browser holds the key only in the open editor. Use **Lock desk** when finished. The editor never needs the OpenAI key. CORS and no-store responses apply to this endpoint. Leave the editor key unset to disable both access and generation. Changing the key requires restarting both processes.

### Operation

- **Manual** is the initial mode. Choose a verified notice from Sources, create a draft, write the report and save. Publishing requires a current matching source. The public feed keeps refreshing in all modes.
- **Draft** runs the writer and keeps every result private. Review the article and the primary source. Check the headline, dates, figures, geography, terms and action before publishing.
- **Auto Publish** permits new reports to go live after the writer and reviewer checks. It does not promote existing drafts. Select this once in the editor. Changing mode while a job runs cancels permission for that job to publish. Switch to Manual to pause new jobs.
- A run starts after an official refresh, selecting up to two new, freshly checked announcements dated today or in the preceding two days in New York. At most five attempts per New York day, including failures. Each uses at most two paid calls. There is no minimum story quota. State Department advisories, alerts and high-risk headlines remain available for human assessment. Cached notices from failed feeds are ineligible.
- The writer fetches the official page again, checks heading and date, extracts bounded article text and requests an original English draft. A second request checks support for the claims. The server checks structured fields, text overlap, evidence excerpts and numbers. Ambiguity, changed sources, invalid responses and errors hold the result. A second article inside the source body stops generation. If the reviewer is unavailable after a draft passes the local checks, the text stays private for a human editor. Both passes may make mistakes. No photos from the source are copied. Social metadata uses the existing Travel Resources graphic. This version does not post to X.
- When a draft is held, review the reason and correct it manually. Discarding an unpublished draft suppresses another automatic attempt on the same announcement. A corrected headline or date can qualify again. To correct a published story, withdraw it, save the edit, check the cited page and explicitly confirm restoration. The original date and URL stay fixed. A reissued old report stays in the archive after the feed cutoff.
- The original eight are managed in the repository. The desk stores its own items, the last 100 events, mode, revision and daily counter in `desk.json`. A short exclusive lock protects writes. A conflict returns 409. Preserve unsaved text before refreshing. Never edit the file live. If a crash left `desk.lock` behind, stop both writers, verify no other writer is running, back up the directory, remove only the stale empty lock directory, then restart. Interrupted jobs stay drafts. Never delete `desk.json` to clear a lock.

### Rollout checks

1. Check that unauthenticated API calls see no content. Confirm the admin origin can open the desk. Verify existing URLs and sitemap still resolve.
2. In Draft mode check a fresh candidate and verify its URL returns 404 before publication. With real keys, `npm run news:refresh` also runs the selected writing mode and may spend API credits.
3. After switching to Auto Publish, confirm that earlier drafts remain private. Check the first eligible story, including its disclosure, source, canonical, Article markup and archive entry. An empty run is valid. If a job stalls, check the activity log, PM2 logs and model configuration. Revert to Manual for investigation.
4. Monitor public reports against their linked sources. Withdraw incorrect stories from Published. Drafts and withdrawn stories must stay out of HTML and new sitemap responses. External caches can retain older responses for their configured lifetime.

## Automatic official updates

The worker collects dated headlines from the publishers in `src/defaultData/newsPublishers.json`. They include the U.S. State Department, the National Park Service, the U.S. Department of the Interior, the FAA, Hawaiʻi DLNR, the PIT, MIA and TPA airports, Capitol Corridor and NNEPRA. This is a selected set of public sources for U.S. travelers. Google News, paid services, generated summaries and third-party images are outside this pipeline.

- Read the official RSS, park release index or Interior press listing. Retain the headline, publisher ID, date, category, checked URL and verification time. Each link and redirect must stay on that source’s HTTPS origin. Limit requests to 2 MiB, three redirects and a 22-second timeout. Source requests are spaced apart.
- Check the five newest eligible items per publisher against the original announcement. Require a matching heading and date or timestamp. For travel advisories, match the destination, level and issue date. An updated advisory does not necessarily indicate a change in risk. The list is a record of recent announcements. Readers should open the linked source for current conditions and booking terms.
- Reject future, malformed and unrelated records. Show transient events such as ground stops for up to two calendar days, select sales and events for seven and other announcements for fourteen. The window uses New York dates. A headline cannot guarantee a reported condition is still in effect.
- Deduplicate normalized titles, URLs and long syndication slugs. Published briefs take priority when a source link or heading matches. The notice list itself never creates local pages. The optional news desk below runs separately after a successful scan.
- Render as plain text with a direct link to the original. An edition with no active official notices falls back to the editorial feed. If the hand-written edition expires, official notices keep working on their own.

### Running the worker

Run `npm run news:refresh` for a single pass. Run `node scripts/refresh-travel-news.cjs --watch` for continuous refreshes. This requires no API credentials. Use `npm run test:server-articles` for offline source, selection and failure tests. Test HTTP routes with a production build and `npm run test:server-articles:http`.

The deployment links `.cache/travel-news` to the shared news directory and starts one `the-wandered-travel-news` PM2 process from `travel-news.config.js`. A refresh runs on startup and six hours after each completed pass. A source failure shortens the next interval to one hour. The public page only reads the local snapshot. The first installation can show the editorial edition while the first pass runs.

The worker atomically replaces `verified.json`. A missing feed can reuse notices for less than 24 hours from their last verification. A healthy feed can withdraw notices. An article that fails confirmation is excluded. A total outage leaves the previous file intact, and server-side expiry still applies. Set `TRAVEL_NEWS_DIRECTORY` for both processes when using another data directory.

Inspect `pm2 logs the-wandered-travel-news` and the source counters in the snapshot after deployment. Verify the links, dates and page citations against the report. To stop automatic updates, stop the separate PM2 process. Its snapshot ages out within a day. Remove the shared snapshot if the entire official list must be hidden immediately. The next deployment will start the process again unless the deploy step is removed.

### Verify refreshes after deployment

Inspect `#travel-news-trends` in server HTML. Compare the UTC `data-news-scan` on two requests across a refresh and `data-checked-at` on each official list item. The scan records the start of the most recently saved pass. A cached item can have an older check time. A total outage may leave the scan unchanged. These times are separate from publication dates.

`data-news-issues` lists publisher codes for an unavailable feed (`state-unavailable`), unconfirmed stories (`state-unconfirmed`) or unusable records (`state-invalid`). An empty value means no issues were recorded in that pass. The attribute is absent without valid scan metadata. For details, compare the publisher counters in the server snapshot with the worker log.

## Update the eight original reports

1. Edit `src/defaultData/travelNews.ts` and the shared headline and source inventory in `src/defaultData/travelNewsSources.json`. Keep the lowercase dashed ID stable once published. Set `published` to the first date on The Wandered in New York time. Use an original 50–80 word brief. Include actionable dates and relevant restrictions. Link the original publisher directly. Mark an explicitly updated page with `source.updated`. The date next to the source belongs to that source.
2. Set `through` to the last day the item should appear in the current feed, inclusive in New York time. Use a conservative cutoff if an event ends during the day. Check terms and dates again before publication. The server checks the range on each request and uses the same selection for HTML and JSON-LD. An already open tab keeps its edition until reload.
3. Link a related guide, a preset for a travel tool or an official action such as a sale or road report. Tools open in a separate tab so a reader can keep an existing search. Avoid tracking parameters. Check both the page content and the final destination.
4. Add the matching ID to `src/defaultData/travelNewsTransport.ts` or `src/defaultData/travelNewsPlaces.ts`. Supply a unique description, original reporting in sections that expand on the brief, and any additional primary references. The brief is the opening paragraph.
5. Verify image rights. Store an optimized 640 × 320 WebP in `public/travel-news/`, include meaningful alt text and link to the credit. Save the matching 1200 × 630 JPEG under `public/travel-news/large/` using the same basename. Record licenses below. Keep both files available after the brief retires.
6. Run `npm run test:server-articles`, `npm run build` and `npm run test:server-articles:http`. Check filters, opening and closing more stories, and navigation with a keyboard and touch. Verify source links without signing in.

The first review is due by January 2, 2027 for the Badwater Road item. Review changing closures sooner if the park issues a new report. Replenish the original reporting manually. After the cutoff, the brief and its citations leave Travel Resources on the next request. The original report and archive card retain their URLs, dates and archival labels. Retired deals lose direct booking actions. When both lists are empty, the section offers the flight and weather tools.

## Photo provenance

The eight card images and corresponding JPEGs are resized crops from the same originals. Dates on archival transport and park credits distinguish them from current conditions. Credits include the photographer or agency, year and rights status. The Travel Resources and Travel News copyright notices exclude original U.S. Government works.

| File | Credit and source | Reuse |
| --- | --- | --- |
| silver-star.webp | [SPUI, 2005](https://commons.wikimedia.org/wiki/File:Amtrak_139_south_across_Central.jpg) | Public domain, author release |
| shannon.webp | [Fish Cop, 2007](https://commons.wikimedia.org/wiki/File:Shannon_0586.JPG) | Public domain, author release |
| montreal.webp | [CanadianPhotographer, 2020](https://commons.wikimedia.org/wiki/File:Montreal_Skyline.jpg) | CC0 |
| downeaster.webp | [William J. Grimes, 2004](https://commons.wikimedia.org/wiki/File:AMTKdowneastern.JPG) | Public domain, author release |
| skyline-drive.webp | [National Park Service, 2010](https://npgallery.nps.gov/AssetDetail/1B49E610-155D-451F-675B2555F00C9A3A) | NPS public domain grant |
| badwater.webp | [National Park Service, 2026](https://www.nps.gov/deva/learn/news/12-9-2026.htm) | NPS staff photo, public domain |
| singapore.webp | [DvTor8303, 2025](https://commons.wikimedia.org/wiki/File:Skyline_of_Singapore_Central_Business_District_20250903.jpg) | CC0 |
| manhattan.webp | [CommunistSquared, 2019](https://commons.wikimedia.org/wiki/File:Midtown_Manhattan_2019.jpg) | CC0 |

See the [CC0 dedication](https://creativecommons.org/publicdomain/zero/1.0/) and [NPS disclaimer](https://www.nps.gov/aboutus/disclaimer.htm). Check the credit of each new image individually.

## Analytics

Inspect GA4 DebugView after deployment. Use `tool = news` to isolate these events. The custom payloads omit the page query string, search terms, flight numbers and coordinates.

| Event | Trigger | Additional parameters |
| --- | --- | --- |
| news_view | First intersection with the feed | news_category |
| news_filter | Change the selected category | news_category |
| news_archive_open | Open the archive from the feed or a story | origin |
| news_article_open | Open a report from the feed, archive or related section | news_id, news_category, origin |
| news_archive_filter | Change the archive category | news_category |
| news_archive_show_more | Successfully append older stories | origin = archive, news_category, page_number, stories_added |
| news_tool_click | Open a Plan your trip link | origin = archive, action = flights, weather, map, guides or resources |
| news_show_more | Expand additional authored stories | news_category |
| news_more_official | Expand additional official updates | news_category |
| news_source_click | Open an announcement or official action | news_id, news_category, provider, action set to official for automated notices |
| news_tool_click | Open a preset | news_id, news_category, action |
| tool_to_guide | Open a related article | news_id, news_category, action, guide_path |

Source, guide and tool clicks inside reports include `origin = article`. Photo credits do not count as source clicks. Browser tests can verify local event dispatch. Receipt in the live GA4 property is a separate check.
