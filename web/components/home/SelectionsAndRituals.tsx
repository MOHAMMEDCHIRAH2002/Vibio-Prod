'use client';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { curationsApi } from '@/lib/api';
import type { CurationKind } from '@/lib/curations';
import styles from './CatalogueSections.module.css';
import { useHomepageContent } from '@/hooks/useHomepageContent';
import { contentText, homepageDefaults } from '@/lib/homepageContent';
export function CurationCards({ kind }: { kind: CurationKind }) {
  const { t, i18n } = useTranslation();
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['curations', kind],
    queryFn: () => curationsApi.list(kind),
    staleTime: 30000,
  });
  const selection = kind === 'selections';
  if (isPending)
    return (
      <p role="status" className={styles.subtitle}>
        {t('common.loading')}
      </p>
    );
  if (isError)
    return (
      <button onClick={() => refetch()} className={styles.textLink}>
        {t('homepageAdmin.retry')}
      </button>
    );
  return (
    <div className={selection ? styles.selections : styles.rituals}>
      {data.map((item) => (
        <Link
          href={'/' + kind + '/' + encodeURIComponent(item.slug)}
          key={item.id}
          className={selection ? styles.collection : styles.ritual}
        >
          {item.image && (
            <Image
              src={item.image}
              unoptimized={item.image.startsWith('http')}
              alt=""
              fill
              sizes={
                selection
                  ? '(max-width: 599px) 100vw, 33vw'
                  : '(max-width: 767px) 50vw, 25vw'
              }
              className={styles.cover}
            />
          )}
          {selection ? (
            <div className={styles.collectionCopy}>
              <h3>{contentText(item, i18n.language.startsWith('ar'))}</h3>
              <span>
                {t('common.discover')}{' '}
                <ArrowRight size={15} className="rtl-flip" />
              </span>
            </div>
          ) : (
            <span>
              {contentText(item, i18n.language.startsWith('ar'))}{' '}
              <ArrowRight size={16} className="rtl-flip" />
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}
export default function SelectionsAndRituals() {
  const { t, i18n } = useTranslation();
  const { data: content } = useHomepageContent();
  const selections = content?.selections ?? homepageDefaults.selections;
  const rituals = content?.rituals ?? homepageDefaults.rituals;
  const arabic = i18n.language.startsWith('ar');
  return (
    <>
      {selections.enabled && (
        <section
          id="nos-selections"
          className={styles.section + ' scroll-mt-36'}
          aria-labelledby="selections-title"
        >
          <div className={styles.sectionHeader}>
            <div>
              <h2 id="selections-title" className={styles.title}>
                {contentText(selections, arabic)}
              </h2>
              <p className={styles.subtitle}>
                {(arabic && selections.subtitle_ar) || selections.subtitle}
              </p>
            </div>
            <Link href="/selections" className={styles.textLink}>
              {t('catalogueDesign.allSelections')}{' '}
              <ArrowRight size={14} className="rtl-flip" />
            </Link>
          </div>
          <CurationCards kind="selections" />
        </section>
      )}
      {rituals.enabled && (
        <section className={styles.section} aria-labelledby="rituals-title">
          <h2
            id="rituals-title"
            className={styles.title + ' ' + styles.centerTitle}
          >
            {contentText(rituals, arabic)}
          </h2>
          <CurationCards kind="rituels" />
        </section>
      )}
    </>
  );
}
