'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Image from '@/components/common/OptimizedImage';
import { blogApi } from '@/lib/api';
import type { BlogPost } from '@/types';
import { localizedText } from '@/lib/i18n/localized';
import styles from './HomepageRefinement.module.css';

export default function HomeBlogSection() {
  const { t, i18n } = useTranslation();
  const { data: posts = [], isLoading, isError } = useQuery({
    queryKey: ['blog', 'homepage', 3, i18n.resolvedLanguage],
    queryFn: async () => {
      const response = await blogApi.list({ limit: 3 });
      return 'posts' in response && Array.isArray(response.posts) ? response.posts as BlogPost[] : [];
    },
    staleTime: 5 * 60 * 1000,
  });
  if (!isLoading && !isError && !posts.length) return null;

  return (
    <section className={styles.blog} aria-labelledby="home-blog-title">
      <div className={styles.sectionHeader}>
        <div>
          <p className={styles.eyebrow}>{t('blog.eyebrow')}</p>
          <h2 id="home-blog-title" className={styles.heading}>{t('blog.title')}</h2>
          <p className={styles.supporting}>{t('blog.description')}</p>
        </div>
        <Link href="/blog" className={styles.textLink}>{t('catalogueDesign.allArticles')} <ArrowRight size={15} className="rtl-flip" /></Link>
      </div>
      {isError ? <p role="status">{t('hero.loadError')}</p> : (
        <div className={styles.blogGrid} data-count={isLoading ? 3 : posts.length} tabIndex={0} role="group" aria-label={t('blog.eyebrow')}>
          {isLoading ? Array.from({ length: 3 }, (_, index) => <div className={styles.blogSkeleton} key={index} />) : posts.map(post => (
            <article key={post.id} className={styles.blogCard}>
              <Link href={`/blog/${encodeURIComponent(post.slug)}`} className={styles.blogLink}>
                <div className={styles.blogImage}>
                  <BookOpen size={26} aria-hidden="true" />
                  {post.coverImage && <Image src={post.coverImage} alt="" fill sizes="(max-width: 599px) 100px, 140px" className={styles.cover}
                    onError={event => { event.currentTarget.style.visibility = 'hidden'; }} />}
                </div>
                <div className={styles.blogCopy}>
                  {post.publishedAt && <time dateTime={post.publishedAt}>{new Intl.DateTimeFormat(i18n.resolvedLanguage === 'ar' ? 'ar-MA' : 'fr-MA', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(post.publishedAt))}</time>}
                  <h3>{localizedText(post.title, post.title_ar, i18n.resolvedLanguage)}</h3>
                  {post.excerpt && <p>{localizedText(post.excerpt, post.excerpt_ar, i18n.resolvedLanguage)}</p>}
                  <span className={styles.blogRead}>{t('blog.readArticle')} <ArrowRight size={13} className="rtl-flip" /></span>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
