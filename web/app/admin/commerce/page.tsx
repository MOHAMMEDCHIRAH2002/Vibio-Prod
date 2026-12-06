'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { commerceApi } from '@/lib/api';
import type { DeliveryMethod } from '@/lib/commerce';

function DeliveryEditor({
  method,
  saved,
}: {
  method?: DeliveryMethod;
  saved: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<Omit<DeliveryMethod, 'id'>>(
    method
      ? { ...method }
      : {
          name: '',
          name_ar: '',
          enabled: true,
          fee: 0,
          minDays: 2,
          maxDays: 5,
          freeAbove: null,
          zones: [],
        },
  );
  const [busy, setBusy] = useState(false);
  const set = (key: string, value: unknown) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  return (
    <form
      className="admin-panel space-y-4 p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          const { id: unused, ...payload } = form as DeliveryMethod;
          await commerceApi.saveDelivery(
            {
              ...payload,
              fee: Number(form.fee),
              freeAbove:
                form.freeAbove === null ? null : Number(form.freeAbove),
            },
            method?.id,
          );
          saved();
          toast.success(t('commerce.saved'));
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-heading text-xl">
        {method?.name || t('commerce.newDelivery')}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(['name', 'name_ar'] as const).map((key) => (
          <label key={key}>
            {t('commerce.deliveryName')} ({key === 'name' ? 'FR' : 'AR'})
            <input
              className="admin-input mt-2"
              dir={key === 'name_ar' ? 'rtl' : undefined}
              required={key === 'name'}
              value={form[key] || ''}
              onChange={(event) => set(key, event.target.value)}
            />
          </label>
        ))}
        <label>
          {t('commerce.fee')}
          <input
            className="admin-input mt-2"
            type="number"
            min={0}
            max={999999}
            step="0.01"
            required
            value={form.fee}
            onChange={(event) => set('fee', event.target.value)}
          />
        </label>
        {(['minDays', 'maxDays'] as const).map((key) => (
          <label key={key}>
            {t(`commerce.${key}`)}
            <input
              className="admin-input mt-2"
              type="number"
              min={key === 'maxDays' ? form.minDays : 0}
              max={365}
              required
              value={form[key]}
              onChange={(event) => set(key, Number(event.target.value))}
            />
          </label>
        ))}
        <label>
          {t('commerce.freeAbove')}
          <input
            className="admin-input mt-2"
            type="number"
            min={0}
            step="0.01"
            value={form.freeAbove ?? ''}
            onChange={(event) =>
              set(
                'freeAbove',
                event.target.value === '' ? null : event.target.value,
              )
            }
          />
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(event) => set('enabled', event.target.checked)}
        />
        {t('commerce.enabled')}
      </label>
      <fieldset className="space-y-3">
        <legend>{t('commerce.zones')}</legend>
        {form.zones.map((zone, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-xl border p-3 sm:grid-cols-4"
          >
            <label>
              {t('commerce.zoneName')}
              <input
                className="admin-input"
                required
                value={zone.name}
                onChange={(event) =>
                  set(
                    'zones',
                    form.zones.map((value, i) =>
                      i === index
                        ? { ...value, name: event.target.value }
                        : value,
                    ),
                  )
                }
              />
            </label>
            <label>
              {t('commerce.cities')}
              <input
                className="admin-input"
                required
                value={zone.cities.join(',')}
                onChange={(event) =>
                  set(
                    'zones',
                    form.zones.map((value, i) =>
                      i === index
                        ? { ...value, cities: event.target.value.split(',') }
                        : value,
                    ),
                  )
                }
              />
            </label>
            <label>
              {t('commerce.fee')}
              <input
                className="admin-input"
                required
                type="number"
                min={0}
                step="0.01"
                value={zone.fee}
                onChange={(event) =>
                  set(
                    'zones',
                    form.zones.map((value, i) =>
                      i === index
                        ? { ...value, fee: Number(event.target.value) }
                        : value,
                    ),
                  )
                }
              />
            </label>
            <button
              type="button"
              onClick={() =>
                set(
                  'zones',
                  form.zones.filter((_, i) => i !== index),
                )
              }
            >
              {t('commerce.delete')}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-sm underline"
          onClick={() =>
            set('zones', [...form.zones, { name: '', cities: [], fee: 0 }])
          }
        >
          {t('commerce.addZone')}
        </button>
        <p className="text-xs">{t('commerce.zoneHelp')}</p>
      </fieldset>
      <button className="btn-gold" disabled={busy}>
        {t('commerce.save')}
      </button>
    </form>
  );
}
export default function CommercePage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-commerce'],
    queryFn: commerceApi.admin,
  });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = () => {
    qc.invalidateQueries({ queryKey: ['admin-commerce'] });
    qc.invalidateQueries({ queryKey: ['commerce'] });
    setAdding(false);
  };
  if (isLoading) return <p>{t('common.loading')}</p>;
  if (isError || !data) return <p role="alert">{t('commerce.loadError')}</p>;
  return (
    <div className="admin-page space-y-5">
      <h1 className="font-heading text-3xl">{t('commerce.settings')}</h1>
      <section className="admin-panel space-y-4 p-6">
        <h2 className="font-heading text-2xl">{t('commerce.payments')}</h2>
        <p className="text-sm">{t('commerce.codHelp')}</p>
        {(['codEnabled'] as const).map((key) => (
          <label key={key} className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={data.payments[key]}
              disabled={busy}
              onChange={async (event) => {
                const previous = data;
                const next = {
                  codEnabled: event.target.checked,
                  cardEnabled: false,
                };
                qc.setQueryData(['admin-commerce'], {
                  ...data,
                  payments: { ...data.payments, ...next },
                });
                setBusy(true);
                try {
                  await commerceApi.payments(next);
                  saved();
                } catch (error) {
                  qc.setQueryData(['admin-commerce'], previous);
                  toast.error((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            />
            {t(`commerce.${key}`)}
          </label>
        ))}
      </section>
      {data.delivery.map((method) => (
        <DeliveryEditor
          key={JSON.stringify(method)}
          method={method}
          saved={saved}
        />
      ))}
      {adding ? (
        <DeliveryEditor saved={saved} />
      ) : (
        <button className="btn-gold" onClick={() => setAdding(true)}>
          {t('commerce.newDelivery')}
        </button>
      )}
    </div>
  );
}
