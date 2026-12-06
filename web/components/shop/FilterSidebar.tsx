'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Category } from '@/types';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import styles from './CatalogueFilters.module.css';
import type { Brand } from '@/lib/commerce';
import { localizedText } from '@/lib/i18n/localized';

interface FilterSidebarProps {
  brands?: Brand[];
  selectedBrands?: string[];
  onBrandsChange?: (ids: string[]) => void;
  open: boolean;
  onClose: () => void;
  categories: Category[];
  currentCategory?: string;
  onCategoryChange: (cat: string | undefined) => void;
  minPrice?: number;
  maxPrice?: number;
  onPriceChange: (min: number | undefined, max: number | undefined) => void;
  inline?: boolean;
  onClear?: () => void;
}

export default function FilterSidebar({ open, onClose, categories, currentCategory, onCategoryChange, minPrice, maxPrice, onPriceChange, inline = false, onClear, brands = [], selectedBrands = [], onBrandsChange }: FilterSidebarProps) {
  const { t, i18n } = useTranslation();
  const visibleCategories = categoriesWithProducts(categories).flatMap(category => [category, ...(category.children ?? [])]);
  const bands = [{ min: 0, max: 100 }, { min: 100, max: 200 }, { min: 200, max: 300 }, { min: 300, max: undefined }];
  const fields = (
    <div className={styles.fields}>
      <fieldset>
        <legend>{t('catalogueDesign.categories')}</legend>
        <label className={styles.option}>
          <input type="checkbox" checked={!currentCategory} onChange={() => onCategoryChange(undefined)} />
          <span>{t('shop.allProducts')}</span>
        </label>
        {visibleCategories.map(category => (
          <label key={category.id} className={styles.option}>
            <input type="checkbox" checked={currentCategory === category.slug} onChange={() => onCategoryChange(currentCategory === category.slug ? undefined : category.slug)} />
            <span>{category.name} {category._count?.products !== undefined && <small>({category._count.products})</small>}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('catalogueDesign.price')}</legend>
        {bands.map(band => (
          <label key={band.min} className={styles.option}>
            <input type="radio" name={inline ? 'sidebar-price' : 'drawer-price'} checked={minPrice === band.min && maxPrice === band.max} onChange={() => onPriceChange(band.min, band.max)} />
            <span className="ltr-nums">{band.max ? `${band.min} – ${band.max} DH` : '300 DH +'}</span>
          </label>
        ))}
        <div className={styles.priceInputs}>
          <label>{t('shop.minMad')}<input type="number" min="0" value={minPrice ?? ''} placeholder="0" onChange={event => onPriceChange(event.target.value === '' ? undefined : Number(event.target.value), maxPrice)} /></label>
          <label>{t('shop.maxMad')}<input type="number" min="0" value={maxPrice ?? ''} placeholder="9999" onChange={event => onPriceChange(minPrice, event.target.value === '' ? undefined : Number(event.target.value))} /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('catalogueDesign.brands')}</legend>
        {brands.map(brand => <label key={brand.id} className={styles.option}><input type="checkbox" checked={selectedBrands.includes(brand.id)} onChange={event => onBrandsChange?.(event.target.checked ? [...selectedBrands, brand.id] : selectedBrands.filter(id => id !== brand.id))} /><span>{localizedText(brand.name, brand.name_ar, i18n.language)}</span></label>)}
      </fieldset>
      <button type="button" className={styles.clear} onClick={() => { if (onClear) onClear(); else { onCategoryChange(undefined); onPriceChange(undefined, undefined); } }}>{t('shop.clearFilters')}</button>
    </div>
  );
  if (inline) return <aside className={styles.sidebar} aria-label={t('shop.filters')}>{fields}</aside>;
  return (
    <Dialog.Root open={open} onOpenChange={value => { if (!value) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.drawer} dir={i18n.dir()} aria-describedby={undefined}>
          <div className={styles.drawerHeader}>
            <Dialog.Title>{t('shop.filters')}</Dialog.Title>
            <Dialog.Close className={styles.close} aria-label={t('catalogueDesign.closeFilters')}><X size={20} /></Dialog.Close>
          </div>
          {fields}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
