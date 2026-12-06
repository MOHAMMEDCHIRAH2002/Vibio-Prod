'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Star, ChevronLeft, ChevronRight } from 'lucide-react';
import { localizedText } from '@/lib/i18n/localized';
import styles from './ReviewsCarousel.module.css';

export interface HomeReview {
  id: string | number;
  rating: number;
  title?: string;
  title_ar?: string | null;
  body?: string;
  createdAt?: string;
  body_ar?: string | null;
  reviewerName?: string;
  reviewerName_ar?: string | null;
  user?: { name?: string };
  product?: { slug: string; name: string; name_ar?: string | null };
}

function ReviewCard({ review }: { review: HomeReview }) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();
  const name = localizedText(review.reviewerName || review.user?.name || t('reviews.verifiedCustomer'), review.reviewerName_ar, i18n.resolvedLanguage);
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
  const title = localizedText(review.title, review.title_ar, i18n.resolvedLanguage);
  const body = localizedText(review.body, review.body_ar, i18n.resolvedLanguage);
  const date = review.createdAt ? new Date(review.createdAt) : null;
  const validDate = date && !Number.isNaN(date.getTime());

  return (
    <article className={styles.card} data-review-id={review.id}>
      <div className={styles.cardTop}>
        <div className={styles.stars} role="img" aria-label={t('reviews.ratingLabel', { rating: review.rating })}>
          {[1, 2, 3, 4, 5].map(star => <Star key={star} size={14} fill={star <= review.rating ? 'currentColor' : 'none'} aria-hidden="true" />)}
        </div>
        {validDate && <time dateTime={review.createdAt}>{new Intl.DateTimeFormat(i18n.resolvedLanguage === 'ar' ? 'ar-MA' : 'fr-MA', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)}</time>}
      </div>
      {title && <h3 className={styles.cardTitle} title={title}>{title}</h3>}
      <p className={styles.body} id={bodyId}>{expanded || body.length <= 180 ? body : `${body.slice(0, 180).trim()}…`}</p>
      {body.length > 180 && <button type="button" className={styles.readMore} onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls={bodyId}>{t(expanded ? 'reviews.lessText' : 'reviews.moreText')}</button>}
      <div className={styles.person}>
        <span className={styles.initials} aria-hidden="true">{initials}</span>
        <div>
          <p className={styles.name}>{name}</p>
          {review.product && <Link href={`/products/${encodeURIComponent(review.product.slug)}`} className={styles.product}>{t('reviews.on')} {localizedText(review.product.name, review.product.name_ar, i18n.resolvedLanguage)}</Link>}
        </div>
      </div>
    </article>
  );
}
export default function ReviewCardsClient({ reviews, header }: { reviews: HomeReview[]; header: ReactNode }) {
  const { t, i18n } = useTranslation();
  const trackRef = useRef<HTMLDivElement>(null);
  const offsetsRef = useRef([0]);
  const [pagination, setPagination] = useState({ page: 0, count: 1 });
  const direction = i18n.dir();

  const measure = () => {
    const track = trackRef.current;
    const card = track?.querySelector('article');
    if (!track || !card) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const step = card.getBoundingClientRect().width + gap;
    if (!step) return;
    const visible = Math.max(1, Math.round((track.clientWidth + gap) / step));
    const count = Math.max(1, Math.ceil(reviews.length / visible));
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const offsets = Array.from({ length: count }, (_, page) => Math.min(page * visible * step, max));
    offsetsRef.current = offsets;
    const position = Math.abs(track.scrollLeft);
    const page = offsets.reduce((closest, offset, index) => Math.abs(offset - position) < Math.abs(offsets[closest] - position) ? index : closest, 0);
    setPagination(previous => previous.page === page && previous.count === count ? previous : { page, count });
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    measure();
    return () => observer.disconnect();
    // Measurements depend on the item count and reading direction, not review text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviews.length, direction]);

  const goTo = (page: number) => {
    const offset = offsetsRef.current[Math.max(0, Math.min(page, offsetsRef.current.length - 1))];
    trackRef.current?.scrollTo({
      left: direction === 'rtl' ? -offset : offset,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };
  const firstDot = Math.max(0, Math.min(pagination.page - 3, pagination.count - 7));
  const dots = Array.from({ length: Math.min(7, pagination.count) }, (_, index) => firstDot + index);

  return (
    <>
      <div className={styles.header}>
        {header}
        <div className={styles.arrows}>
          <button type="button" onClick={() => goTo(pagination.page - 1)} disabled={pagination.page === 0} aria-label={t('reviews.previous')} aria-controls="home-review-slides"><ChevronLeft size={18} className="rtl-flip" /></button>
          <button type="button" onClick={() => goTo(pagination.page + 1)} disabled={pagination.page === pagination.count - 1} aria-label={t('reviews.next')} aria-controls="home-review-slides"><ChevronRight size={18} className="rtl-flip" /></button>
        </div>
      </div>
      <div id="home-review-slides" ref={trackRef} className={styles.track} onScroll={measure} tabIndex={0} role="group" aria-label={t('reviews.carousel')}
        onKeyDown={event => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Home') { event.preventDefault(); goTo(0); }
          else if (event.key === 'End') { event.preventDefault(); goTo(pagination.count - 1); }
          else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            const physical = event.key === 'ArrowRight' ? 1 : -1;
            goTo(pagination.page + physical * (direction === 'rtl' ? -1 : 1));
          }
        }}>
        {reviews.map(review => <ReviewCard key={review.id} review={review} />)}
      </div>
      <div className={styles.pagination} role="group" aria-label={t('reviews.pagination')}>
        {dots.map(page => <button type="button" key={page} onClick={() => goTo(page)} aria-label={t('reviews.goToPage', { page: page + 1 })} aria-current={page === pagination.page ? 'true' : undefined} aria-controls="home-review-slides"><span /></button>)}
        <span className="sr-only" role="status" aria-live="polite">{t('reviews.pageStatus', { page: pagination.page + 1, count: pagination.count })}</span>
      </div>
    </>
  );
}
