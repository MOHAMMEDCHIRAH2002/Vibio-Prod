'use client';
import { usePublicCategories } from '@/hooks/usePublicCategories';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import HomeSectionHeading from './HomeSectionHeading';

export default function CategoriesSection() {
  const { t } = useTranslation();
  const { data: categories, isLoading, isError } = usePublicCategories();
  const visibleCategories = categoriesWithProducts(categories ?? []);
  if (!isLoading && !isError && !visibleCategories.length) return null;
  return (
    <section className="home-univers home-container home-section">
      <HomeSectionHeading titleKey="homeDesign.univers">
        <p>{t('categories.title')}</p>
        <p>{t('categories.description')}</p>
      </HomeSectionHeading>
      {isError ? (
        <p role="status">{t('hero.loadError')}</p>
      ) : (
        <div className="home-univers-grid">
          {isLoading
            ? Array.from({ length: 5 }, (_, i) => (
                <div className="skeleton h-64 rounded-2xl" key={i} />
              ))
            : visibleCategories.map((category) => (
                <Link
                  href={'/shop/' + category.slug}
                  key={category.id}
                  className="home-universe-card"
                >
                  <div className="home-universe-image">
                    {category.image ? (
                      <Image
                        src={category.image}
                        alt={category.name}
                        fill
                        sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 240px"
                        className="object-cover"
                      />
                    ) : (
                      <span
                        className="home-category-monogram"
                        aria-hidden="true"
                      >
                        {category.name.trim().charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="home-universe-copy">
                    <h3>{category.name}</h3>
                    {/* {category.description && <p>{category.description}</p>}
                    {!!category._count?.products && (
                      <span>
                        {category._count.products} {t('categories.pieces')}
                      </span>
                    )} */}
                    {/* <span className="home-universe-discover">
                      {t('common.discover')}{' '}
                      <ArrowRight size={13} className="rtl-flip" />
                    </span> */}
                  </div>
                </Link>
              ))}
        </div>
      )}
      <Link href="/shop" className="home-text-link">
        {t('categories.viewFull')} <ArrowRight size={16} className="rtl-flip" />
      </Link>
    </section>
  );
}
