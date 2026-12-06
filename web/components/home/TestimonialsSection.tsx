import { SERVER_API_URL } from '@/lib/serverApiUrl';
import ReviewsSectionClient from './ReviewsSectionClient';
import type { HomeReview } from './ReviewCardsClient';

async function getRecentReviews() {
  try {
    const res = await fetch(
      `${SERVER_API_URL}/api/reviews/recent?limit=4`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data as HomeReview[] : [];
  } catch {
    return [];
  }
}

export default async function TestimonialsSection() {
  const reviews = await getRecentReviews();

  if (!reviews.length) return null;

  return <ReviewsSectionClient reviews={reviews} />;
}
