'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, MoveRight, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { submissionsApi } from '@/lib/api';
import styles from './HomepageRefinement.module.css';

export default function NewsletterSection() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) return;

    setSending(true);
    try {
      await submissionsApi.newsletter({ email: email.trim(), website });
      setSubmitted(true);
    } catch (e: any) {
      toast.error(e?.message || t('contact.errSend'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={styles.newsletter} aria-labelledby="home-newsletter-title">
      <div className={styles.newsletterGrid}>
        <div className={styles.newsletterCopy}>
          {/* <span className={styles.newsletterIcon}><Sparkles size={23} aria-hidden="true" /></span> */}
          <div>
            <p className={styles.eyebrow}>{t('newsletter.eyebrow')}</p>
            <h2 id="home-newsletter-title" className={styles.heading}>{t('newsletter.title')}</h2>
            <p className={styles.supporting}>{t('newsletter.leftBody')}</p>
          </div>
        </div>
        {submitted ? (
          <div role="status" className={styles.newsletterSuccess}>
            <Check size={24} aria-hidden="true" />
            <h3>{t('newsletter.successTitle')}</h3>
            <p>{t('newsletter.successBody')}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.newsletterForm}>
            <p className={styles.eyebrow}>{t('newsletter.formEyebrow')}</p>
            <h3>{t('newsletter.formTitle')}</h3>
            <p className={styles.supporting}>{t('newsletter.formDescription')}</p>
            <div className={styles.newsletterInput}>
              <label htmlFor="home-newsletter-email" className="sr-only">{t('newsletter.emailPlaceholder')}</label>
              <input id="home-newsletter-email" type="email" autoComplete="email" dir="auto" value={email} onChange={event => setEmail(event.target.value)} placeholder={t('newsletter.emailPlaceholder')} required />
              <button type="submit" disabled={sending}>{sending ? t('common.loading') : t('newsletter.subscribe')}<MoveRight size={16} className="rtl-flip" /></button>
            </div>
            <input type="text" value={website} onChange={event => setWebsite(event.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.honeypot} />
            <p className={styles.newsletterNote}><Check size={13} aria-hidden="true" />{t('newsletter.noSpam')} {'\u00b7'} {t('newsletter.note')}</p>
          </form>
        )}
        <div className={styles.newsletterChips}>
          {['chipPrivate', 'chipSeasonal', 'chipNoNoise'].map(key => <span key={key}>{t('newsletter.' + key)}</span>)}
        </div>
      </div>
    </section>
  );
}
