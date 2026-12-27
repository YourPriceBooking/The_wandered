'use client';

import { useState, type ReactNode } from 'react';
import type { MapGuide } from '@/utils/mapGuides';
import type { Airport } from '@/utils/airports';
import type { Place } from '@/utils/weatherCities';
import FlightMap from './FlightMap';
import WeatherWidget from './WeatherWidget';
import WorldMap from './WorldMap';
import { useForecast } from './useForecast';
import PlanYourTrip from './PlanYourTrip';

// Only an explicit link from the map changes a different tool's selection.
// The comparison, airline and flight number stay mounted while moving around.
export default function TravelDashboard({ initialGuide, initialAirport, initialPlace, cityAirports, children }: {
  initialGuide?: MapGuide; initialAirport: Airport | null; initialPlace: Place; cityAirports: Airport[]; children: ReactNode;
}) {
  const [airport, setAirport] = useState(initialAirport);
  const [place, setPlace] = useState(initialPlace);
  const [metric, setMetric] = useState(false);
  const weather = useForecast(place);

  return (
    <>
      <FlightMap selected={airport} setSelected={setAirport} />
      <WeatherWidget selected={place} setSelected={setPlace} weather={weather} metric={metric} setMetric={setMetric} />
      {children}
      <WorldMap initialGuide={initialGuide} cityAirports={cityAirports} forecastCity={place} weather={weather} metric={metric}
        showForecast={setPlace} showAirport={setAirport} />
      <PlanYourTrip current="resources" dashboard={{ airport, place, weather, metric }} />
    </>
  );
}
