'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowUp, ArrowDown, Edit, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { curationsApi, productsApi } from '@/lib/api';
import type {
  CuratedGroup,
  CurationInput,
  CurationKind,
} from '@/lib/curations';
import { localizedText } from '@/lib/i18n/localized';

const empty: CurationInput = {
  title: '',
  title_ar: '',
  slug: '',
  description: '',
  description_ar: '',
  image: '',
  isActive: false,
  productIds: [],
};
type SelectedProduct = {
  id: string;
  name: string;
  name_ar?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
};
function move<T>(items: T[], from: number, to: number) {
  const next = [...items];
  if (to < 0 || to >= next.length) return next;
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
function errorText(error: any) {
  return Array.isArray(error?.message)
    ? error.message.join(', ')
    : error?.message;
}

function CurationEditor({
  kind,
  initial,
  onClose,
  onSaved,
}: {
  kind: CurationKind;
  initial?: CuratedGroup;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState<CurationInput>(
    initial
      ? {
          title: initial.title,
          title_ar: initial.title_ar,
          slug: initial.slug,
          description: initial.description,
          description_ar: initial.description_ar,
          image: initial.image,
          isActive: !!initial.isActive,
          productIds: initial.products?.map((item) => item.productId) || [],
        }
      : { ...empty },
  );
  const [selected, setSelected] = useState<SelectedProduct[]>(
    initial?.products?.map((item) => item.product) || [],
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const catalog = useQuery({
    queryKey: ['curation-product-picker', debouncedSearch, page],
    queryFn: () =>
      productsApi.list({
        admin: true,
        search: debouncedSearch,
        page,
        limit: 20,
      }),
  });
  const text = (product: SelectedProduct) =>
    localizedText(product.name, product.name_ar, i18n.language);
  const updateProducts = (items: SelectedProduct[]) => {
    setSelected(items);
    setForm((current) => ({
      ...current,
      productIds: items.map((item) => item.id),
    }));
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (initial) await curationsApi.update(kind, initial.id, form);
      else await curationsApi.create(kind, form);
      await onSaved();
      toast.success(t('curations.saved'));
      onClose();
    } catch (error) {
      toast.error(errorText(error) || t('homepageAdmin.failed'));
    } finally {
      setSaving(false);
    }
  };
  const upload = async (file?: File) => {
    if (!file) return;
    if (
      !/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      toast.error(t('curations.imageError'));
      return;
    }
    setUploading(true);
    try {
      const image = await curationsApi.upload(file);
      setForm((current) => ({ ...current, image }));
    } catch (error) {
      toast.error(errorText(error) || t('homepageAdmin.failed'));
    } finally {
      setUploading(false);
    }
  };
  return (
    <form
      onSubmit={save}
      className="admin-panel space-y-5 p-4 sm:p-6"
      aria-label={t('curations.editor')}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-heading text-xl">
          {t(initial ? 'curations.edit' : 'curations.add')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={saving || uploading}
          aria-label={t('common.close')}
        >
          <X size={20} />
        </button>
      </div>
      <fieldset
        disabled={saving || uploading}
        className="space-y-5 disabled:opacity-70"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            ['title', 'title_ar', 'description', 'description_ar'] as const
          ).map((field) => (
            <label key={field} className="block text-sm">
              {t(`curations.${field}`)}
              {field.startsWith('description') ? (
                <textarea
                  className="admin-input mt-1 min-h-24 w-full"
                  dir={field.endsWith('_ar') ? 'rtl' : 'ltr'}
                  maxLength={10000}
                  value={form[field]}
                  onChange={(event) =>
                    setForm({ ...form, [field]: event.target.value })
                  }
                />
              ) : (
                <input
                  required={field === 'title'}
                  className="admin-input mt-1 w-full"
                  dir={field.endsWith('_ar') ? 'rtl' : 'ltr'}
                  maxLength={180}
                  value={form[field]}
                  onChange={(event) =>
                    setForm({ ...form, [field]: event.target.value })
                  }
                />
              )}
            </label>
          ))}
        </div>
        <label className="block text-sm">
          {t('curations.slug')}
          <input
            required
            dir="ltr"
            className="admin-input mt-1 w-full"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={180}
            placeholder="rituel-du-matin"
            value={form.slug}
            onChange={(event) => setForm({ ...form, slug: event.target.value })}
          />
          <span className="mt-1 block text-xs text-stone-500" dir="ltr">
            /{kind}/{form.slug}
          </span>
        </label>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <label className="text-sm">
            {t('curations.image')}
            <input
              className="admin-input mt-1 w-full"
              dir="ltr"
              maxLength={2000}
              value={form.image}
              onChange={(event) =>
                setForm({ ...form, image: event.target.value })
              }
            />
          </label>
          <label className="text-sm">
            {t('curations.upload')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              className="mt-2 block w-full text-sm"
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
        </div>
        {form.image && (
          <div
            className="relative h-28 overflow-hidden rounded-lg bg-stone-100"
            style={{
              backgroundImage: `url(${JSON.stringify(form.image)})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
            role="img"
            aria-label={form.title}
          />
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) =>
              setForm({ ...form, isActive: event.target.checked })
            }
          />
          {t('curations.active')}
        </label>
        <section className="space-y-3" aria-label={t('curations.products')}>
          <h3 className="font-medium">
            {t('curations.products')} ({selected.length})
          </h3>
          <p className="text-xs text-stone-500">{t('curations.productHelp')}</p>
          <ol className="max-h-80 space-y-2 overflow-y-auto">
            {selected.map((product, index) => (
              <li
                key={product.id}
                className="flex min-w-0 items-center gap-2 rounded-lg border border-stone-200 p-2 text-sm"
              >
                <span className="min-w-0 flex-1 break-words">
                  {index + 1}. {text(product)}
                  {(!product.isActive || product.deletedAt) && (
                    <span className="ms-2 text-xs text-amber-700">
                      {t('curations.unavailable')}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={`${t('curations.up')} ${text(product)}`}
                  onClick={() =>
                    updateProducts(move(selected, index, index - 1))
                  }
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  type="button"
                  disabled={index === selected.length - 1}
                  aria-label={`${t('curations.down')} ${text(product)}`}
                  onClick={() =>
                    updateProducts(move(selected, index, index + 1))
                  }
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  type="button"
                  aria-label={`${t('curations.remove')} ${text(product)}`}
                  onClick={() =>
                    updateProducts(
                      selected.filter((item) => item.id !== product.id),
                    )
                  }
                >
                  <X size={18} />
                </button>
              </li>
            ))}
          </ol>
          <label className="block text-sm">
            {t('curations.search')}
            <input
              type="search"
              className="admin-input mt-1 w-full"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {catalog.isPending ? (
            <p>{t('common.loading')}</p>
          ) : catalog.isError ? (
            <button type="button" onClick={() => catalog.refetch()}>
              {t('homepageAdmin.retry')}
            </button>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {catalog.data?.products.map((product) => (
                  <label
                    key={product.id}
                    className="flex min-w-0 items-center gap-2 rounded-lg border border-stone-200 p-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selected.some((item) => item.id === product.id)}
                      onChange={(event) =>
                        updateProducts(
                          event.target.checked
                            ? [...selected, product]
                            : selected.filter((item) => item.id !== product.id),
                        )
                      }
                    />
                    <span className="break-words">{text(product)}</span>
                  </label>
                ))}
              </div>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="min-h-10 px-3 disabled:opacity-40"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t('curations.previous')}
                </button>
                <span>
                  {page} / {Math.max(1, catalog.data?.pages || 1)}
                </span>
                <button
                  type="button"
                  className="min-h-10 px-3 disabled:opacity-40"
                  disabled={page >= (catalog.data?.pages || 1)}
                  onClick={() => setPage(page + 1)}
                >
                  {t('curations.next')}
                </button>
              </div>
            </>
          )}
        </section>
      </fieldset>
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving || uploading}
          className="min-h-11 rounded-lg bg-[#1F4D33] px-5 py-2 text-sm text-white disabled:opacity-50"
        >
          {saving || uploading ? t('common.loading') : t('homepageAdmin.save')}
        </button>
        <button
          type="button"
          disabled={saving || uploading}
          onClick={onClose}
          className="min-h-11 px-4 text-sm"
        >
          {t('curations.cancel')}
        </button>
      </div>
    </form>
  );
}

export default function CurationsManager({ kind }: { kind: CurationKind }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CuratedGroup | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ['admin-curations', kind],
    queryFn: () => curationsApi.list(kind, true),
  });
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin-curations', kind] }),
      qc.invalidateQueries({ queryKey: ['curations', kind] }),
      qc.invalidateQueries({ queryKey: ['products'] }),
    ]);
  };
  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch (error) {
      toast.error(errorText(error) || t('homepageAdmin.failed'));
    } finally {
      setBusy(false);
    }
  };
  const edit = async (id: string) => {
    setBusy(true);
    try {
      setEditing(await curationsApi.detail(kind, id));
    } catch (error) {
      toast.error(errorText(error) || t('homepageAdmin.failed'));
    } finally {
      setBusy(false);
    }
  };
  const reorder = (index: number, next: number) =>
    action(() =>
      curationsApi.reorder(
        kind,
        move(list.data || [], index, next).map((item) => item.id),
      ),
    );
  return (
    <div className="admin-page space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl">{t(`curations.${kind}`)}</h1>
        <button
          disabled={busy || !!editing}
          onClick={() => setEditing('new')}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1F4D33] px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          <Plus size={18} />
          {t('curations.add')}
        </button>
      </div>
      <p className="text-sm text-stone-600">{t('curations.help')}</p>
      {editing ? (
        <CurationEditor
          key={typeof editing === 'string' ? 'new' : editing.id}
          kind={kind}
          initial={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      ) : list.isPending ? (
        <p>{t('common.loading')}</p>
      ) : list.isError ? (
        <button onClick={() => list.refetch()}>
          {t('homepageAdmin.retry')}
        </button>
      ) : (
        <div className="admin-panel divide-y divide-stone-100">
          {!list.data?.length && (
            <p className="p-5 text-sm">{t('curations.empty')}</p>
          )}
          {list.data?.map((item, index) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-3 p-4"
            >
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-medium">
                  {localizedText(item.title, item.title_ar, i18n.language)}
                </h2>
                <p className="text-xs text-stone-500">
                  {item._count?.products || 0} {t('curations.products')}
                </p>
                {item.isActive && (
                  <Link
                    href={`/${kind}/${item.slug}`}
                    target="_blank"
                    className="text-xs text-[#1F4D33] underline"
                  >
                    {t('curations.view')}
                  </Link>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={!!item.isActive}
                  onChange={() =>
                    action(() =>
                      curationsApi.update(kind, item.id, {
                        isActive: !item.isActive,
                      }),
                    )
                  }
                />
                {t('curations.active')}
              </label>
              <div className="flex items-center gap-1">
                <button
                  disabled={busy || index === 0}
                  className="p-2 disabled:opacity-30"
                  aria-label={`${t('curations.up')} ${item.title}`}
                  onClick={() => reorder(index, index - 1)}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  disabled={busy || index === (list.data?.length || 0) - 1}
                  className="p-2 disabled:opacity-30"
                  aria-label={`${t('curations.down')} ${item.title}`}
                  onClick={() => reorder(index, index + 1)}
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  disabled={busy}
                  className="p-2"
                  aria-label={`${t('curations.edit')} ${item.title}`}
                  onClick={() => edit(item.id)}
                >
                  <Edit size={18} />
                </button>
                <button
                  disabled={busy}
                  className="p-2 text-red-700"
                  aria-label={`${t('curations.remove')} ${item.title}`}
                  onClick={() => {
                    if (window.confirm(t('curations.confirmDelete')))
                      void action(() => curationsApi.remove(kind, item.id));
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
