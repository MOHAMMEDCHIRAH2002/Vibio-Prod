'use client';
import { useTranslation } from 'react-i18next';
import { CurationCards } from '@/components/home/SelectionsAndRituals';
import styles from '@/components/home/CatalogueSections.module.css';
export default function SelectionsPage() {
  const { t } = useTranslation();
  return (
    <section className={styles.section}>
      <h1 className={`${styles.title} mb-6`}>
        {t('catalogueDesign.selections')}
      </h1>
      <CurationCards kind="selections" />
    </section>
  );
}
