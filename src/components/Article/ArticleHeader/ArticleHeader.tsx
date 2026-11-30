'use client';
import s from './ArticleHeader.module.scss';
import { articleViews } from '@/utils/articleViews';
import { useAppSelector } from '@/lib/hooks';
import { useState } from 'react';
import { getArticleDate } from '@/services/getArticleDate';
import { authorProfile } from '@/utils/authorIdentity';
import { fallbackAuthors, authorSocialLinks } from '@/defaultData/authorProfiles';
import { authorsCopy } from '@/defaultData/authorsCopy';
import { editorialCopy } from '@/defaultData/editorialCopy';
import { articleDate } from '@/utils/articleDate';

export default function ArticleHeader({ author, date, updated, viewPath, country = 'home', isCard = false }: {
  author: string; date: string; updated: string; viewPath?: string; country?: string; isSuggested?: boolean; isCard?: boolean;
}) {
  const authors = useAppSelector((state) => state.allAuthors.allAuthorsData || []);
  const current = authors.find((person) => person.name === author) || fallbackAuthors.find((person) => person.name === author);
  const profile = authorProfile(author, country);
  const pageviews = useAppSelector((state) => state.gaData.pageviews || {});
  const [visible, setVisible] = useState(false);
  const published = articleDate(date);
  const modified = articleDate(updated);
  const showUpdated = modified && (!published || modified > published);
  const language = country === 'ukraine' ? 'uk' : country === 'poland' ? 'pl' : 'en';
  const copy = authorsCopy[language];
  const [firstName, ...restOfName] = author.trim().split(/\s+/);
  const remainingName = restOfName.join(' ');
  const authorName = <><span className={s.authorNamePart}>{firstName}</span>{remainingName && <> <span className={s.authorNamePart}>{remainingName}</span></>}</>;
  const bio = author === 'Viacheslav Nikitenko' ? copy.editorBio : author === 'Andy Ray' ? copy.andyBio : '';
  return <header className={`${s.authorBlock} ${isCard ? s.card : ''}`}>
    <div className={s.authorIdentity} onMouseEnter={() => setVisible(true)} onMouseLeave={() => setVisible(false)} onFocusCapture={() => setVisible(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setVisible(false); }} onKeyDown={(event) => { if (event.key === 'Escape') setVisible(false); }}>
      <p className={s.author} title={author}>{profile ? <a href={profile.url}>{authorName}</a> : authorName}</p>
      {current && <div className={`${s.authorTooltipWrapper} ${visible ? s.visible : ''}`}>
        <div className={s.authorTooltip}>
          <div className={s.tooltipMainInfo}>
            <img className={s.tooltipMainImg} src={current.image} alt={current.name} onError={(event) => { event.currentTarget.src = '/no-photo.webp'; }} />
            <div><p className={s.tooltipName}>{current.name}</p><div className={s.tooltipLinks}>
              {authorSocialLinks(current.links).map((link) => <a href={link.url} key={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>)}
            </div></div>
          </div>
          <p className={s.tooltipBio}>{bio || current.description}</p>
        </div>
      </div>}
    </div>
    <div className={s.dateBlock}>
      {published && <time className={s.date} dateTime={published}>{getArticleDate(published, country)}</time>}
      {showUpdated && <span className={s.updateDate}>{editorialCopy[language].updated}: <time dateTime={modified}>{getArticleDate(modified, country)}</time></span>}
    </div>
    <div className={s.viewCounter}><p>{articleViews(pageviews, viewPath)}</p><img src="/eye.png" alt="" /></div>
  </header>;
}
