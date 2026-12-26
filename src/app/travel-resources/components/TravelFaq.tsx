import s from '../Travel-resources.module.scss';

export default function TravelFaq() {
  return (
    <section className={s.faq} aria-labelledby="travel-faq-title">
      <h2 id="travel-faq-title" className={s.title}>Travel tools FAQ</h2>
      <details>
        <summary>How can I check a flight without the flight number?</summary>
        <p>In the <a href="#live-flights-map">flight tracker</a>, search for your arrival airport and open its
          arrivals board. Match the departure city, airline and scheduled arrival time. You can also choose
          “Search by route on FlightStats” before selecting an airline.</p>
      </details>
      <details>
        <summary>Does an airport delay mean my flight is late?</summary>
        <p>An airport report describes general conditions. Look for your flight on the arrivals or departures board,
          then confirm the date, departure time and gate with the airline operating the flight.</p>
      </details>
      <details>
        <summary>Which time zone does the weather forecast use?</summary>
        <p>The <a href="#global-weather">seven-day forecast</a> uses local time at your destination.
          For a morning arrival in Paris, choose your arrival date and compare the forecast around landing
          time with the afternoon forecast before you plan a walk.</p>
      </details>
      <details>
        <summary>Can I use the distance calculator to plan a drive?</summary>
        <p>The <a href="#explore-world-map">world map</a> shows the straight-line distance between two places.
          Roads follow the terrain and can add many miles. Use a route planner for driving distance and travel time.</p>
      </details>
      <details>
        <summary>How do I find airports near a place in a guide?</summary>
        <p>Choose a map link in the <a href="#map-guides">travel guides</a>. The location card lists up to three
          major airports within 62 miles (100 km), or regional airports if there are no major ones nearby.
          Select an airport code to check flight options.</p>
      </details>
    </section>
  );
}
