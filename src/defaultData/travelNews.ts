import type { TravelStory } from '@/utils/travelNews';

// published is the date of first publication on The Wandered. source.date belongs to the announcement. See docs/TRAVEL_NEWS.md for photo rights and review dates.
export const travelNews: TravelStory[] = [
  {
    published: '2026-12-26',
    id: 'amtrak-floridian-2027', category: 'Travel Alerts', country: 'United States',
    title: 'Amtrak offers refunds as the Floridian route changes',
    summary: 'If you booked the Floridian for travel on or after March 1, 2027, Amtrak is offering a new reservation or a full refund without a penalty. Check your itinerary before making connections. The Silver Star returns March 2, giving Tampa and Lakeland passengers a direct train to New York again.',
    source: {
      name: 'Amtrak', date: '2026-12-21',
      href: 'https://media.amtrak.com/2026/12/amtrak-to-resume-full-new-york-florida-and-chicago-washington-services/',
    },
    through: '2027-03-02',
    photo: {
      src: '/travel-news/silver-star.webp', alt: 'An Amtrak locomotive crossing Central Boulevard in Orlando.',
      credit: 'SPUI, 2005', href: 'https://commons.wikimedia.org/wiki/File:Amtrak_139_south_across_Central.jpg',
    },
    links: [{ kind: 'map', label: 'Explore New York on the map', href: '/travel-resources?map=new-york#explore-world-map' }],
  },
  {
    published: '2026-12-26',
    id: 'philadelphia-shannon-2027', category: 'Flights', country: 'Ireland',
    title: 'American adds Philadelphia–Shannon flights for the Ryder Cup',
    summary: 'American Airlines plans daily nonstops from Philadelphia to Shannon from September 9 through October 5, 2027. Flight AA1927 leaves at 8 p.m. and lands in Ireland at 7:35 a.m. the following day. Use the arrival date when reserving a rental car. Return flight AA2027 runs September 10 through October 6.',
    source: {
      name: 'American Airlines', date: '2026-12-18',
      href: 'https://news.aa.com/news/news-details/2026/American-Airlines-Official-Airline-of-Ryder-Cup-USA-tees-up-special-flights-to-Ireland-for-the-2027-Ryder-Cup-NET-RTS-12/default.aspx',
    },
    through: '2027-02-28',
    photo: {
      src: '/travel-news/shannon.webp', alt: 'Shannon Airport terminal and a red boarding bridge seen through an aircraft window.',
      credit: 'Fish Cop, 2007', href: 'https://commons.wikimedia.org/wiki/File:Shannon_0586.JPG',
    },
    links: [{ kind: 'flights', label: 'Check Philadelphia flights', href: '/travel-resources?airport=PHL#live-flights-map' }],
  },
  {
    published: '2026-12-26',
    id: 'montreal-igloofete-2027', category: 'Destinations', country: 'Canada',
    title: 'Montréal’s Old Port hosts four free winter Saturdays',
    summary: 'Igloofête brings DJs, warm bagels and giant games to Montréal’s Old Port on January 16, 23 and 30 and February 6, 2027. Admission is free from 1 to 5 p.m. If you have just a weekend in town, spend Saturday morning in Old Montréal and walk down to the waterfront after lunch.',
    source: { name: 'Igloofest Montréal', date: '2026-12-17', href: 'https://igloofest.ca/en/news/igloofete-2027' },
    through: '2027-02-05',
    photo: {
      src: '/travel-news/montreal.webp', alt: 'Snow on downtown Montréal rooftops seen from Mount Royal.',
      credit: 'CanadianPhotographer, CC0', href: 'https://commons.wikimedia.org/wiki/File:Montreal_Skyline.jpg',
    },
    links: [{ kind: 'guide', label: '48 hours in Montréal without a car', href: '/canada/48-hours-in-montreal-without-a-car' }],
  },
  {
    published: '2026-12-26',
    id: 'downeaster-january-2027', category: 'Travel Deals', country: 'United States',
    title: 'Amtrak offers $13 trips from Boston to Maine in January',
    summary: 'A January coach trip on the Downeaster costs $13 one way or $26 round trip between Boston and Brunswick, Maine. Intermediate stops qualify too. Select an adult fare and use code V243 at least three days ahead. Book by January 28 for travel January 1–31, 2027. Trains 686, 692 and 696 are excluded.',
    source: {
      name: 'Amtrak', date: '2026-12-14',
      href: 'https://media.amtrak.com/2026/12/amtrak-downeaster-celebrates-25-years-of-service/',
    },
    through: '2027-01-28',
    photo: {
      src: '/travel-news/downeaster.webp', alt: 'Two Downeaster trains on adjacent tracks in Portland, Maine.',
      credit: 'William J. Grimes, 2004', href: 'https://commons.wikimedia.org/wiki/File:AMTKdowneastern.JPG',
    },
    links: [{ kind: 'source', label: 'See sale terms and book', href: 'https://amtrakdowneaster.com/deals-discounts/deals/january-sale/' }],
  },
  {
    published: '2026-12-26',
    id: 'shenandoah-road-alerts', category: 'National Parks', country: 'United States',
    title: 'Shenandoah moves Skyline Drive updates off its phone line',
    summary: 'Shenandoah National Park has stopped updating its road information phone line. Before driving to Big Meadows, check the park’s alerts or text SHENALERTS to 888777 for road closures and reopenings. Rain in the valley can turn to ice on Skyline Drive, and crews may need several days to clear the road after a storm.',
    source: {
      name: 'National Park Service', date: '2026-12-10', updated: true,
      href: 'https://www.nps.gov/shen/planyourvisit/winter.htm',
    },
    through: '2027-02-28',
    photo: {
      src: '/travel-news/skyline-drive.webp', alt: 'High snowbanks along Skyline Drive at Bootens Gap in Shenandoah.',
      credit: 'National Park Service, 2010', href: 'https://npgallery.nps.gov/AssetDetail/1B49E610-155D-451F-675B2555F00C9A3A',
    },
    links: [
      { kind: 'source', label: 'Road alerts', href: 'https://www.nps.gov/shen/planyourvisit/conditions.htm' },
      { kind: 'weather', label: 'Big Meadows forecast', href: '/travel-resources?stop=big-meadows#global-weather' },
    ],
  },
  {
    published: '2026-12-26',
    id: 'badwater-road-december-2026', category: 'National Parks', country: 'United States',
    title: 'Death Valley reopens the road to Badwater Basin',
    summary: 'Crews reopened the first 17 miles of Badwater Road after December storms brought a shallow lake back to the salt flats. The park’s December 17 report still listed the southern route to Shoshone as closed. Check the current road map before planning a through trip, and park only in designated areas.',
    source: { name: 'National Park Service', date: '2026-12-09', href: 'https://www.nps.gov/deva/learn/news/12-9-2026.htm' },
    through: '2027-01-02',
    photo: {
      src: '/travel-news/badwater.webp', alt: 'Mountains reflected in a shallow lake on the Badwater Basin salt flats.',
      credit: 'National Park Service, 2026', href: 'https://www.nps.gov/deva/learn/news/images/Baadwater-Basin-with-water-12-06-26.jpg',
    },
    links: [{ kind: 'source', label: 'Check Death Valley road closures', href: 'https://www.nps.gov/deva/planyourvisit/conditions.htm' }],
  },
  {
    published: '2026-12-26',
    id: 'seattle-singapore-2027', category: 'Flights', country: 'Singapore',
    title: 'Delta plans daily Seattle–Singapore flights for late 2027',
    summary: 'Delta plans to fly nonstop from Seattle to Singapore in the final three months of 2027, subject to government approval. The airline expects to use an Airbus A350-900 for the daily service. If you plan to continue to Malaysia by train, wait for a confirmed arrival time before booking the next leg.',
    source: {
      name: 'Delta Air Lines', date: '2026-12-02',
      href: 'https://news.delta.com/sea-you-singapore-delta-expands-pacific-new-nonstop-service',
    },
    through: '2027-01-31',
    photo: {
      src: '/travel-news/singapore.webp', alt: 'Singapore’s central business district across Marina Bay with boats in the foreground.',
      credit: 'DvTor8303, CC0', href: 'https://commons.wikimedia.org/wiki/File:Skyline_of_Singapore_Central_Business_District_20250903.jpg',
    },
    links: [{ kind: 'guide', label: 'Singapore to Malaysia by train', href: '/singapore/singapore-to-malaysia-train-guide' }],
  },
  {
    published: '2026-12-26',
    id: 'nyc-hotel-week-2027', category: 'Travel Deals', country: 'United States',
    title: 'NYC Hotel Week takes 25% off eligible winter stays',
    summary: 'Participating New York City hotels are offering 25% off their standard room rates for eligible stays from January 2 through February 11, 2027. Search the city’s directory by neighborhood and check your dates with the hotel. Compare the total after taxes and fees with other rates for the same room before booking.',
    source: {
      name: 'NYC Tourism', date: '2026-11-17', href: 'https://business.nyctourism.com/press-media/press-releases/nyc-hotel-week-2027',
    },
    through: '2027-02-10',
    photo: {
      src: '/travel-news/manhattan.webp', alt: 'The Empire State Building rises above the Midtown Manhattan skyline.',
      credit: 'CommunistSquared, CC0', href: 'https://commons.wikimedia.org/wiki/File:Midtown_Manhattan_2019.jpg',
    },
    links: [
      { kind: 'source', label: 'Find hotels', href: 'https://www.nyctourism.com/hotel-week/' },
      { kind: 'guide', label: 'NYC transit guide', href: '/usa/public-transport-in-new-york-city-2027' },
    ],
  },
];
