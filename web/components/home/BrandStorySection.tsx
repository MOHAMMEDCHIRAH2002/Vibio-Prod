'use client';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { ArrowRight, Leaf } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function BrandStorySection() {
  const { t } = useTranslation();
  return (
    <section className="home-experience home-container home-section">
      <div className="home-experience-main">
        <div className="home-experience-visual">
          <Image
            src={t('siteInfo.experienceImage', { defaultValue: '/HeroStatic.png' })}
            unoptimized={/^https?:/.test(t('siteInfo.experienceImage', { defaultValue: '/HeroStatic.png' }))}
            alt={t('brandStory.maisonTitle')}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
          <div className="home-experience-caption">
            <span>{t('brandStory.maisonLabel')}</span>
            <p>{t('brandStory.maisonTitle')}</p>
          </div>
        </div>
        <div className="home-experience-copy">
          <Leaf
            className="home-botanical"
            size={96}
            strokeWidth={0.7}
            aria-hidden="true"
          />
          <p className="home-eyebrow">{t('brandStory.eyebrow')}</p>
          <h2>{t('homeDesign.experience')}</h2>
          <h3>{t('brandStory.title')}</h3>
          <p>{t('brandStory.body')}</p>
          <blockquote>
            <span>{t('brandStory.promiseLabel')}</span>
            <p>« {t('brandStory.promise')} »</p>
          </blockquote>
          <Link href="/blog" className="home-button">
            {t('brandStory.cta')} <ArrowRight size={16} className="rtl-flip" />
          </Link>
        </div>
      </div>
      <div className="home-brand-details">
        <div>
          <p className="home-eyebrow">{t('brandStory.heritageLabel')}</p>
          <h3>{t('brandStory.heritageTitle')}</h3>
          <p>{t('brandStory.heritageText')}</p>
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i}>
            <span className="home-pillar-index">0{i}</span>
            <h3>{t('brandStory.pillars.p' + i + 'Title')}</h3>
            <p>{t('brandStory.pillars.p' + i + 'Text')}</p>
          </div>
        ))}
      </div>
      <div className="home-brand-foot">
        <span>{t('brandStory.footLabel')}</span>
        <p>{t('brandStory.footText')}</p>
      </div>
    </section>
  );
}
