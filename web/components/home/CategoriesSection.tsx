'use client';
import { usePublicCategories } from '@/hooks/usePublicCategories';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import styles from './CatalogueSections.module.css';

export default function CategoriesSection() {
  const { t } = useTranslation();
  const { data: categories, isLoading, isError } = usePublicCategories();
  const visibleCategories = categoriesWithProducts(categories ?? []);
  if (!isLoading && !isError && !visibleCategories.length) return null;
  return (
    <section className={styles.categories} aria-label={t('homeDesign.univers')}>
      {isError ? <p role="status">{t('hero.loadError')}</p> : (
        <div className={styles.categoryRow}>
          {isLoading ? Array.from({ length: 5 }, (_, index) => <div key={index} className={styles.categorySkeleton} />) : visibleCategories.map((category) => (
            <Link key={category.id} href={'/shop/' + encodeURIComponent(category.slug)} className={styles.category}>
              <span className={styles.categoryImage}>
                {category.image ? <Image src={category.image} alt="" fill sizes="80px" className="object-cover" /> : <span aria-hidden="true">{category.name.charAt(0)}</span>}
              </span>
              <span>{category.name}</span>
            </Link>
          ))}
        </div>
      )}
      <Link href="/shop" className={styles.allCategories}>{t('categories.viewFull')} <ArrowRight size={13} className="rtl-flip" /></Link>
    </section>
  );
}
