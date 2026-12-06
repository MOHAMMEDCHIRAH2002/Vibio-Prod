'use client';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { MapPin, Clock, Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStoreConfig } from '@/hooks/useStoreConfig';
import VisitStoreCTA from '@/components/store/VisitStoreCTA';
import styles from './HomepageRefinement.module.css';

export default function VisitStoreSection() {
  const { t } = useTranslation();
  const { storeConfig } = useStoreConfig();
  return (
    <section className={styles.boutique} aria-labelledby="home-boutique-title">
      <div className={styles.boutiquePanel}>
        <div className={styles.boutiqueCopy}>
          <p className={styles.eyebrow}>{t('store.eyebrow')}</p>
          <h2 id="home-boutique-title" className={styles.heading}>
            {t('homeDesign.store')}
            <span>{t('homeDesign.storeIn', { city: storeConfig.city })}</span>
          </h2>
          <h3>{t('store.homeTitle')}</h3>
          <p>{t('store.homeSubtitle')}</p>
          <div className={styles.boutiqueActions}>
            <VisitStoreCTA variant="solid" showArrow className={styles.primaryButton} />
            <Link href="/store" className={styles.textLink}>
              <Navigation size={16} />
              {t('store.getDirections')}
            </Link>
          </div>
        </div>
        <div className={styles.boutiqueImage}>
          <Image
            src={t('siteInfo.boutiqueImage', { defaultValue: '/ShopSectionIMage.png' })}
            unoptimized={/^https?:/.test(t('siteInfo.boutiqueImage', { defaultValue: '/ShopSectionIMage.png' }))}
            alt={storeConfig.name + ' — ' + storeConfig.city}
            fill
            sizes="(max-width: 767px) 100vw, 55vw"
            className="object-cover"
          />
        </div>
      </div>
      <div className={styles.boutiqueDetails}>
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
              {storeConfig.hours.map(hour => `${t(`store.days.${hour.key}`)}: ${hour.closed ? t('store.closed') : `${hour.open} - ${hour.close}`}`).join(' / ')}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
