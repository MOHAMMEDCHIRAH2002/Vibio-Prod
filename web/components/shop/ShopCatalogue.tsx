'use client';

import { usePublicCategories } from '@/hooks/usePublicCategories';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Grid3X3,
  LayoutList,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import Image from '@/components/common/OptimizedImage';
import { productsApi, brandsApi } from '@/lib/api';
import { localizedText } from '@/lib/i18n/localized';
import ProductGrid from '@/components/shop/ProductGrid';
import FilterSidebar from '@/components/shop/FilterSidebar';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import type { Category } from '@/types';
import type { CuratedGroup, CurationKind } from '@/lib/curations';
import styles from '@/app/(storefront)/shop/ShopPage.module.css';

export default function ShopCatalogue({
  category: routeCategory,
  group,
  groupKind,
}: {
  category?: Category;
  group?: CuratedGroup;
  groupKind?: CurationKind;
}) {
  const { t, i18n } = useTranslation();
  const sortOptions = [
    ...(group ? [{ value: 'manual', label: t('curations.recommended') }] : []),
    { value: 'popularity', label: t('commerce.popularity') },
    { value: 'newest', label: t('shop.sortNewest') },
    { value: 'price-asc', label: t('shop.sortPriceAsc') },
    { value: 'price-desc', label: t('shop.sortPriceDesc') },
    { value: 'name', label: t('shop.sortName') },
  ];
  const router = useRouter();
  const searchParams = useSearchParams();

  const [filterOpen, setFilterOpen] = useState(false);
  const [gridCols, setGridCols] = useState<4 | 3>(4);
  const showFilters = !routeCategory && !group;

  const category =
    routeCategory?.slug ||
    (showFilters ? searchParams.get('category') || undefined : undefined);
  const basePath = group
    ? `/${groupKind}/${encodeURIComponent(group.slug)}`
    : routeCategory
      ? `/shop/${encodeURIComponent(routeCategory.slug)}`
      : '/shop';
  const brandIds = showFilters
    ? searchParams.get('brands')?.split(',').filter(Boolean) || []
    : [];
  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: brandsApi.list,
    enabled: showFilters,
  });
  const search = showFilters
    ? searchParams.get('search') || undefined
    : undefined;
  const page = Number(searchParams.get('page') || 1);
  const sort = searchParams.get('sort') || (group ? 'manual' : 'newest');
  const minPrice =
    showFilters && searchParams.get('minPrice')
      ? Number(searchParams.get('minPrice'))
      : undefined;
  const maxPrice =
    showFilters && searchParams.get('maxPrice')
      ? Number(searchParams.get('maxPrice'))
      : undefined;

  const { data, isLoading, isError } = useQuery({
    queryKey: [
      'products',
      {
        category,
        groupKind,
        groupSlug: group?.slug,
        search,
        page,
        sort,
        minPrice,
        maxPrice,
        brands: brandIds.join(','),
      },
    ],
    queryFn: () =>
      productsApi.list({
        groupKind,
        groupSlug: group?.slug,
        category,
        brands: brandIds.join(',') || undefined,
        search,
        page,
        limit: 12,
        sort,
        minPrice,
        maxPrice,
      }),
  });

  const { data: categoriesData } = usePublicCategories();

  const products = (data as any)?.products || [];
  const total = (data as any)?.total || 0;
  const pages = (data as any)?.pages || 1;
  const categories = categoriesWithProducts(
    ((categoriesData as any) || []) as Category[],
  );

  const selectedCategoryName = useMemo(() => {
    if (routeCategory)
      return localizedText(
        routeCategory.name,
        routeCategory.name_ar,
        i18n.resolvedLanguage,
      );
    if (!category) return undefined;
    return (
      categories.find((item: any) => item.slug === category)?.name || category
    );
  }, [categories, category, routeCategory, i18n.resolvedLanguage]);

  const setParams = (
    updates: Record<string, string | undefined>,
    resetPage = true,
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!showFilters)
      ['category', 'brands', 'search', 'minPrice', 'maxPrice'].forEach((key) =>
        params.delete(key),
      );

    Object.entries(updates).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });

    if (resetPage) params.set('page', '1');

    const query = params.toString();
    router.push(query ? `${basePath}?${query}` : basePath);
  };

  const clearAllFilters = () => {
    router.push(basePath);
  };

  const changeCategory = (nextCategory: string | undefined) => {
    if (!routeCategory) return setParams({ category: nextCategory });
    const params = new URLSearchParams(searchParams.toString());
    params.delete('category');
    params.set('page', '1');
    const path = nextCategory
      ? `/shop/${encodeURIComponent(nextCategory)}`
      : '/shop';
    router.push(`${path}?${params}`);
  };

  const activeFilters = [
    brandIds.length > 0 && {
      key: 'brands',
      label: brandIds
        .map((id) => {
          const brand = brands.find((value) => value.id === id);
          return brand
            ? localizedText(brand.name, brand.name_ar, i18n.language)
            : id;
        })
        .join(', '),
      value: brandIds.join(','),
    },
    !routeCategory &&
      category && {
        key: 'category',
        label: selectedCategoryName || category,
        value: category,
      },
    search && {
      key: 'search',
      label: `"${search}"`,
      value: search,
    },
    minPrice !== undefined && {
      key: 'minPrice',
      label: t('shop.from', { price: minPrice }),
      value: String(minPrice),
    },
    maxPrice !== undefined && {
      key: 'maxPrice',
      label: t('shop.to', { price: maxPrice }),
      value: String(maxPrice),
    },
  ].filter(Boolean) as { key: string; label: string; value: string }[];

  const filterProps = {
    brands,
    selectedBrands: brandIds,
    onBrandsChange: (ids: string[]) =>
      setParams({ brands: ids.join(',') || undefined }),
    open: filterOpen,
    onClose: () => setFilterOpen(false),
    categories,
    currentCategory: category,
    onCategoryChange: changeCategory,
    minPrice,
    maxPrice,
    onPriceChange: (min: number | undefined, max: number | undefined) =>
      setParams({
        minPrice: min === undefined ? undefined : String(min),
        maxPrice: max === undefined ? undefined : String(max),
      }),
    onClear: clearAllFilters,
  };
  return (
    <div className={styles.page}>
      <section className={styles.banner} aria-labelledby="shop-title">
        <Image
          src={group?.image || routeCategory?.image || t('siteInfo.shopImage', { defaultValue: '/HeroStatic.png' })}
          unoptimized={!!group || (!routeCategory && /^https?:/.test(t('siteInfo.shopImage', { defaultValue: '' })))}
          alt=""
          fill
          sizes="100vw"
          className={styles.bannerImage}
          priority
        />
        <h1 id="shop-title">
          {group
            ? localizedText(group.title, group.title_ar, i18n.resolvedLanguage)
            : selectedCategoryName && routeCategory
              ? selectedCategoryName
              : t('catalogueDesign.shopTitle')}
        </h1>
        {!routeCategory && !group && <p>{t('catalogueDesign.shopSubtitle')}</p>}
        {group && (group.description || group.description_ar) && (
          <p className="line-clamp-2 max-w-2xl">
            {localizedText(
              group.description,
              group.description_ar,
              i18n.resolvedLanguage,
            )}
          </p>
        )}
        <span className={styles.accent} aria-hidden="true" />
      </section>
      <div
        className={`${styles.layout} ${showFilters ? '' : styles.catalogueOnly}`}
      >
        {showFilters && <FilterSidebar {...filterProps} inline />}
        <section
          className={styles.results}
          aria-label={t('shop.allProducts')}
          aria-busy={isLoading}
        >
          <div className={styles.toolbar}>
            {showFilters && (
              <div className={styles.search}>
                <Search size={15} aria-hidden="true" />
                <input
                  key={search || ''}
                  defaultValue={search || ''}
                  placeholder={t('search.placeholder')}
                  aria-label={t('search.placeholder')}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter')
                      setParams({
                        search: event.currentTarget.value.trim() || undefined,
                      });
                  }}
                />
              </div>
            )}
            <div className={styles.tools}>
              {showFilters && (
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  className={styles.mobileFilters}
                >
                  <SlidersHorizontal size={16} />
                  {t('shop.filters')}
                  {activeFilters.length > 0 && (
                    <span>({activeFilters.length})</span>
                  )}
                </button>
              )}
              <label className={styles.sort}>
                <span>{t('catalogueDesign.sort')}</span>
                <select
                  value={sort}
                  onChange={(event) => setParams({ sort: event.target.value })}
                >
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.views}>
                <button
                  type="button"
                  aria-label={t('shop.fourCols')}
                  aria-pressed={gridCols === 4}
                  onClick={() => setGridCols(4)}
                >
                  <Grid3X3 size={16} />
                </button>
                <button
                  type="button"
                  aria-label={t('shop.threeCols')}
                  aria-pressed={gridCols === 3}
                  onClick={() => setGridCols(3)}
                >
                  <LayoutList size={16} />
                </button>
              </div>
            </div>
          </div>
          <div className={styles.resultCount} role="status">
            <span>
              {selectedCategoryName || t('shop.allProducts')}{' '}
              {search ? ` - ${t('shop.for', { search })}` : ''}
            </span>
            <span>
              {isLoading
                ? t('common.loading')
                : t('shop.productsCount', { count: total })}
            </span>
          </div>
          {showFilters && !!activeFilters.length && (
            <div className={styles.chips}>
              {activeFilters.map((filter) => (
                <button
                  type="button"
                  key={filter.key}
                  onClick={() => setParams({ [filter.key]: undefined })}
                  aria-label={t('shop.removeFilter', { label: filter.label })}
                >
                  {filter.label}
                  <X size={12} />
                </button>
              ))}
              <button type="button" onClick={clearAllFilters}>
                {t('shop.clearFilters')}
              </button>
            </div>
          )}
          {isError ? (
            <p role="alert">{t('hero.loadError')}</p>
          ) : !isLoading && products.length === 0 ? (
            <div className={styles.empty}>
              <h2>{t('shop.noProducts')}</h2>
              {showFilters && <p>{t('shop.refineBrowse')}</p>}
              {showFilters && (
                <button type="button" onClick={clearAllFilters}>
                  {t('shop.allProducts')}
                </button>
              )}
            </div>
          ) : (
            <ProductGrid
              products={products}
              isLoading={isLoading}
              count={12}
              cols={gridCols}
              presentation="catalogue"
            />
          )}
          {pages > 1 && (
            <nav
              className={styles.pagination}
              aria-label={t('catalogueDesign.pagination')}
            >
              {Array.from({ length: pages }, (_, index) => index + 1).map(
                (pageNumber) => (
                  <button
                    type="button"
                    key={pageNumber}
                    onClick={() =>
                      setParams({ page: String(pageNumber) }, false)
                    }
                    aria-current={pageNumber === page ? 'page' : undefined}
                  >
                    {pageNumber}
                  </button>
                ),
              )}
            </nav>
          )}
        </section>
      </div>
      {showFilters && <FilterSidebar {...filterProps} />}
    </div>
  );
}
