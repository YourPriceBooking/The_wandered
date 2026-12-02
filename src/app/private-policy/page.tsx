import { pageMetadata, socialImage } from '@/utils/seoMetadata';
import ExploreLayout from '@/components/ExploreLayout/ExploreLayout';
import { privatePolicyData } from '@/defaultData/privatePolicyData';
import { Metadata } from 'next';
import { format } from 'date-fns';
import s from './privatePolicyPage.module.scss';

export const metadata: Metadata = pageMetadata({
	title: privatePolicyData.metaTitle,
	description: privatePolicyData.metaDescription,
  path: '/private-policy', image: socialImage('privacy', 'Privacy policy | The Wandered'),
});

export default function PrivatePolicy() {
	return (
		<main className={s.main}>
			<ExploreLayout path="/private-policy">
				<div className={s.container}>
					<h1 className={s.title}>
						{privatePolicyData.title.map((item, index) => (
							<span
								key={index}
								style={{
									color: privatePolicyData.titleColors[index],
									fontWeight: privatePolicyData.titleFontWeight[index],
								}}
							>
								{`${item} `}
							</span>
						))}
					</h1>
					<p className={s.revisionDateText}>
						{`${privatePolicyData.revisionDated.text} ${format(
							privatePolicyData.revisionDated.date,
							'MMMM dd, yyyy',
						)}`}
					</p>
					<ul>
						{privatePolicyData.articles.map(({ subTitle, paragraphText }, index) => (
							<li key={subTitle} className={s.item}>
								<h2 className={s.subtitle}>{subTitle}</h2>
								{Array.isArray(paragraphText) ? (
									paragraphText.map((item) => (
										<p className={s.text} key={item}>
											{item}
										</p>
									))
								) : (
									<p className={s.text}>{paragraphText}</p>
								)}
							</li>
						))}
					</ul>
				</div>
			</ExploreLayout>
		</main>
	);
}
