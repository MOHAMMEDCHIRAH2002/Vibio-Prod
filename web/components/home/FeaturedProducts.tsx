'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { localizeApiData } from '@/lib/i18n/localized';
import type { Product } from '@/types';
import ProductCard from '@/components/shop/ProductCard';
import styles from './FeaturedProducts.module.css';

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
  const trackRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const updateEdges = () => {
    const el = trackRef.current;
    if (!el) return;
    const offset = Math.abs(el.scrollLeft);
    setEdges({ start: offset < 4, end: el.scrollWidth - el.clientWidth - offset < 4 });
  };
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    updateEdges();
    return () => observer.disconnect();
  }, [products, isLoading, i18n.resolvedLanguage]);
  const slide = (direction: number) => {
    const el = trackRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * (i18n.dir() === 'rtl' ? -1 : 1) * el.clientWidth, behavior: reduce ? 'instant' : 'smooth' });
  };
  if (!isLoading && !isError && !products?.length) return null;
  return (
    <section className={`home-favorites ${styles.section}`} aria-labelledby="favorites-title">
      <div className={styles.header}>
        <div>
          <h2 id="favorites-title" className={styles.title}>{t('homeDesign.favorites')}</h2>
          <div className={styles.intro}><p>{t('featured.title')}</p><p>{t('featured.description')}</p></div>
        </div>
        <div className={styles.controls}>
          <button type="button" onClick={() => slide(-1)} disabled={edges.start} aria-label={t('hero.previousProduct')} aria-controls="favorite-products"><ChevronLeft size={19} className="rtl-flip" /></button>
          <button type="button" onClick={() => slide(1)} disabled={edges.end} aria-label={t('hero.nextProduct')} aria-controls="favorite-products"><ChevronRight size={19} className="rtl-flip" /></button>
        </div>
      </div>
      {isError ? <p role="status">{t('hero.loadError')}</p> : (
        <div id="favorite-products" ref={trackRef} onScroll={updateEdges} className={styles.track}>
          {isLoading ? Array.from({ length: 4 }, (_, i) => <div className={styles.skeleton} key={i} />) : products?.slice(0, 4).map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} presentation="catalogue" />
          ))}
        </div>
      )}
      <Link href="/shop" className={styles.browse}>{t('featured.browseAll')} <ArrowRight size={16} className="rtl-flip" /></Link>
    </section>
  );
}
