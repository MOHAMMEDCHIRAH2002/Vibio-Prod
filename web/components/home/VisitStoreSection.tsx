'use client';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { MapPin, Clock, Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { storeConfig } from '@/lib/storeConfig';
import VisitStoreCTA from '@/components/store/VisitStoreCTA';

export default function VisitStoreSection() {
  const { t } = useTranslation();
  return (
    <section className="home-boutique home-container home-section">
      <div className="home-boutique-panel">
        <div className="home-boutique-copy">
          <p className="home-eyebrow">{t('store.eyebrow')}</p>
          <h2>
            {t('homeDesign.store')}
            <span>{t('homeDesign.storeIn', { city: storeConfig.city })}</span>
          </h2>
          <h3>{t('store.homeTitle')}</h3>
          <p>{t('store.homeSubtitle')}</p>
          <div className="home-boutique-actions">
            <VisitStoreCTA variant="solid" showArrow className="home-button" />
            <Link href="/store" className="home-text-link">
              <Navigation size={16} />
              {t('store.getDirections')}
            </Link>
          </div>
        </div>
        <div className="home-boutique-image">
          <Image
            src="/ShopSectionIMage.png"
            alt={storeConfig.name + ' — ' + storeConfig.city}
            fill
            sizes="(max-width: 768px) 100vw, 65vw"
            className="object-cover"
          />
        </div>
      </div>
      <div className="home-boutique-details">
        <div>
          <MapPin size={20} />
          <div>
            <h3>{t('store.addressLabel')}</h3>
            <p>{storeConfig.addressLines.join(', ')}</p>
          </div>
        </div>
        <div>
          <Clock size={20} />
          <div>
            <h3>{t('store.hoursLabel')}</h3>
            <p className="ltr-nums">
              {t('store.days.monToFri')}: 09:00 – 19:00 ·{' '}
              {t('store.days.saturday')}: 10:00 – 18:00
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
