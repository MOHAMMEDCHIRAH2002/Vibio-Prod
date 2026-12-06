'use client';
import { useEffect, useRef, useState } from 'react';
import Image from '@/components/common/OptimizedImage';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import {
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Truck,
  MessageCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Product } from '@/types';
import { formatPrice } from '@/lib/utils';
import { commerceApi, reviewsApi } from '@/lib/api';
import { localizedText } from '@/lib/i18n/localized';
import { deliveryFee } from '@/lib/commerce';
import { useStoreConfig } from '@/hooks/useStoreConfig';
import { useCart } from '@/hooks/useCart';
import { useWishlist } from '@/hooks/useWishlist';
import ProductCard from '@/components/shop/ProductCard';
import PhoneOrder from '@/components/common/PhoneOrder';
import ProductInquiry from '@/components/common/ProductInquiry';
import styles from './ProductDetail.module.css';

export default function ProductDetailClient({
  initialProduct: product,
}: {
  initialProduct: Product;
}) {
  const { t, i18n } = useTranslation();
  const { hasWhatsApp, whatsappHref } = useStoreConfig();
  const { data: session } = useSession();
  const router = useRouter();
  const { addItem } = useCart();
  const { isWishlisted, toggle } = useWishlist();
  const [variantId, setVariantId] = useState(product.variants[0]?.id);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [tab, setTab] = useState('description');
  const [siteOrigin, setSiteOrigin] = useState('');
  useEffect(() => setSiteOrigin(window.location.origin), []);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { data: settings, isError: deliveryError } = useQuery({
    queryKey: ['commerce'],
    queryFn: commerceApi.get,
    staleTime: 0,
    refetchInterval: 30000,
  });
  const { data: reviews = product.reviews || [] } = useQuery({
    queryKey: ['product-reviews', product.id, i18n.language],
    queryFn: () => reviewsApi.byProduct(product.id),
    initialData: product.reviews,
    staleTime: 0,
  });
  const text = (fr: string | null | undefined, ar?: string | null) =>
    localizedText(fr, ar, i18n.language);
  const name = text(product.name, product.name_ar);
  const brand = product.brand
    ? text(product.brand.name, product.brand.name_ar)
    : '';
  const variant = product.variants.find((value) => value.id === variantId);
  const price = Number(variant?.price ?? product.basePrice);
  const stock = variant?.stock ?? 0;
  const origin = text(product.origin, product.origin_ar);
  const features = text(product.characteristics, product.characteristics_ar);
  const usage = text(product.usageInstructions, product.usageInstructions_ar);
  const available = !!variant && stock >= quantity;
  const tabs = ['description', 'usageInstructions', 'reviews'];
  const productUrl = `${siteOrigin}/products/${product.slug}`;
  const message = [
    t('commerce.whatsappIntro'),
    name,
    brand ? `${t('commerce.brand')}: ${brand}` : '',
    variant
      ? `${text(variant.name, variant.name_ar)}: ${text(variant.value, variant.value_ar)}`
      : '',
    `${t('commerce.quantity')}: ${quantity}`,
    `${t('commerce.unitPrice')}: ${formatPrice(price)}`,
    `${t('checkout.total')}: ${formatPrice(price * quantity)}`,
    productUrl,
  ]
    .filter(Boolean)
    .join('\n');
  const changeTab = (index: number) => {
    setTab(tabs[index]);
    tabRefs.current[index]?.focus();
  };

  return (
    <div className={styles.page} dir={i18n.dir()}>
      <nav className={styles.breadcrumb} aria-label={t('commerce.breadcrumb')}>
        <Link href="/">{t('commerce.home')}</Link>
        <span>/</span>
        <Link href="/shop">{t('catalogueDesign.shopTitle')}</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link href={`/shop/${product.category.slug}`}>
              {text(product.category.name, product.category.name_ar)}
            </Link>
          </>
        )}
        <span>/</span>
        <span>{name}</span>
      </nav>
      <section className={styles.main} aria-labelledby="product-title">
        <div className={styles.gallery}>
          <div className={styles.thumbnails} aria-label={t('commerce.gallery')}>
            {product.images.map((src, index) => (
              <button
                key={`${src}-${index}`}
                type="button"
                aria-pressed={index === activeImage}
                aria-label={t('commerce.imageNumber', { number: index + 1 })}
                onClick={() => setActiveImage(index)}
              >
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes="76px"
                  className={styles.contain}
                />
              </button>
            ))}
          </div>
          <div className={styles.image}>
            {product.images[activeImage] ? (
              <Image
                key={activeImage}
                src={product.images[activeImage]}
                alt={name}
                fill
                priority
                sizes="(max-width: 767px) 90vw, 48vw"
                className={styles.contain}
              />
            ) : (
              <ShoppingBag size={64} aria-label={name} />
            )}
            <button
              type="button"
              className={styles.favorite}
              aria-label={t('commerce.favorite')}
              aria-pressed={isWishlisted(product.id)}
              onClick={() => {
                if (!session) {
                  toast.error(t('common.signIn'));
                  return;
                }
                toggle.mutate(product.id);
              }}
              disabled={toggle.isPending}
            >
              <Heart
                size={22}
                fill={isWishlisted(product.id) ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        </div>
        <div className={styles.info}>
          {brand && <p className={styles.brand}>{brand}</p>}
          <h1 id="product-title">{name}</h1>
          {!!reviews.length && (
            <button
              className={styles.rating}
              onClick={() => {
                setTab('reviews');
                document
                  .getElementById('product-tabs')
                  ?.scrollIntoView({
                    behavior: matchMedia('(prefers-reduced-motion: reduce)')
                      .matches
                      ? 'instant'
                      : 'smooth',
                  });
              }}
            >
              <Star size={15} fill="currentColor" />
              {(
                reviews.reduce((sum, review) => sum + review.rating, 0) /
                reviews.length
              ).toFixed(1)}{' '}
              / 5 ({reviews.length})
            </button>
          )}
          <div className={styles.price}>
            <strong className="ltr-nums">{formatPrice(price)}</strong>
            {Number(product.comparePrice) > price && (
              <del className="ltr-nums">
                {formatPrice(product.comparePrice)}
              </del>
            )}
          </div>
          {product.shortDesc && (
            <p className={styles.intro}>
              {text(product.shortDesc, product.shortDesc_ar)}
            </p>
          )}
          <fieldset className={styles.formats}>
            <legend>{t('commerce.format')}</legend>
            <div>
              {product.variants.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={option.id === variantId}
                  onClick={() => {
                    setVariantId(option.id);
                    setQuantity(1);
                  }}
                >
                  <span>{text(option.value, option.value_ar)}</span>
                  <small className="ltr-nums">
                    {formatPrice(option.price)}
                  </small>
                </button>
              ))}
            </div>
          </fieldset>
          <p className={styles.stock} data-available={stock > 0}>
            {stock > 0
              ? t('commerce.stockAvailable', { count: stock })
              : t('commerce.outOfStock')}
          </p>
          <div className={styles.purchase}>
            <div className={styles.quantity}>
              <button
                type="button"
                aria-label={t('commerce.decrease')}
                disabled={quantity <= 1}
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              >
                <Minus size={16} />
              </button>
              <input
                type="number"
                aria-label={t('commerce.quantity')}
                min={1}
                max={Math.max(1, stock)}
                value={quantity}
                onChange={(event) =>
                  setQuantity(
                    Math.max(
                      1,
                      Math.min(
                        stock || 1,
                        Math.floor(Number(event.target.value)) || 1,
                      ),
                    ),
                  )
                }
              />
              <button
                type="button"
                aria-label={t('commerce.increase')}
                disabled={quantity >= stock}
                onClick={() =>
                  setQuantity((value) => Math.min(stock, value + 1))
                }
              >
                <Plus size={16} />
              </button>
            </div>
            <button
              className={styles.primary}
              disabled={!available || addItem.isPending}
              onClick={() =>
                variant && addItem.mutate({ variantId: variant.id, quantity })
              }
            >
              <ShoppingBag size={17} />
              {t('commerce.addToCart')}
            </button>
          </div>
          <button
            className={styles.buyNow}
            disabled={!available}
            onClick={() =>
              variant &&
              router.push(
                `/checkout?product=${encodeURIComponent(product.slug)}&variant=${encodeURIComponent(variant.id)}&quantity=${quantity}`,
              )
            }
          >
            {t('commerce.buyNow')}
          </button>
          {hasWhatsApp && (
            <a
              className={styles.whatsapp}
              href={whatsappHref(message)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} />
              {t('commerce.whatsapp')}
            </a>
          )}
          {origin && (
            <p className={styles.origin}>
              <strong>{t('commerce.origin')} :</strong> {origin}
            </p>
          )}
          <div className={styles.delivery}>
            <h2>
              <Truck size={18} />
              {t('commerce.delivery')}
            </h2>
            {settings ? (
              settings.delivery.length ? (
                settings.delivery.map((method) => (
                  <p key={method.id}>
                    <strong>{text(method.name, method.name_ar)}</strong>
                    <span>
                      {t('commerce.days', {
                        min: method.minDays,
                        max: method.maxDays,
                      })}{' '}
                      · {formatPrice(deliveryFee(method, price * quantity))}
                    </span>
                    {method.freeAbove !== null && (
                      <small>
                        {t('commerce.freeFrom', {
                          amount: formatPrice(method.freeAbove),
                        })}
                      </small>
                    )}
                    {!!method.zones.length && (
                      <small>{t('commerce.zoneNotice')}</small>
                    )}
                  </p>
                ))
              ) : (
                <p>{t('commerce.noDelivery')}</p>
              )
            ) : (
              <p>
                {t(deliveryError ? 'commerce.loadError' : 'common.loading')}
              </p>
            )}
          </div>
          <PhoneOrder
            variant="inline"
            context={{
              kind: 'product',
              name,
              url: productUrl,
              brand,
              format: variant
                ? text(variant.value, variant.value_ar)
                : undefined,
              quantity,
              price: formatPrice(price),
            }}
          />
          {/* <ProductInquiry productId={product.id} productName={name} /> */}
        </div>
      </section>
      <section className={styles.details} id="product-tabs">
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={t('commerce.productInformation')}
        >
          {tabs.map((key, index) => (
            <button
              key={key}
              id={`product-tab-${key}`}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              role="tab"
              aria-selected={tab === key}
              tabIndex={tab === key ? 0 : -1}
              aria-controls={`product-panel-${key}`}
              onClick={() => setTab(key)}
              onKeyDown={(event) => {
                if (event.key === 'Home' || event.key === 'End') {
                  event.preventDefault();
                  changeTab(event.key === 'Home' ? 0 : tabs.length - 1);
                } else if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
                  event.preventDefault();
                  changeTab(
                    (index +
                      (event.key === 'ArrowRight' ? 1 : -1) *
                        (i18n.dir() === 'rtl' ? -1 : 1) +
                      tabs.length) %
                      tabs.length,
                  );
                }
              }}
            >
              {t(`commerce.${key}`)}
            </button>
          ))}
        </div>
        {tabs.map((key) => (
          <div
            key={key}
            id={`product-panel-${key}`}
            role="tabpanel"
            aria-labelledby={`product-tab-${key}`}
            hidden={tab !== key}
            tabIndex={0}
            className={styles.panel}
          >
            {key === 'description' && (
              <>
                <p className={styles.prose}>
                  {text(product.description, product.description_ar)}
                </p>
                {features && (
                  <>
                    <h3>{t('commerce.characteristics')}</h3>
                    <p className={styles.prose}>{features}</p>
                  </>
                )}
              </>
            )}
            {key === 'usageInstructions' && (
              <p className={styles.prose}>{usage || t('commerce.noUsage')}</p>
            )}
            {key === 'reviews' &&
              (reviews.length ? (
                <div className={styles.reviewGrid}>
                  {reviews.map((review) => (
                    <article key={review.id}>
                      <div
                        className={styles.stars}
                        role="img"
                        aria-label={t('reviews.ratingLabel', {
                          rating: review.rating,
                        })}
                      >
                        {[1, 2, 3, 4, 5].map((value) => (
                          <Star
                            key={value}
                            size={14}
                            fill={
                              value <= review.rating ? 'currentColor' : 'none'
                            }
                          />
                        ))}
                      </div>
                      <h3>
                        {text(
                          review.reviewerName || review.user?.name,
                          review.reviewerName_ar,
                        )}
                      </h3>
                      {review.createdAt && (
                        <time dateTime={review.createdAt}>
                          {new Date(review.createdAt).toLocaleDateString(
                            i18n.language === 'ar' ? 'ar-MA' : 'fr-MA',
                          )}
                        </time>
                      )}
                      {review.title && (
                        <h4>{text(review.title, review.title_ar)}</h4>
                      )}
                      <p className={styles.prose}>
                        {text(review.body, review.body_ar)}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <p>{t('commerce.noReviews')}</p>
              ))}
          </div>
        ))}
      </section>
      {!!product.relatedProducts?.length && (
        <section className={styles.related}>
          <h2>{t('commerce.related')}</h2>
          <div>
            {product.relatedProducts.map((related) => (
              <ProductCard
                key={related.id}
                product={related}
                presentation="catalogue"
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
