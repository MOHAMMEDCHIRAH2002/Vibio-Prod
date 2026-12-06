'use client';
import { useTranslation } from 'react-i18next';
import { Instagram, Facebook } from 'lucide-react';
import { socialLinks } from '@/lib/storeConfig';
import Image from 'next/image';
export default function SocialFollow() {
  const { t } = useTranslation();
  return (
    <aside
      aria-label={t('commerce.followUs')}
      className="border-b border-[#e7e2d6] bg-[#f5f1e8] text-[#1f4d33]"
    >
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-2 text-xs sm:justify-end">
        <span className="font-medium">{t('commerce.followUs')}</span>
        <div className="flex items-center gap-1">
          <a
            href={socialLinks.instagram}
            aria-label="Instagram"
            className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#e4ecd8] focus-visible:outline focus-visible:outline-2"
          >
            <Instagram size={24} />
          </a>
          <a
            href={socialLinks.facebook}
            aria-label="Facebook"
            className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#e4ecd8] focus-visible:outline focus-visible:outline-2"
          >
            <Facebook size={24} />
          </a>
          <a
            href={socialLinks.tiktok}
            aria-label="TikTok"
            className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#e4ecd8] focus-visible:outline focus-visible:outline-2"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-3.77A4.793 4.793 0 0 1 15.5 2h-3.6v13.6a2.8 2.8 0 1 1-2.8-2.8c.29 0 .57.045.83.13v-3.68a6.4 6.4 0 1 0 5.97 6.35V8.7a8.37 8.37 0 0 0 4.9 1.56V6.67a4.8 4.8 0 0 1-1.21.016z" />
            </svg>
          </a>
        </div>
        <a
          href={socialLinks.instagram}
          aria-label={t('commerce.instagramQr')}
          className="rounded bg-white p-1 focus-visible:outline focus-visible:outline-2"
        >
          <Image
            src="/social-instagram-qr.svg"
            alt={t('commerce.instagramQr')}
            width={72}
            height={72}
            unoptimized
          />
        </a>
      </div>
    </aside>
  );
}
