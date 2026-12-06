'use client';

import { usePublicCategories } from '@/hooks/usePublicCategories';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Mail, MapPin, Phone, ArrowRight } from 'lucide-react';
import { socialLinks } from '@/lib/storeConfig';
import { useStoreConfig } from '@/hooks/useStoreConfig';
import BrandLogo from '@/components/common/BrandLogo';
import styles from './Footer.module.css';
import { categoriesWithProducts } from '@/lib/categoryUtils';
import type { Category } from '@/types';
import Image from 'next/image';

const SOCIAL = [
  {
    label: 'Instagram',
    href: socialLinks.instagram,
    path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
  },
  {
    label: 'TikTok',
    href: socialLinks.tiktok,
    path: 'M19.589 6.686a4.793 4.793 0 0 1-3.77-3.77A4.793 4.793 0 0 1 15.5 2h-3.6v13.6a2.8 2.8 0 1 1-2.8-2.8c.29 0 .57.045.83.13v-3.68a6.4 6.4 0 1 0 5.97 6.35V8.7a8.37 8.37 0 0 0 4.9 1.56V6.67a4.8 4.8 0 0 1-1.21.016z',
  },
  {
    label: 'Facebook',
    href: socialLinks.facebook,
    path: 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
  },
];

const companyLinks = [
  { href: '/account', key: 'commerce.myAccount' },
  { href: '/about', key: 'footer.links.ourStory' },
  { href: '/blog', key: 'footer.links.journal' },
  { href: '/store', key: 'common.visitStore' },
  { href: '/contact', key: 'footer.links.contact' },
  { href: '/wishlist', key: 'footer.links.wishlist' },
];

const legalLinks = [
  { href: '/privacy', key: 'footer.legal.privacy' },
  { href: '/terms', key: 'footer.legal.terms' },
  { href: '/returns', key: 'footer.legal.returns' },
];

export default function Footer() {
  const { t } = useTranslation();
  const { hasWhatsApp, storeConfig, whatsappHref } = useStoreConfig();
  const { data: categories } = usePublicCategories();
  const shopLinks = categoriesWithProducts((categories ?? []) as Category[]).flatMap((category) =>
      [category, ...(category.children ?? [])].map((item) => ({
        href: `/shop/${encodeURIComponent(item.slug)}`,
        key: item.name,
      })),
    );
  return (
    <footer className={`storefront-footer ${styles.footer}`}>
      <div className={styles.inner}>
        <div className={styles.columns}>
          <div className={styles.brand}>
            <Link href="/" className={styles.logo}>
              <BrandLogo className={styles.logoImage} sizes="(min-width: 1024px) 160px, 120px" trimPadding />
            </Link>
            <h2 className={styles.tagline}>
              {t('footer.taglineA')}<br />{' '}{t('footer.taglineB')}
            </h2>
            <p className={styles.description}>{t('footer.description')}</p>
          </div>

          <div className={styles.linkColumn}>
            <p className={styles.heading}>{t('footer.shop')}</p>
            <div className={styles.links}>
              {shopLinks.map((link) => (
                <Link key={link.href} href={link.href} className={styles.link}>
                  {t(link.key)}
                </Link>
              ))}
            </div>
          </div>

          <div className={styles.linkColumn}>
            <p className={styles.heading}>{t('footer.company')}</p>
            <div className={styles.links}>
              {companyLinks.map((link) => (
                <Link key={link.href} href={link.href} className={styles.link}>
                  {t(link.key)}
                </Link>
              ))}
            </div>
          </div>

          <div className={styles.contact}>
            <p className={styles.heading}>{t('footer.contactLabel')}</p>
            <p className={styles.contactText}>
              {t('footer.contactTitle')} {t('footer.contactText')}
            </p>
            <div className={styles.details}>
              {[
                { icon: Mail, label: t('siteInfo.email', { defaultValue: 'contact@vibio.ma' }) },
                { icon: Phone, label: storeConfig.phone },
                { icon: MapPin, label: `${storeConfig.city}, ${storeConfig.country}` },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className={styles.detail}>
                  <Icon size={14} aria-hidden="true" />
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className={styles.contactActions}>
              <Link href="/contact" className={styles.contactLink}>
                {t('footer.speak')}<ArrowRight size={14} className="rtl-flip" aria-hidden="true" />
              </Link>
              <Link href="/store" className={styles.contactLink}>
                <MapPin size={14} aria-hidden="true" />{t('common.visitStore')}
              </Link>
            </div>
          </div>

          <div className={styles.socialColumn}>
            <p className={styles.heading}>{t('commerce.followUs')}</p>
            <div className={styles.socials}>
              {SOCIAL.map(({ label, href, path }) => (
                <a key={label} href={href} aria-label={label} className={styles.socialLink}>
                  <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true">
                    <path d={path} />
                  </svg>
                </a>
              ))}
            </div>
            {hasWhatsApp && (
              <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className={styles.whatsapp}>
                <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true">
                  <path d="M20.5 3.5A11.8 11.8 0 0 0 12.1 0C5.6 0 .3 5.3.3 11.8c0 2.1.5 4.1 1.6 5.9L.2 24l6.4-1.7a11.8 11.8 0 0 0 5.5 1.4h.1c6.5 0 11.8-5.3 11.8-11.8 0-3.2-1.2-6.1-3.5-8.4ZM12.2 21.7a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.8 1 1-3.7-.2-.4a9.8 9.8 0 1 1 8.4 4.7Zm5.4-7.4c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.2.2 2.1 3.2 5 4.5.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.3Z" />
                </svg>
                <span>{t('homeDesign.whatsapp')}</span>
              </a>
            )}
            <a href={socialLinks.instagram} aria-label={t('commerce.instagramQr')} className={styles.socialQr}>
              <Image src="/social-instagram-qr.svg" alt={t('commerce.instagramQr')} width={64} height={64} unoptimized />
              <span>Instagram</span>
            </a>
          </div>
        </div>

        <div className={styles.bottom}>
          <p>{t('footer.copyright', { year: new Date().getFullYear() })}</p>
          <div className={styles.legal}>
            {legalLinks.map((link) => (
              <Link key={link.href} href={link.href} className={styles.legalLink}>
                {t(link.key)}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
