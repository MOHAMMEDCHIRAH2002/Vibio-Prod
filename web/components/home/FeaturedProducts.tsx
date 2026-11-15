'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { localizeApiData } from '@/lib/i18n/localized';
import type { Product } from '@/types';
import ProductCard from '@/components/shop/ProductCard';
import HomeSectionHeading from './HomeSectionHeading';

export default function FeaturedProducts() {
  const { t, i18n } = useTranslation();
  const {
    data: products,
    isLoading,
    isError,
  } = useQuery<Product[]>({
    queryKey: ['products', 'featured', 4],
    queryFn: productsApi.featuredCards,
    staleTime: 5 * 60 * 1000,
    select: (data) => localizeApiData(data, i18n.resolvedLanguage),
  });
  if (!isLoading && !isError && !products?.length) return null;
  return (
    <section className="home-favorites home-container home-section">
      <HomeSectionHeading titleKey="homeDesign.favorites">
        <p>{t('featured.title')}</p>
        <p>{t('featured.description')}</p>
      </HomeSectionHeading>
      {isError ? (
        <p role="status">{t('hero.loadError')}</p>
      ) : (
        <div className="home-products-grid">
          {isLoading
            ? Array.from({ length: 4 }, (_, i) => (
                <div className="skeleton h-96 rounded-2xl" key={i} />
              ))
            : products
                ?.slice(0, 4)
                .map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    index={index}
                    presentation="home"
                  />
                ))}
        </div>
      )}
      <Link href="/shop" className="home-text-link">
        {t('featured.browseAll')} <ArrowRight size={16} className="rtl-flip" />
      </Link>
    </section>
  );
}
