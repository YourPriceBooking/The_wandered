import { getGuideCatalog } from '@/services/guideCatalog';
import { filtersFrom, type CatalogQuery } from '@/utils/guideCatalog';
import ToolPage, { toolMetadata } from '../travel-resources/components/ToolPage';
import s from '../travel-resources/Travel-resources.module.scss';
import Catalog from './Catalog';

export const dynamic = 'force-dynamic';
export const metadata = toolMetadata('map-guides');

export default async function GuidesPage({ searchParams }: { searchParams: CatalogQuery }) {
  const guides = await getGuideCatalog();
  const filters = filtersFrom(searchParams, guides);
  return (
    <ToolPage id="map-guides">
      <h1 className={s.headerTitle}>Travel Guides by Destination</h1>
      <p className={s.guideIntro}>
        Find a guide for your trip. Open any stop on the map, check the forecast or see flight boards for nearby airports.
      </p>
      <Catalog guides={guides} initial={filters} key={JSON.stringify(filters)} />
    </ToolPage>
  );
}
