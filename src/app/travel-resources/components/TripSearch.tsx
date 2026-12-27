'use client';

import { airportIndex, searchAirports, type Airport } from '@/utils/airports';
import type { Place } from '@/utils/weatherCities';
import DirectoryPicker from './DirectoryPicker';
import CitySearch from './CitySearch';

type Props = {
  panel: 'airport' | 'city';
  airport: (item: Airport) => void;
  city: (item: Place) => void;
};

export default function TripSearch({ panel, airport, city }: Props) {
  if (panel === 'airport') return (
    <DirectoryPicker focusOnMount idPrefix="trip-" Heading="h3" kind="airport" label="Choose an airport for the flight tracker"
      placeholder="City, airport or code" empty="No matching airport. Try its three-letter code."
      buildIndex={airportIndex} find={searchAirports} selection=""
      details={item => [item.city, item.region, item.country].filter(Boolean).join(', ')}
      choose={item => { if (item) airport(item); }}>
      {null}
    </DirectoryPicker>
  );
  return (
    <>
      <h3>Choose a city for the forecast</h3>
      <CitySearch formLabel="Forecast for your trip" focusOnMount idPrefix="trip-" choose={city} />
    </>
  );
}
