'use client';

import { useSyncExternalStore } from 'react';
import Image from '@/components/common/OptimizedImage';
import type { CuratedGroup, CurationKind } from '@/lib/curations';
import ShopCatalogue from './ShopCatalogue';
import ProductGrid from './ProductGrid';
import styles from '@/app/(storefront)/shop/ShopPage.module.css';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export default function CurationCatalogue({
  group,
  kind,
}: {
  group: CuratedGroup;
  kind: CurationKind;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    clientSnapshot,
    serverSnapshot,
  );
  // The site's persisted language is applied after mount. Keep the server's
  // localized banner stable until hydration, then mount the existing shop UI.
  if (hydrated) return <ShopCatalogue group={group} groupKind={kind} />;
  return (
    <div className={styles.page}>
      <section className={styles.banner} aria-labelledby="shop-title">
        {group.image && (
          <Image
            src={group.image}
            unoptimized
            alt=""
            fill
            sizes="100vw"
            className={styles.bannerImage}
            priority
          />
        )}
        <h1 id="shop-title">{group.title}</h1>
        {group.description && (
          <p className="line-clamp-2 max-w-2xl">{group.description}</p>
        )}
        <span className={styles.accent} aria-hidden="true" />
      </section>
      <div
        className={`${styles.layout} ${styles.catalogueOnly}`}
        aria-busy="true"
      >
        <div className={styles.results}>
          <ProductGrid isLoading count={12} presentation="catalogue" />
        </div>
      </div>
    </div>
  );
}
