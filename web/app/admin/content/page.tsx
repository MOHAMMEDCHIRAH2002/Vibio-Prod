'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { HomepageContent, HomepageSection } from '@/lib/homepageContent';
import {
  fetchHomepageContent,
  homepageContentKey,
} from '@/hooks/useHomepageContent';

function ContentEditor({ initial }: { initial: HomepageContent }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const update = (
    key: keyof HomepageContent,
    value: Partial<HomepageSection>,
  ) =>
    setDraft((current) => ({
      ...current,
      [key]: { ...current[key], ...value },
    }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.put('/admin/content/homepage', draft);
      qc.setQueryData(homepageContentKey, draft);
      qc.setQueryData(['admin-homepage-content'], draft);
      await qc.invalidateQueries({ queryKey: homepageContentKey });
      toast.success(t('homepageAdmin.saved'));
    } catch (error: any) {
      const message = error.response?.data?.message || error.message;
      toast.error(
        Array.isArray(message)
          ? message.join(', ')
          : message || t('homepageAdmin.failed'),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className="space-y-6">
      <p className="text-sm text-stone-600">{t('homepageAdmin.help')}</p>
      {(['announcement', 'selections', 'rituals'] as const).map((key) => {
        const section = draft[key];
        return (
          <section key={key} className="admin-panel space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-xl">
                {t(`homepageAdmin.${key}`)}
              </h2>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={section.enabled}
                  onChange={(e) => update(key, { enabled: e.target.checked })}
                />
                {t('homepageAdmin.enabled')}
              </label>
            </div>
            {key !== 'announcement' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    'title',
                    'title_ar',
                    ...(key === 'selections'
                      ? ['subtitle', 'subtitle_ar']
                      : []),
                  ] as const
                ).map((field) => (
                  <label key={field} className="text-sm">
                    {t(`homepageAdmin.${field}`)}
                    <input
                      className="admin-input mt-1 w-full"
                      dir={field.endsWith('_ar') ? 'rtl' : undefined}
                      maxLength={field.startsWith('subtitle') ? 500 : 180}
                      value={
                        (section[field as keyof HomepageSection] as string) ||
                        ''
                      }
                      onChange={(e) => update(key, { [field]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {key !== 'announcement' && <Link href={key === 'rituals' ? '/admin/rituels' : '/admin/selections'} className="text-sm font-medium underline">{t('curations.manage')}</Link>}
              {(key === 'announcement' ? section.items : []).map((item, index) => (
                <fieldset
                  key={index}
                  className="min-w-0 space-y-3 rounded-xl border border-stone-200 p-4"
                >
                  <legend className="px-1 text-sm font-medium">
                    {t('homepageAdmin.item')} {index + 1}
                  </legend>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        update(key, {
                          items: section.items.map((other, i) =>
                            i === index
                              ? { ...other, enabled: e.target.checked }
                              : other,
                          ),
                        })
                      }
                    />
                    {t('homepageAdmin.enabled')}
                  </label>
                  {(
                    [
                      'title',
                      'title_ar',
                      'href',
                      ...(key === 'announcement' ? [] : ['image']),
                    ] as const
                  ).map((field) => (
                    <label key={field} className="block text-sm">
                      {t(`homepageAdmin.${field}`)}
                      <input
                        className="admin-input mt-1 w-full"
                        dir={
                          field === 'title_ar'
                            ? 'rtl'
                            : field === 'href' || field === 'image'
                              ? 'ltr'
                              : undefined
                        }
                        maxLength={
                          field === 'image'
                            ? 2000
                            : field === 'href'
                              ? 500
                              : 180
                        }
                        value={
                          (item[field as keyof typeof item] as string) || ''
                        }
                        onChange={(e) =>
                          update(key, {
                            items: section.items.map((other, i) =>
                              i === index
                                ? { ...other, [field]: e.target.value }
                                : other,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          </section>
        );
      })}
      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D33] px-6 py-3 text-white disabled:opacity-50"
      >
        <Save size={17} />
        {saving ? t('common.loading') : t('homepageAdmin.save')}
      </button>
    </form>
  );
}

export default function AdminContentPage() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin-homepage-content'],
    queryFn: fetchHomepageContent,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return (
    <div className="admin-page space-y-5">
      <h1 className="font-heading text-3xl">{t('homepageAdmin.heading')}</h1>
      <Link href="/admin/content/texts" className="inline-flex text-sm font-semibold text-[#1F4D33] underline">{t('siteContentAdmin.heading')}</Link>
      {query.isPending ? (
        <p>{t('common.loading')}</p>
      ) : query.isError ? (
        <div role="alert">
          <p>{t('homepageAdmin.failed')}</p>
          <button onClick={() => query.refetch()} className="underline">
            {t('homepageAdmin.retry')}
          </button>
        </div>
      ) : (
        <ContentEditor initial={query.data} />
      )}
    </div>
  );
}
