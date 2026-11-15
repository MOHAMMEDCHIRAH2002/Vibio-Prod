'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { usePublicCategories } from '@/hooks/usePublicCategories';
import { localizeApiData } from '@/lib/i18n/localized';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import type { Category } from '@/types';
import { ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';

export default function HeroSection() {
  const { t, i18n } = useTranslation();
  const {
    data: categories,
    isLoading: categoriesLoading,
    isError: categoriesError,
  } = usePublicCategories();
  // const {
  //   data: productsData,
  //   isLoading: productsLoading,
  //   isError: productsError,
  // } = useQuery({
  //   queryKey: ['hero-products'],
  //   queryFn: productsApi.hero,
  //   staleTime: 60_000,
  //   select: (data) => localizeApiData(data, i18n.resolvedLanguage),
  // });
  const [slideIndex, setSlideIndex] = useState(0);
  const [activeCat, setActiveCat] = useState('');

  // const dynamicCarouselProducts = useMemo(() => {
  //   const products = productsData?.products || [];

  //   return products
  //     .filter((item) => item.images?.[0])
  //     .slice(0, 3)
  //     .map((item, index: number) => ({
  //       id: item.id,
  //       tags: item.comparePrice
  //         ? [t('hero.tags.sale')]
  //         : item.isFeatured
  //           ? [t('hero.tags.featured')]
  //           : index === 0
  //             ? [t('hero.tags.selection')]
  //             : [],
  //       name: item.name,
  //       subtitle:
  //         item.shortDesc?.trim() ||
  //         item.description?.split(/[.!?]/)[0]?.trim() ||
  //         t('hero.productSelection'),
  //       price: `${Number(item.basePrice || item.variants?.[0]?.price || 0).toFixed(2)} MAD`,
  //       oldPrice: item.comparePrice
  //         ? `${Number(item.comparePrice).toFixed(2)} MAD`
  //         : null,
  //       image: item.images[0],
  //       href: `/products/${encodeURIComponent(item.slug)}`,
  //     }));
  // }, [productsData, t]);

  // const categoryData = useMemo(() => {
  //   const products = productsData?.products || [];
  //   const allCategories = categoriesWithProducts(categories ?? []);
  //   const flattenCategories = (items: Category[]): Category[] =>
  //     items.flatMap((item) => [
  //       item,
  //       ...flattenCategories(item.children ?? []),
  //     ]);

  //   return flattenCategories(allCategories)
  //     .map((item) => {
  //       const categoryProducts = products.filter(
  //         (product) => product.categoryId === item.id,
  //       );
  //       const priceProduct = categoryProducts[0];
  //       const representative = categoryProducts.find(
  //         (product) => product.images?.[0],
  //       );
  //       const images = [item.image, representative?.images?.[0]]
  //         .filter((image): image is string => Boolean(image))
  //         .filter((image, index, values) => values.indexOf(image) === index)
  //         .slice(0, 2);

  //       return {
  //         id: item.id,
  //         label: item.name,
  //         tag:
  //           item.description?.split(/[.!?]/)[0]?.trim() ||
  //           priceProduct?.name ||
  //           '',
  //         name: item.name,
  //         price: priceProduct
  //           ? `${Number(priceProduct.basePrice || priceProduct.variants?.[0]?.price || 0).toFixed(2)} MAD`
  //           : '',
  //         images,
  //         href: `/shop/${encodeURIComponent(item.slug)}`,
  //       };
  //     })
  //     .filter((item) => item.images.length > 0)
  //     .slice(0, 3);
  // }, [categories, productsData]);

  // const carouselItems = dynamicCarouselProducts;
  // const product = carouselItems.length
  //   ? carouselItems[slideIndex % carouselItems.length]
  //   : undefined;
  // const category =
  //   categoryData.find((item) => item.id === activeCat) ?? categoryData[0];

  // useEffect(() => {
  //   if (
  //     categoryData.length &&
  //     !categoryData.some((item) => item.id === activeCat)
  //   ) {
  //     setActiveCat(categoryData[0].id);
  //   }
  // }, [activeCat, categoryData]);

  // const prev = () =>
  //   setSlideIndex((i) => (i - 1 + carouselItems.length) % carouselItems.length);
  // const next = () => setSlideIndex((i) => (i + 1) % carouselItems.length);

  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-editorial">
        <Image
          src="/HeroStatic.png"
          alt={t('hero.signatureReserve')}
          fill
          priority
          sizes="100vw"
          className="home-hero-image"
        />
        <div className="home-container">
          <div className="home-hero-copy">
            <p className="home-eyebrow">{t('hero.eyebrow')}</p>
            <h1 id="home-hero-title">
              {t('hero.titleSimpleA')} <em>{t('hero.titleSimpleAccent')}</em>{' '}
              {t('hero.titleSimpleB')}
            </h1>
            <p>{t('hero.description')}</p>
            <Link href="/shop" className="home-button">
              {t('common.shopNow')}{' '}
              <ArrowUpRight size={17} className="rtl-flip" />
            </Link>
            <span className="home-hero-note">{t('hero.microcopy')}</span>
          </div>
        </div>
      </div>
      {/* <div className="home-hero-selection home-container">
        <div className="home-live-product" aria-live="polite">
          {productsLoading ? (
            <div className="skeleton h-16 w-full rounded-xl" />
          ) : product ? (
            <>
              <Link href={product.href} className="home-live-image">
                <Image
                  src={product.image}
                  alt={product.name}
                  fill
                  sizes="72px"
                  className="object-cover"
                />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="home-eyebrow">
                  {product.tags.join(' · ') || t('hero.productSelection')}
                </p>
                <Link href={product.href} className="home-live-title">
                  {product.name}
                </Link>
                <p className="home-live-subtitle">{product.subtitle}</p>
                <span className="ltr-nums">{product.price}</span>
                {product.oldPrice && (
                  <del className="ms-2 text-xs opacity-60 ltr-nums">
                    {product.oldPrice}
                  </del>
                )}
              </div>
              <div className="flex gap-1">
                <button
                  onClick={prev}
                  aria-label={t('hero.previousProduct')}
                  className="home-round-button"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={next}
                  aria-label={t('hero.nextProduct')}
                  className="home-round-button"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <p>{t(productsError ? 'hero.loadError' : 'hero.emptyProducts')}</p>
          )}
        </div>
        <div className="home-live-categories">
          <div
            className="home-category-tabs"
            role="group"
            aria-label={t('categories.collection')}
          >
            {categoryData.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCat(cat.id)}
                aria-pressed={category?.id === cat.id}
              >
                {cat.label}
              </button>
            ))}
          </div>
          {categoriesLoading ? (
            <div className="skeleton h-12 rounded-xl" />
          ) : category ? (
            <Link href={category.href} className="home-live-category">
              <div className="flex-1">
                <span className="home-live-title">{category.name}</span>
                <p className="home-live-subtitle">{category.tag}</p>
                <span className="ltr-nums">{category.price}</span>
              </div>
              {category.images.map((img) => (
                <span className="home-category-image" key={img}>
                  <Image
                    src={img}
                    alt={category.name}
                    fill
                    sizes="52px"
                    className="object-cover"
                  />
                </span>
              ))}
              <ArrowUpRight size={18} />
            </Link>
          ) : (
            <p>
              {t(categoriesError ? 'hero.loadError' : 'hero.emptyCategories')}
            </p>
          )}
        </div>
      </div> */}
    </section>
  );
}
