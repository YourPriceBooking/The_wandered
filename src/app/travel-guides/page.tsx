import GuideList from '../travel-resources/components/GuideList';
import ToolPage, { toolMetadata } from '../travel-resources/components/ToolPage';
import s from '../travel-resources/Travel-resources.module.scss';

export const metadata = toolMetadata('map-guides');

export default function GuidesPage() {
  return (
    <ToolPage id="map-guides">
      <h1 className={s.headerTitle}>Travel Guides by Destination</h1>
      <p className={s.guideIntro}>
        Spend a weekend in Montréal without a car, follow Skyline Drive through Shenandoah or plan a walk at Uluṟu.
        Read a guide for the itinerary or open a stop on the map to check distances, local time and nearby airports.
      </p>
      <GuideList />
    </ToolPage>
  );
}
