import type { Metadata } from 'next';
import Article from '@/components/Article/Article';
import ExploreLayout from '@/components/ExploreLayout/ExploreLayout';
import { getPostsBySearch } from '@/services/getPosts';
import type { postData } from '@/types/postTypes';
import { getImageUrl, normalizeImageUrl } from '@/utils/normalizeImageUrl';
import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import s from './wandered-posts.module.scss';

export const metadata: Metadata = pageMetadata({
  title: 'Search travel stories | The Wandered',
  description: 'Search travel stories, destinations and practical tips on The Wandered.',
  path: '/wandered-posts', index: false, image: socialImage('search', 'Search travel stories | The Wandered'),
});

export default async function Page({ searchParams }: { searchParams: { search: string } }) {
  const posts: postData[] = (await getPostsBySearch({ search: searchParams.search || '' })) || [];
  return (
    <main className={s.mainContainer}>
      <ExploreLayout path="/wandered-posts">
        <h1 className={s.heading}>{posts.length ? 'Search travel stories' : 'No travel stories found'}</h1>
        <div className={s.results}>
          {posts.map((article) => {
            const country = article.country === 'home' ? '' : article.country + '/';
            return (
              <Article
                key={article._id}
                id={article._id}
                country={article.country}
                articleUrl={article.articleUrl}
                slug={country + article.articleUrl?.split('/').pop()}
                title={article.title}
                heading={article.heading}
                imageSrc={getImageUrl(normalizeImageUrl(article.imageUrl)) || ''}
                author={article.author}
                date={article.publicationDate}
                updated={article.changeDate}
                description={article.description}
              />
            );
          })}
        </div>
      </ExploreLayout>
    </main>
  );
}
