import StructuredData from '@/components/StructuredData/StructuredData';
import { websiteStructuredData } from '@/utils/structuredData';
import { getListingPage } from '@/services/getListingPage';
import ArchiveLanding from '@/components/ArchiveFeed/ArchiveLanding';
import { listingMetadata } from '@/utils/seoMetadata';
import { pagePath } from '@/utils/pagination';
import s from './mainPage.module.scss';
import TopSection from '@/components/TopSection/TopSection';
import ScrollToTop from '@/components/ScrollToTop/ScrollToTop';

export const dynamic = 'force-dynamic';
export function generateMetadata({ searchParams }: { searchParams: { page?: string | string[] } }) {
  return listingMetadata('home', searchParams.page);
}

export default async function MainPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const data = await getListingPage('home', '/', searchParams);
  const archivePath = pagePath('/', data.page);

  return (
    <main className={s.main}>
      <StructuredData value={websiteStructuredData()} />
      <TopSection
        country="home"
        countryTitle="the wandered "
        countryDescription="Stories inspiration for modern travelers "
        viewPath={archivePath}
      />
      <ArchiveLanding section="home" initial={data} />
      <ScrollToTop />
    </main>
  );
}
