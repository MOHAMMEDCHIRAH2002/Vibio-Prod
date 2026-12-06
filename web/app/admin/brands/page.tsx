'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { brandsApi } from '@/lib/api';
export default function BrandsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const {
    data = [],
    isLoading,
    isError,
  } = useQuery({ queryKey: ['brands'], queryFn: brandsApi.list });
  const [id, setId] = useState<string>();
  const [name, setName] = useState('');
  const [arabic, setArabic] = useState('');
  const save = useMutation({
    mutationFn: () =>
      id
        ? brandsApi.update(id, { name, name_ar: arabic })
        : brandsApi.create({ name, name_ar: arabic }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      setName('');
      setArabic('');
      setId(undefined);
      toast.success(t('commerce.saved'));
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: brandsApi.delete,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brands'] }),
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <div className="admin-page">
      <section className="admin-panel space-y-5 p-6">
        <h1 className="font-heading text-3xl">{t('commerce.brands')}</h1>
        <p className="text-sm">{t('commerce.safeBrandDelete')}</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
          className="grid items-end gap-4 sm:grid-cols-3"
        >
          <label>
            {t('commerce.brand')} (FR)
            <input
              className="admin-input mt-2"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            {t('commerce.brand')} (AR)
            <input
              dir="rtl"
              className="admin-input mt-2"
              maxLength={120}
              value={arabic}
              onChange={(event) => setArabic(event.target.value)}
            />
          </label>
          <div className="flex gap-3">
            <button className="btn-gold" disabled={save.isPending}>
              {t('commerce.save')}
            </button>
            {id && (
              <button
                type="button"
                onClick={() => {
                  setId(undefined);
                  setName('');
                  setArabic('');
                }}
              >
                {t('commerce.cancel')}
              </button>
            )}
          </div>
        </form>
        {isLoading && <p>{t('common.loading')}</p>}
        {isError && <p role="alert">{t('commerce.loadError')}</p>}
        <div className="divide-y divide-[#e4decf]">
          {data.map((brand) => (
            <div
              key={brand.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span>
                {brand.name} {brand.name_ar && ` / ${brand.name_ar}`}
              </span>
              <div className="flex gap-4 text-sm">
                <button
                  onClick={() => {
                    setId(brand.id);
                    setName(brand.name);
                    setArabic(brand.name_ar || '');
                  }}
                >
                  {t('commerce.edit')}
                </button>
                <button
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(brand.id)}
                >
                  {t('commerce.delete')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
