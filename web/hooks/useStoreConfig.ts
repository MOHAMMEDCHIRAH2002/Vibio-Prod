'use client';
import { useTranslation } from 'react-i18next';
import { storeConfig as defaults } from '@/lib/storeConfig';

export function useStoreConfig() {
  const { t } = useTranslation();
  const text = (key: string, fallback: string) =>
    t(`siteInfo.${key}`, { defaultValue: fallback });
  const storeConfig = {
    ...defaults,
    name: text('name', defaults.name),
    city: text('city', defaults.city),
    country: text('country', defaults.country),
    addressLines: text('address', defaults.addressLines.join(', '))
      .split(',')
      .map((line) => line.trim())
      .filter(Boolean),
    phone: text('phone', defaults.phone),
    whatsapp: text('whatsapp', defaults.whatsapp),
    email: text('email', defaults.email),
    mapEmbedUrl: text('mapEmbedUrl', defaults.mapEmbedUrl),
    mapLinkUrl: text('mapLinkUrl', defaults.mapLinkUrl),
    photos: defaults.photos.map((photo, index) => ({
      src: text(`storePhoto${index + 1}`, photo.src),
      alt: text(`storePhotoAlt${index + 1}`, photo.alt),
    })),
    hours: defaults.hours.map((hour) => ({
      ...hour,
      open: text(`${hour.key}Open`, hour.open || '09:00'),
      close: text(`${hour.key}Close`, hour.close || '19:00'),
      closed:
        text(`${hour.key}Closed`, hour.closed ? 'true' : 'false') === 'true',
    })),
  };
  const digits = (value: string) => value.replace(/[^0-9]/g, '');
  const whatsappHref = (message?: string) =>
    `https://wa.me/${digits(storeConfig.whatsapp)}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
  return {
    storeConfig,
    hasWhatsApp: !!digits(storeConfig.whatsapp),
    whatsappHref,
    telHref: `tel:+${digits(storeConfig.phone)}`,
  };
}
