'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { brandsApi, productsApi } from '@/lib/api';
import { localizedText } from '@/lib/i18n/localized';

export interface ProductCommerceForm {
  brandId: string;
  origin: string;
  origin_ar: string;
  characteristics: string;
  characteristics_ar: string;
  usageInstructions: string;
  usageInstructions_ar: string;
  relatedProductIds: string[];
}
export const emptyProductCommerce: ProductCommerceForm = {
  brandId: '',
  origin: '',
  origin_ar: '',
  characteristics: '',
  characteristics_ar: '',
  usageInstructions: '',
  usageInstructions_ar: '',
  relatedProductIds: [],
};
export default function ProductCommerceFields({
  value,
  onChange,
  productId,
}: {
  value: ProductCommerceForm;
  onChange: (key: string, value: string | string[]) => void;
  productId?: string;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: brandsApi.list,
  });
  const { data, isError } = useQuery({
    queryKey: ['admin-related-products', search],
    queryFn: () => productsApi.list({ admin: true, search, limit: 50 }),
  });
  return (
    <section className="admin-panel space-y-4 p-6">
      <h2 className="font-heading text-2xl">
        {t('commerce.productInformation')}
      </h2>
      <label className="block text-sm">
        {t('commerce.brand')}
        <select
          className="admin-input mt-2"
          value={value.brandId}
          onChange={(event) => onChange('brandId', event.target.value)}
        >
          <option value="">{t('commerce.noBrand')}</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {localizedText(brand.name, brand.name_ar, i18n.language)}
            </option>
          ))}
        </select>
      </label>
      {(['origin', 'characteristics', 'usageInstructions'] as const).map(
        (key) => (
          <div key={key} className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              {t(`commerce.${key}`)} (FR)
              <textarea
                className="admin-input mt-2"
                rows={key === 'origin' ? 1 : 4}
                value={value[key]}
                onChange={(event) => onChange(key, event.target.value)}
              />
            </label>
            <label className="block text-sm">
              {t(`commerce.${key}`)} (AR)
              <textarea
                dir="rtl"
                className="admin-input mt-2"
                rows={key === 'origin' ? 1 : 4}
                value={value[`${key}_ar`]}
                onChange={(event) => onChange(`${key}_ar`, event.target.value)}
              />
            </label>
          </div>
        ),
      )}
      <fieldset>
        <legend className="text-sm">{t('commerce.related')}</legend>
        <input
          type="search"
          className="admin-input my-3"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
        />
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {data?.products
            .filter((product) => product.id !== productId)
            .map((product) => (
              <label
                key={product.id}
                className="flex items-center gap-3 text-sm"
              >
                <input
                  type="checkbox"
                  checked={value.relatedProductIds.includes(product.id)}
                  onChange={(event) =>
                    onChange(
                      'relatedProductIds',
                      event.target.checked
                        ? [...value.relatedProductIds, product.id]
                        : value.relatedProductIds.filter(
                            (id) => id !== product.id,
                          ),
                    )
                  }
                />
                {product.name}
              </label>
            ))}
        </div>
        {isError && <p role="alert">{t('commerce.loadError')}</p>}
        <p className="mt-3 text-xs">
          {t('commerce.selected', { count: value.relatedProductIds.length })}
        </p>
        {!!value.relatedProductIds.length && (
          <button
            type="button"
            className="mt-2 text-xs underline"
            onClick={() => onChange('relatedProductIds', [])}
          >
            {t('shop.clearFilters')}
          </button>
        )}
      </fieldset>
    </section>
  );
}
