'use client';

import { Leaf, MapPin, ShieldCheck, Store, Truck } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import styles from './ServiceHighlights.module.css';
import { useHomepageContent } from '@/hooks/useHomepageContent';
import { contentText, homepageDefaults } from '@/lib/homepageContent';

const services = [
  { icon: Leaf, key: 'homeDesign.natural', href: '/#nos-selections' },
  { icon: Truck, key: 'homeDesign.delivery', href: '/terms#shipping' },
  { icon: ShieldCheck, key: 'homeDesign.payment', href: '/terms' },
  { icon: Store, key: 'homeDesign.boutique', href: '/store' },
];

export default function ServiceHighlights({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { data } = useHomepageContent();
  const announcement = data?.announcement ?? homepageDefaults.announcement;
  const items = compact
    ? [
        { icon: Leaf, key: 'homeDesign.curated', href: '/shop' },
        { ...services[1], href: '/shop' },
        { icon: MapPin, key: 'homeDesign.boutique', href: '/store' },
      ]
    : services;
  if (
    compact &&
    (!announcement.enabled || !announcement.items.some((item) => item.enabled))
  )
    return null;
  return (
    <div
      className={
        compact ? 'home-announcement' : `home-services ${styles.banner}`
      }
      aria-label={t('homeDesign.services')}
    >
      <div
        className={
          compact ? 'home-container' : `home-container ${styles.inner}`
        }
      >
        {items.map(({ icon: Icon, key, href }, index) => {
          const configured = compact ? announcement.items[index] : undefined;
          if (compact && !configured?.enabled) return null;
          return (
            <Link
              href={configured?.href || href}
              key={key}
              className={compact ? undefined : styles.item}
            >
              <Icon aria-hidden="true" />
              <span>
                {configured
                  ? contentText(
                      configured,
                      i18n.resolvedLanguage?.startsWith('ar') ?? false,
                    )
                  : t(key)}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
