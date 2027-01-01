import archivePhotos from '@/defaultData/newsArchivePhotos.json';
import triMetPhoto from '@/defaultData/triMetCover.json';
import { licensedPhoto, type Illustration, type LicensedPhoto, type TravelStory } from '@/utils/travelNews';

type Subject = Pick<TravelStory, 'id' | 'title' | 'summary' | 'category'> & { source: Pick<TravelStory['source'], 'href' | 'name'> };
const portlandId = 'to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-year-acf65f4a75';
const portlandSource = 'https://news.trimet.org/2026/12/to-drone-shows-or-cherry-drops-ride-free-on-trimet-this-new-years-eve/';

function reviewedPhoto(story: Subject): LicensedPhoto | undefined {
  if (story.id === portlandId && story.source.href === portlandSource) {
    return { ...triMetPhoto, provider: 'commons', width: 1200, height: 675 };
  }
}

// The API projection is validated by newsEdition. Keep the reviewed TriMet
// photograph available on older deployments. Do not invent a cover for a
// report with no verified photograph or story-specific illustration.
export function primaryCover(story: Subject, candidate?: LicensedPhoto | Illustration) {
  // Reviewed archival photos can be selected only for their approved
  // source and report. A different, valid new replacement remains possible.
  const reviewed = archivePhotos.find(item => item.src === candidate?.src);
  if (reviewed && (!candidate || !licensedPhoto(candidate) || candidate.provider !== 'commons' ||
    story.id !== reviewed.storyId || story.source.href !== reviewed.source ||
    candidate.href !== reviewed.href || candidate.credit !== reviewed.credit ||
    candidate.license !== reviewed.license || !/^Archive photo\b/.test(candidate.caption))) return null;
  if (candidate && licensedPhoto(candidate)) return candidate;
  return reviewedPhoto(story) ?? (candidate?.src.startsWith('/travel-news/photos/') ? candidate : null);
}

// A missing derivative or exhausted choices leave a text-only story.
export function coverChoices(story: Pick<TravelStory, 'photo'> & Subject) {
  const { photo } = story;
  const pin = reviewedPhoto(story);
  const choices = photo && !photo.src.startsWith('/travel-news/covers/') ? [photo] : [];
  if (pin && !choices.some(entry => entry.src === pin.src)) choices.push(pin);
  return choices;
}
