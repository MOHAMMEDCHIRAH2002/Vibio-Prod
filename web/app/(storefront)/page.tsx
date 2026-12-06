import type { Metadata } from 'next';
import HeroSection from '@/components/home/HeroSection';
import ServiceHighlights from '@/components/home/ServiceHighlights';
import CategoriesSection from '@/components/home/CategoriesSection';
import FeaturedProducts from '@/components/home/FeaturedProducts';
import SelectionsAndRituals from '@/components/home/SelectionsAndRituals';
import HomeBlogSection from '@/components/home/HomeBlogSection';
import BrandStorySection from '@/components/home/BrandStorySection';
import TestimonialsSection from '@/components/home/TestimonialsSection';
import VisitStoreSection from '@/components/home/VisitStoreSection';
import NewsletterSection from '@/components/home/NewsletterSection';

export const metadata: Metadata = {
  title: "Vibio - Nature's Finest, Crafted for You",
  description:
    'Discover premium natural products: Medjool dates, gourmet chocolates, single-origin coffee and tea, herbal infusions, and natural beauty curated for those who appreciate the finest.',
};

export const revalidate = 300;

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ServiceHighlights />
      <CategoriesSection />
      <SelectionsAndRituals />
      <FeaturedProducts />
      <HomeBlogSection />
      <div className="home-experience-group">
        <BrandStorySection />
      </div>
      <TestimonialsSection />
      <VisitStoreSection />
      <NewsletterSection />
    </>
  );
}
