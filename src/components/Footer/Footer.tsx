'use client';
import Link from 'next/link';
import s from './Footer.module.scss';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';
import SearchField from '../Header/SearchField/SearchField';
import NavigationIcon from '@/components/ui/NavigationIcon';
import { getHeaderCopy, headerTools, resourcePaths } from '@/defaultData/headerNavigation';
import { getSearchCopy } from '@/defaultData/searchCopy';
import { authorsPath } from '@/defaultData/authorsCopy';

import { footerLinkData, footerSections } from './footerLinksData';

export default function Footer() {
	const pathname = usePathname();
	const section = pathname.split('/')[1];
	const copy = getSearchCopy(section);
	const navigation = getHeaderCopy(section);

	return (
		<footer className={s.footer}>
			<div className={s.footerContent}>
				<section className={s.searchRow} lang={copy.lang} aria-labelledby="footer-search-title">
					<div>
						<p className={s.searchBrand}>the wandered</p>
						<h2 id="footer-search-title" className={s.searchTitle}>{copy.footerTitle}</h2>
						<p className={s.searchDescription}>{copy.footerDescription}</p>
					</div>
					<div className={s.searchForm}>
						<Suspense fallback={<div className={s.searchFallback} />}><SearchField variant="footer" /></Suspense>
					</div>
				</section>
				<nav className={s.sections} lang="en" aria-label="Sections">
					{footerSections.map(({ name, src }) => (
						<Link key={src} href={src} aria-current={pathname === src ? 'page' : undefined}>
							{name}
						</Link>
					))}
				</nav>
				<nav className={s.resources} lang={navigation.lang} aria-label={navigation.mobileTools}>
					<Link href="/travel-resources" prefetch={false} aria-current={pathname === '/travel-resources' ? 'page' : undefined}>
						<NavigationIcon name="resources" />
						{navigation.lang === 'en' ? 'Travel Resources' : navigation.mobileTools}
					</Link>
					{headerTools.map((id, index) => {
						const href = resourcePaths[id];
						return (
							<Link key={id} href={href} prefetch={false}
								aria-current={pathname === href ? 'page' : pathname.startsWith(href + '/') ? 'location' : undefined}>
								<NavigationIcon name={id} />
								{navigation.toolNames[index]}
							</Link>
						);
					})}
				</nav>
				<div className={s.navContainer}>
					{footerLinkData.map(block => (
						<div key={block.title}>
							<h2 className={s.linkTitle}>{block.title}</h2>
							<ul className={s.linkBlock}>
								{block.links.map(link => {
									const href = link.src === '/authors' ? authorsPath(section) : link.src;
									const name = link.src === '/authors' ? navigation.authors : link.name;
									const target = link.src.startsWith('/') ? {} : { target: 'blank', rel: 'nofollow noreferrer noopener' };
									return (
										<li key={href}>
											<Link href={href} {...target} className={href.endsWith('#game-zone') ? s.games : undefined}
												aria-current={pathname === href ? 'page' : undefined}>
												<span dangerouslySetInnerHTML={{ __html: name }} />
											</Link>
										</li>
									);
								})}
							</ul>
						</div>
					))}
				</div>
				<p className={s.copyright}>
					&copy; {new Date().getFullYear()} Your Price Booking ОÜ. All rights reserved.
					{(section === 'travel-news' || section === 'travel-resources') && (
						<> No claim to original U.S. Government works.</>
					)}
				</p>
			</div>
		</footer>
	);
}
