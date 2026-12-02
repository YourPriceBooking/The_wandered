import { siteUrl } from '@/utils/articleUrl';

export type ImageUrlItem = {
	url: string;
	id: string | null;
	context: {
		alt: string | null;
		caption: string | null;
	};
};

export type ImageUrlInput = string | ImageUrlItem;

export function normalizeImageUrl(imageUrl: ImageUrlInput[] | undefined | null): ImageUrlItem[] {
	if (!imageUrl || !Array.isArray(imageUrl)) {
		return [];
	}

	return imageUrl.map((img) => {
		if (typeof img === 'string') {
			return {
				url: img,
				id: null,
				context: {
					alt: null,
					caption: null,
				},
			};
		}
		if (typeof img === 'object' && img !== null) {
			return {
				url: (img as any).url || '',
				id: (img as any).id ?? null,
				context: {
					alt: (img as any).context?.alt ?? null,
					caption: (img as any).context?.caption ?? null,
				},
			};
		}
		return {
			url: '',
			id: null,
			context: {
				alt: null,
				caption: null,
			},
		};
	});
}

export function getImageUrl(imageUrl: ImageUrlItem[], index: number = 0): string | null {
	if (!imageUrl || imageUrl.length === 0 || !imageUrl[index]) {
		return null;
	}
	return imageUrl[index].url || null;
}

export function articleThumbnail(images: ImageUrlInput[]) {
  const source = getImageUrl(normalizeImageUrl(images));
  if (source) {
    try {
      const url = source.startsWith('/') ? new URL(source, siteUrl) : new URL(source);
      if (url.protocol === 'http:' && url.hostname === 'res.cloudinary.com') url.protocol = 'https:';
      if (!url.username && !url.password) {
        if (url.origin === siteUrl && !url.pathname.startsWith('//')) return url.pathname + url.search;
        if (['https://res.cloudinary.com', 'https://s3-alpha-sig.figma.com'].includes(url.origin)) return url.href;
      }
    } catch { /* Older records can have an empty or unsupported lead image. */ }
  }
  return '/no-photo.webp';
}
