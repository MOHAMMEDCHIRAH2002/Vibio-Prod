'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, MoveRight, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { submissionsApi } from '@/lib/api';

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
    <section
      className="home-newsletter"
      aria-labelledby="home-newsletter-title"
    >
      <div className="home-container home-newsletter-grid">
        <div className="home-newsletter-copy">
          <Sparkles size={28} aria-hidden="true" />
          <div>
            <p className="home-eyebrow">{t('newsletter.eyebrow')}</p>
            <h2 id="home-newsletter-title">{t('newsletter.title')}</h2>
            <p>{t('newsletter.leftBody')}</p>
          </div>
        </div>
        {submitted ? (
          <div role="status" className="home-newsletter-success">
            <Check size={28} />
            <h3>{t('newsletter.successTitle')}</h3>
            <p>{t('newsletter.successBody')}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="home-newsletter-form">
            <p className="home-eyebrow">{t('newsletter.formEyebrow')}</p>
            <h3>{t('newsletter.formTitle')}</h3>
            <p>{t('newsletter.formDescription')}</p>
            <div className="home-newsletter-input">
              <label htmlFor="home-newsletter-email" className="sr-only">
                {t('newsletter.emailPlaceholder')}
              </label>
              <input
                id="home-newsletter-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t('newsletter.emailPlaceholder')}
                required
              />
              <button type="submit" disabled={sending}>
                {sending ? t('common.loading') : t('newsletter.subscribe')}
                <MoveRight size={16} className="rtl-flip" />
              </button>
            </div>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="absolute left-[-9999px] h-0 w-0 opacity-0"
            />
            <p className="home-newsletter-note">
              <Check size={13} />
              {t('newsletter.noSpam')} · {t('newsletter.note')}
            </p>
          </form>
        )}
        <div className="home-newsletter-chips">
          {['chipPrivate', 'chipSeasonal', 'chipNoNoise'].map((key) => (
            <span key={key}>{t('newsletter.' + key)}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
