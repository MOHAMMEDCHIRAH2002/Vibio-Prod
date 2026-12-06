'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reviewsApi } from '@/lib/api';
import ReviewCardsClient, { type HomeReview } from './ReviewCardsClient';
import sharedStyles from './HomepageRefinement.module.css';
import styles from './ReviewsCarousel.module.css';

export default function ReviewsSectionClient({ reviews }: { reviews: HomeReview[] }) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(4);
  const [loaded, setLoaded] = useState(reviews);
  const { data, isFetching, isError, refetch } = useQuery<HomeReview[]>({
    queryKey: ['reviews', 'homepage', limit],
    queryFn: () => reviewsApi.recent(limit),
    initialData: limit === 4 ? reviews : undefined,
    placeholderData: previous => previous,
    staleTime: 2 * 60 * 1000,
  });
  useEffect(() => { if (data) setLoaded(data); }, [data]);
  const displayedReviews = data ?? loaded;
  if (!displayedReviews.length) return null;

  return (
    <section className={styles.section} data-count={displayedReviews.length} aria-labelledby="home-reviews-title" aria-roledescription={t('reviews.carousel')} aria-busy={isFetching}>
      <ReviewCardsClient reviews={displayedReviews} header={
        <div>
          <p className={sharedStyles.eyebrow}>{t('reviews.eyebrow')}</p>
          <h2 id="home-reviews-title" className={sharedStyles.heading}>{t('reviews.carouselTitle')}</h2>
        </div>
      } />
      {isError ? (
        <div className={styles.loadMore}>
          <p role="status">{t('reviews.loadError')}</p>
          <button type="button" onClick={() => refetch()} disabled={isFetching}>{t('reviews.retry')}</button>
        </div>
      ) : (displayedReviews.length >= limit || isFetching) && (
        <div className={styles.loadMore}>
          <button type="button" disabled={isFetching} onClick={() => setLimit(value => value + 12)}>
            {isFetching ? t('common.loading') : t('reviews.loadMore')}
          </button>
        </div>
      )}
    </section>
  );
}
