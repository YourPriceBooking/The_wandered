import { airportFromQuery } from '@/services/resourceAirports';
import { FlightTracker } from '../travel-resources/components/FlightMap';
import ToolPage, { toolMetadata } from '../travel-resources/components/ToolPage';
import s from '../travel-resources/Travel-resources.module.scss';

export const metadata = toolMetadata('live-flights-map');

export default function FlightsPage({ searchParams }: { searchParams: { airport?: string | string[] } }) {
  const airport = airportFromQuery(searchParams.airport);
  return (
    <ToolPage id="live-flights-map">
      <FlightTracker key={airport?.code} initialAirport={airport} />
      <section className={s.faq} aria-labelledby="flight-help">
        <h2 className={s.title} id="flight-help">Finding the right flight</h2>
        <details>
          <summary>Picking someone up without a flight number?</summary>
          <p>Search for the airport where you’ll meet them. Open Arrivals and match the departure city,
            landing time and airline. For New York, check the ticket for the airport code first.
            <a href="?airport=JFK"> JFK</a>, <a href="?airport=LGA">LaGuardia</a> and <a href="?airport=EWR">Newark</a> have separate boards.</p>
        </details>
        <details>
          <summary>What if the map and the airline show different information?</summary>
          <p>Map coverage can vary, and a delay report describes the airport as a whole. Check the flight
            number, date and departure gate with the operating airline, especially on codeshare flights.</p>
        </details>
      </section>
    </ToolPage>
  );
}
