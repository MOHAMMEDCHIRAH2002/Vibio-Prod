'use client';

import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import heroImage from '@/public/HeroStatic.png';
import styles from './HeroSection.module.css';

export default function HeroSection() {
  const { t } = useTranslation();

  return (
    <section className={`home-hero ${styles.hero}`} aria-labelledby="home-hero-title">
      <Image
        src={heroImage}
        alt=""
        fill
        priority
        sizes="100vw"
        className={styles.image}
      />
      <div className={styles.container}>
        <div className={styles.copy}>
          <h1 id="home-hero-title" className={styles.heading}>{t('hero.landingTitle')}</h1>
          <p className={styles.description}>{t('hero.landingDescription')}</p>
          <div className={styles.actions}>
            <Link href="/shop" className={styles.primaryButton}>{t('hero.landingShopCta')}</Link>
            <Link href="/store" className={styles.secondaryButton}>{t('common.visitStore')}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
