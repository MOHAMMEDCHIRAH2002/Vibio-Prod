'use client';

import { Leaf, MapPin, ShieldCheck, Store, Truck } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';

const services = [
  { icon: Leaf, key: 'homeDesign.natural', href: '/shop' },
  { icon: Truck, key: 'homeDesign.delivery', href: '/shop' },
  { icon: ShieldCheck, key: 'homeDesign.payment', href: '/shop' },
  { icon: Store, key: 'homeDesign.boutique', href: '/store' },
];

export default function ServiceHighlights({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const items = compact
    ? [
        { icon: Leaf, key: 'homeDesign.curated', href: '/shop' },
        services[1],
        { icon: MapPin, key: 'homeDesign.boutique', href: '/store' },
      ]
    : services;
  return (
    <div
      className={compact ? 'home-announcement' : 'home-services'}
      aria-label={t('homeDesign.services')}
    >
      <div className="home-container">
        {items.map(({ icon: Icon, key, href }) => (
          <Link href={href} key={key}>
            <Icon aria-hidden="true" />
            <span>{t(key)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
