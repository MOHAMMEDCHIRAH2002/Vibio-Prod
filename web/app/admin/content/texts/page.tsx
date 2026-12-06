'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import {
  siteContentKey,
  type SiteContent,
  type SiteContentChange,
  type SiteContentEntry,
} from '@/lib/siteContent';

type Document = SiteContent & { entries: SiteContentEntry[] };
const adminKey = ['admin-site-content'];
const groupOf = (key: string) =>
  key.startsWith('legal.')
    ? key.split('.').slice(0, 2).join('.')
    : key.split('.')[0];

function Editor({ document }: { document: Document }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, SiteContentChange>>({});
  const [group, setGroup] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [conflict, setConflict] = useState(false);
  const changes = Object.values(draft);
  const groups = useMemo(
    () =>
      Array.from(
        new Set(document.entries.map((entry) => groupOf(entry.key))),
      ).sort(),
    [document.entries],
  );
  const label = (key: string) =>
    t(`siteContentAdmin.groups.${key.replaceAll('.', '_')}`, {
      defaultValue: key,
    });
  const filtered = document.entries.filter(
    (entry) =>
      (!group || groupOf(entry.key) === group) &&
      `${entry.key} ${entry.fr} ${entry.ar}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 16));
  const currentPage = Math.min(page, pages - 1);
  const effective = (entry: SiteContentEntry, lang: 'fr' | 'ar') => {
    const value = draft[entry.key]?.[lang];
    return value === null
      ? entry[lang]
      : (value ?? document.translations[lang][entry.key] ?? entry[lang]);
  };
  const change = (
    entry: SiteContentEntry,
    lang: 'fr' | 'ar',
    value: string | null,
  ) =>
    setDraft((previous) => {
      const next = { ...previous };
      const item = { ...next[entry.key], key: entry.key };
      const original = document.translations[lang][entry.key];
      if (
        (value === null && original === undefined) ||
        value === (original ?? entry[lang])
      )
        delete item[lang];
      else item[lang] = value;
      if (item.fr === undefined && item.ar === undefined)
        delete next[entry.key];
      else next[entry.key] = item;
      return next;
    });
  useEffect(() => {
    if (!changes.length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes.length]);
  const failure = (error: any) => {
    const message = error.response?.data?.message || error.message;
    toast.error(
      Array.isArray(message)
        ? message.join(', ')
        : message || t('siteContentAdmin.failed'),
    );
  };
  const upload = async (entry: SiteContentEntry, file?: File) => {
    if (!file) return;
    if (
      file.size > 10 * 1024 * 1024 ||
      ![
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/avif',
        'image/gif',
      ].includes(file.type)
    ) {
      toast.error(t('curations.imageError'));
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append('file', file);
      const result = await api.post<unknown, string>('/upload', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });
      change(entry, 'fr', result);
    } catch (error) {
      failure(error);
    } finally {
      setUploading(false);
    }
  };
  const publish = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await api.put<unknown, SiteContent>(
        '/admin/content/site',
        { revision: document.revision, changes },
        { skipLocalization: true } as any,
      );
      qc.setQueryData(adminKey, { ...document, ...result });
      qc.setQueryData(siteContentKey, result);
      setDraft({});
      setConflict(false);
      toast.success(t('siteContentAdmin.saved'));
      try {
        const response = await fetch('/api/content/revalidate', {
          method: 'POST',
        });
        if (!response.ok) toast.warning(t('siteContentAdmin.cacheWarning'));
      } catch {
        toast.warning(t('siteContentAdmin.cacheWarning'));
      }
    } catch (error: any) {
      if (error.response?.status === 409) setConflict(true);
      failure(error);
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={publish} className="space-y-5">
      <div className="admin-panel space-y-3 p-5">
        <p className="text-sm text-stone-600">{t('siteContentAdmin.help')}</p>
        <div className="flex flex-wrap gap-3 text-sm text-[#1F4D33] underline">
          {[
            'content',
            'selections',
            'rituels',
            'products',
            'categories',
            'blog',
            'commerce',
          ].map((path) => (
            <Link key={path} href={`/admin/${path}`}>
              {t(`siteContentAdmin.managers.${path}`)}
            </Link>
          ))}
        </div>
      </div>
      <div className="sticky top-2 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3 shadow-sm">
        <input
          aria-label={t('siteContentAdmin.search')}
          placeholder={t('siteContentAdmin.search')}
          className="admin-input min-w-0 flex-1"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label={t('siteContentAdmin.section')}
          className="admin-input max-w-full"
          value={group}
          onChange={(event) => {
            setGroup(event.target.value);
            setPage(0);
          }}
        >
          <option value="">{t('siteContentAdmin.all')}</option>
          {groups.map((key) => (
            <option key={key} value={key}>
              {label(key)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-lg bg-[#1F4D33] px-5 py-2.5 text-sm text-white disabled:opacity-50"
          disabled={
            !changes.length ||
            changes.length > 100 ||
            saving ||
            uploading ||
            conflict
          }
        >
          {saving
            ? t('siteContentAdmin.saving')
            : t('siteContentAdmin.publish', { count: changes.length })}
        </button>
      </div>
      {changes.length > 100 && (
        <p role="alert" className="text-sm text-red-700">
          {t('siteContentAdmin.limit')}
        </p>
      )}
      {conflict && (
        <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm">
          <p>{t('siteContentAdmin.conflict')}</p>
          <button
            type="button"
            className="mt-2 underline"
            onClick={() => {
              setDraft({});
              setConflict(false);
              void qc.invalidateQueries({ queryKey: adminKey });
            }}
          >
            {t('siteContentAdmin.reload')}
          </button>
        </div>
      )}
      <fieldset disabled={saving || uploading} className="min-w-0 space-y-4">
        {filtered
          .slice(currentPage * 16, (currentPage + 1) * 16)
          .map((entry) => (
            <section
              key={entry.key}
              className="admin-panel space-y-3 p-4 sm:p-5"
            >
              <h2 className="break-all text-sm font-semibold text-[#1F4D33]">
                {label(groupOf(entry.key))}{' '}
                <span className="font-normal text-stone-500">
                  / {entry.key}
                </span>
              </h2>
              {entry.shared && (
                <p className="text-xs text-stone-500">
                  {t('siteContentAdmin.shared')}
                </p>
              )}
              {!!entry.fr.match(/\{\{[^{}]+\}\}/g) && (
                <p className="text-xs text-amber-800">
                  {t('siteContentAdmin.variables')}{' '}
                  {entry.fr.match(/\{\{[^{}]+\}\}/g)?.join(', ')}
                </p>
              )}
              <div
                className={`grid min-w-0 gap-4 ${entry.shared ? '' : 'lg:grid-cols-2'}`}
              >
                {(['fr', 'ar'] as const)
                  .filter((lang) => !entry.shared || lang === 'fr')
                  .map((lang) => (
                    <div key={lang} className="min-w-0 space-y-2">
                      <label
                        className="block text-xs font-semibold"
                        htmlFor={`${entry.key}-${lang}`}
                      >
                        {entry.shared
                          ? t('siteContentAdmin.value')
                          : lang === 'fr'
                            ? 'Français'
                            : 'العربية'}
                      </label>
                      {entry.kind === 'closed' ? (
                        <select
                          id={`${entry.key}-${lang}`}
                          className="admin-input w-full"
                          value={effective(entry, lang)}
                          onChange={(event) =>
                            change(entry, lang, event.target.value)
                          }
                        >
                          <option value="false">
                            {t('siteContentAdmin.open')}
                          </option>
                          <option value="true">
                            {t('siteContentAdmin.closed')}
                          </option>
                        </select>
                      ) : entry.kind ? (
                        <input
                          id={`${entry.key}-${lang}`}
                          className="admin-input w-full"
                          type={
                            entry.kind === 'time'
                              ? 'time'
                              : entry.kind === 'email'
                                ? 'email'
                                : 'text'
                          }
                          maxLength={20000}
                          value={effective(entry, lang)}
                          onChange={(event) =>
                            change(entry, lang, event.target.value)
                          }
                        />
                      ) : (
                        <textarea
                          id={`${entry.key}-${lang}`}
                          dir={lang === 'ar' ? 'rtl' : 'ltr'}
                          className="admin-input w-full resize-y"
                          rows={Math.min(
                            8,
                            Math.max(
                              2,
                              Math.ceil(effective(entry, lang).length / 100),
                            ),
                          )}
                          maxLength={20000}
                          value={effective(entry, lang)}
                          onChange={(event) =>
                            change(entry, lang, event.target.value)
                          }
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => change(entry, lang, null)}
                        className="text-xs text-stone-500 underline"
                      >
                        {t('siteContentAdmin.restore')}
                      </button>
                      {entry.kind === 'image' && (
                        <div className="flex flex-wrap items-center gap-3">
                          {/^(\/(?!\/)|https?:\/\/)/.test(
                            effective(entry, lang),
                          ) && (
                            <Image
                              src={effective(entry, lang)}
                              alt=""
                              width={160}
                              height={80}
                              unoptimized
                              className="h-20 max-w-40 rounded-lg object-contain"
                            />
                          )}
                          <label className="cursor-pointer text-xs underline">
                            {t('siteContentAdmin.upload')}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                              className="sr-only"
                              onChange={(event) =>
                                void upload(entry, event.target.files?.[0])
                              }
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </section>
          ))}
      </fieldset>
      {!filtered.length && (
        <p className="text-sm">{t('siteContentAdmin.empty')}</p>
      )}
      <div className="flex items-center justify-center gap-4 text-sm">
        <button
          type="button"
          disabled={currentPage === 0}
          className="disabled:opacity-40"
          onClick={() => setPage(currentPage - 1)}
        >
          {t('siteContentAdmin.previous')}
        </button>
        <span>
          {currentPage + 1} / {pages}
        </span>
        <button
          type="button"
          disabled={currentPage + 1 >= pages}
          className="disabled:opacity-40"
          onClick={() => setPage(currentPage + 1)}
        >
          {t('siteContentAdmin.next')}
        </button>
      </div>
    </form>
  );
}

export default function SiteContentPage() {
  const { t } = useTranslation();
  const query = useQuery<Document>({
    queryKey: adminKey,
    queryFn: () =>
      api.get<unknown, Document>('/admin/content/site', {
        skipLocalization: true,
      } as any),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  return (
    <div className="admin-page space-y-6">
      <h1 className="font-heading text-3xl">{t('siteContentAdmin.heading')}</h1>
      {query.isLoading ? (
        <p>{t('common.loading')}</p>
      ) : query.data ? (
        <Editor document={query.data} />
      ) : (
        <div role="alert">
          <p>{t('siteContentAdmin.failed')}</p>
          <button onClick={() => void query.refetch()} className="underline">
            {t('siteContentAdmin.reload')}
          </button>
        </div>
      )}
    </div>
  );
}
