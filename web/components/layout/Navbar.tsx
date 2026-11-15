"use client";

import { usePublicCategories } from '@/hooks/usePublicCategories';

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m as motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { signOut, useSession } from "next-auth/react";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import {
  MessageCircle,
  ChevronDown,
  Heart,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";
import BrandLogo from "@/components/common/BrandLogo";
import VisitStoreCTA from "@/components/store/VisitStoreCTA";
import { categoriesWithProducts } from "@/lib/categoryUtils";

import ServiceHighlights from '@/components/home/ServiceHighlights';
import { hasWhatsApp, whatsappHref } from '@/lib/storeConfig';

const CartDrawer = dynamic(() => import("@/components/shop/CartDrawer"));
const SearchModal = dynamic(() => import("@/components/common/SearchModal"));

const staticNavLinks = [
  { href: "/shop", key: "nav.shop" },
  // { href: '/gifts', key: 'nav.giftBoxes' },
  { href: "/blog", key: "nav.journal" },
  { href: "/about", key: "nav.about" },
  { href: "/contact", key: "nav.contact" },
  { href: "/store", key: "common.visitStore" },
];

export default function Navbar() {
  const { data: categories } = usePublicCategories();
  const visibleCategories = useMemo(
    () => categoriesWithProducts(categories ?? []),
    [categories],
  );
  const categoryLinks = useMemo(
    () =>
      visibleCategories.flatMap((category) =>
        [category, ...(category.children ?? [])].map((item) => ({
          href: `/shop/${encodeURIComponent(item.slug)}`,
          key: item.name,
          isCategory: true,
        })),
      ),
    [visibleCategories],
  );
  const navLinks = useMemo(
    () => [
      ...staticNavLinks.map((link) => ({ ...link, isCategory: false })),
      ...categoryLinks,
    ],
    [categoryLinks],
  );
  const { t, i18n } = useTranslation();
  const isArabic = i18n.resolvedLanguage === "ar";
  const pathname = usePathname();
  const { data: session } = useSession();
  const { itemCount } = useCart();
  const { wishlist } = useWishlist();
  const wishlistCount = Array.isArray(wishlist) ? wishlist.length : 0;
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) {
        setMobileOpen(false);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [mobileOpen]);

  return (
    <>
      <ServiceHighlights compact />
      <nav
        ref={navRef}
        className={cn(
          "fixed inset-x-0 top-0 z-50 px-4 sm:px-6 lg:px-8 transition-[padding-top] duration-300",
          scrolled ? "pt-3" : "pt-4",
          "home-navbar",
        )}
      >
        <div className="mx-auto max-w-[1540px]">
          <div
            className={cn(
              "surface-shell relative overflow-visible transition-[border-color,box-shadow] duration-300",
              scrolled
                ? "shadow-[0_22px_50px_rgba(30,37,25,0.12)]"
                : "shadow-[0_18px_42px_rgba(30,37,25,0.08)]",
            )}
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent" />
            <div className="relative flex items-center px-3 py-3 sm:px-5 lg:px-6">
              <div className="flex flex-1 min-w-0 items-center gap-2 sm:gap-3">
                <button
                  ref={menuButtonRef}
                  onClick={() => setMobileOpen((value) => !value)}
                  className="lux-pill px-4 py-3"
                  aria-label={t("nav.menu")}
                  aria-expanded={mobileOpen}
                  aria-controls="storefront-desktop-menu storefront-mobile-menu"
                >
                  {mobileOpen ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <Menu className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{t("nav.menu")}</span>
                </button>

                <button
                  onClick={() => { setSearchLoaded(true); setSearchOpen(true); }}
                  aria-label={t("nav.openSearch")}
                  className="storefront-search-trigger hidden w-[130px] xl:w-[180px] shrink-0 items-center justify-between rounded-full border border-[#ddd8cf] bg-white/72 px-4 py-3 text-sm text-[#6d6a63] transition-[border-color,background-color] duration-200 hover:border-[#c9b99a] hover:bg-[#f7f5f0] lg:flex"
                >
                  <span>{t("nav.searchPlaceholder")}</span>
                  <Search className="h-4 w-4 text-[#273E1C]" />
                </button>

                <button
                  onClick={() => { setSearchLoaded(true); setSearchOpen(true); }}
                  className="nav-icon-btn !h-10 !w-10 shrink-0 lg:hidden"
                  aria-label={t("nav.openSearch")}
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>

              <div className="absolute left-1/2 flex -translate-x-1/2 items-center justify-center">
                <Link
                  href="/"
                  className="flex shrink-0 items-center justify-center"
                >
                  <BrandLogo
                    className="h-9 w-28 sm:h-12 sm:w-32 xl:h-12 xl:w-36"
                    sizes="(min-width: 640px) 184px, 144px"
                    priority
                    trimPadding
                  />
                </Link>

              </div>

              <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
                {/* <VisitStoreCTA
                  variant="pill"
                  className="hidden max-w-[150px] shrink-0 px-3 py-2.5 xl:max-w-[180px] lg:inline-flex"
                /> */}
                {/* {isArabic ? (
                  <VisitStoreCTA
                    variant="pill"
                    className="hidden shrink-0 whitespace-nowrap !px-2 !py-2 !text-xs lg:inline-flex"
                  />
                ) : null} */}
                {hasWhatsApp && <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className="home-whatsapp" aria-label={t("homeDesign.whatsapp")}><MessageCircle size={16} /><span>{t('homeDesign.whatsapp')}</span></a>}
                <LanguageSwitcher className="hidden sm:inline-flex" />

                <Link
                  href="/wishlist"
                  aria-label={t("nav.wishlist")}
                  className="nav-icon-btn relative hidden sm:inline-flex"
                >
                  <Heart className="h-4 w-4" />
                  {wishlistCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C9571A] px-1 text-[10px] font-bold text-white">
                      {wishlistCount > 9 ? "9+" : wishlistCount}
                    </span>
                  )}
                </Link>

                <button
                  onClick={() => { setCartLoaded(true); setCartOpen(true); }}
                  className="nav-icon-btn relative !h-10 !w-10 sm:!h-[2.7rem] sm:!w-[2.7rem]"
                  aria-label={t("nav.openCart")}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {itemCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#2d5016] px-1 text-[10px] font-bold text-white">
                      {itemCount > 9 ? "9+" : itemCount}
                    </span>
                  )}
                </button>

                {session ? (
                  <div className="relative z-20 block">
                    <button
                      onClick={() => setUserMenuOpen((value) => !value)}
                      className="nav-icon-btn relative !h-10 !w-10 sm:!h-[2.7rem] sm:!w-[2.7rem]"
                      aria-label={t("nav.account")}
                      aria-expanded={userMenuOpen}
                      aria-haspopup="true"
                    >
                      <User className="h-4 w-4" />
                    </button>

                    <AnimatePresence>
                      {userMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 12, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.96 }}
                          transition={{ duration: 0.18 }}
                          dir={isArabic ? "rtl" : "ltr"}
                          className={cn(
                            "surface-panel fixed top-[4.75rem] z-30 mt-0 w-[min(18rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] p-2",
                            "text-start",
                            "lg:absolute lg:right-0 lg:top-auto lg:mt-3 lg:w-[min(18rem,calc(100vw-2rem))] lg:max-w-none",
                            isArabic
                              ? "left-2 right-auto"
                              : "left-auto right-2",
                            isArabic ? "text-right" : "text-left",
                          )}
                        >
                          <div className="rounded-[22px] bg-[#F7F4EC] px-4 py-3">
                            <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A8162]">
                              {t("nav.signedIn")}
                            </p>
                            <p
                              className="mt-2 truncate text-sm font-semibold text-[#1E2519]"
                              dir="ltr"
                            >
                              {session.user.email}
                            </p>
                          </div>

                          <div className="mt-2 space-y-1">
                            {[
                              {
                                href: "/account",
                                icon: User,
                                label: t("nav.account"),
                              },
                              {
                                href: "/account/orders",
                                icon: Package,
                                label: t("nav.orders"),
                              },
                            ].map(({ href, icon: Icon, label }) => (
                              <Link
                                key={href}
                                href={href}
                                className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm text-[#4F5A48] transition-colors duration-200 hover:bg-[#EFF5E7] hover:text-[#273E1C]"
                              >
                                <Icon className="h-4 w-4" />
                                {label}
                              </Link>
                            ))}

                            {session.user.role === "ADMIN" && (
                              <Link
                                href="/admin"
                                className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm text-[#4F5A48] transition-colors duration-200 hover:bg-[#EFF5E7] hover:text-[#273E1C]"
                              >
                                <Settings className="h-4 w-4" />
                                {t("nav.adminDashboard")}
                              </Link>
                            )}

                            <button
                              onClick={() => signOut({ callbackUrl: "/" })}
                              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm text-[#C9571A] transition-colors duration-200 hover:bg-[#FCE9E2]"
                            >
                              <LogOut className="h-4 w-4" />
                              {t("nav.signOut")}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    aria-label={t("common.signIn")}
                    className="btn-outline-gold hidden sm:inline-flex home-login"
                  >
                    <User className="h-4 w-4 lg:hidden" /><span className="hidden lg:inline">{t("common.signIn")}</span>
                  </Link>
                )}
              </div>
            </div>

            {hasWhatsApp && <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className="home-whatsapp-mobile"><MessageCircle size={15} />{t('homeDesign.whatsapp')}</a>}

            <AnimatePresence>
              {mobileOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24 }}
                  dir={isArabic ? "rtl" : "ltr"}
                  id="storefront-desktop-menu"
                  className="storefront-nav-panel hidden overflow-hidden border-t border-[#EEE8DC] lg:block"
                >
                  <div className="storefront-menu-scroll grid gap-8 px-4 pb-5 pt-5 lg:grid-cols-[1.15fr_0.85fr] lg:px-6">
                    <div className="grid gap-2 sm:grid-cols-2">
                      {navLinks.map((link) => {
                        const active = pathname === link.href;
                        return (
                          <Link
                            key={link.href}
                            href={link.href}
                            onClick={() => setMobileOpen(false)}
                            className={cn(
                              "rounded-[22px] px-4 py-3 text-sm font-medium transition-colors duration-200",
                              active
                                ? "bg-[#F3F8E8] text-[#273E1C]"
                                : "bg-white/64 text-[#5B6455] hover:bg-[#F7F4EC] hover:text-[#1E2519]",
                            )}
                          >
                            {link.isCategory ? link.key : t(link.key)}
                          </Link>
                        );
                      })}
                    </div>

                    <div className="surface-olive p-5">
                      <p className="text-[10px] uppercase tracking-[0.26em] text-[#6C8349]">
                        {t("nav.brandNoteLabel")}
                      </p>
                      <p className="mt-3 max-w-sm text-sm leading-7 text-[#43503E]">
                        {t("nav.brandNote")}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <VisitStoreCTA variant="solid" showArrow />
                        <button
                          onClick={() => { setSearchLoaded(true); setSearchOpen(true); }}
                          className="btn-gold"
                        >
                          {t("common.search")}
                        </button>
                        {!session && (
                          <Link href="/login" className="btn-outline-gold">
                            {t("common.signIn")}
                          </Link>
                        )}
                        <LanguageSwitcher />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {mobileOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24 }}
                  dir={isArabic ? "rtl" : "ltr"}
                  id="storefront-mobile-menu"
                  className="storefront-nav-panel overflow-hidden border-t border-[#EEE8DC] lg:hidden"
                >
                  <div className="storefront-menu-scroll max-h-[min(72vh,38rem)] overflow-y-auto overscroll-contain px-3 pb-4 pt-3 sm:px-5 sm:pb-6">
                    <div className="flex items-center justify-between border-b border-[#EEE8DC] px-1 pb-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#7A8162]">
                        {t("nav.menu")}
                      </p>
                      <div className="storefront-menu-actions flex items-center gap-2">
                        <LanguageSwitcher />
                        <Link
                          href="/wishlist"
                          onClick={() => setMobileOpen(false)}
                          className="nav-icon-btn"
                          aria-label={t("nav.wishlist")}
                        >
                          <Heart className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setMobileOpen(false)}
                          className="nav-icon-btn !h-9 !w-9"
                          aria-label={t("promo.close")}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <section className="pt-4">
                      <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B9894B]">
                        {t("nav.shop")}
                      </p>
                      <div className="mt-2 grid gap-1.5">
                        {staticNavLinks.map((link) => {
                          const active = pathname === link.href;
                          return (
                            <Link
                              key={link.href}
                              href={link.href}
                              onClick={() => setMobileOpen(false)}
                              className={cn(
                                "flex min-h-12 items-center rounded-2xl px-4 py-3 text-sm font-medium transition-colors duration-200",
                                active
                                  ? "bg-[#F3F8E8] text-[#273E1C]"
                                  : "text-[#4F594B] hover:bg-[#F7F4EC] hover:text-[#1E2519]",
                              )}
                            >
                              {t(link.key)}
                            </Link>
                          );
                        })}
                      </div>
                    </section>

                    {visibleCategories.length > 0 && (
                      <section className="mt-6 border-t border-[#EEE8DC] pt-5">
                        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B9894B]">
                          {t("common.exploreCollections")}
                        </p>
                        <div className="mt-2 space-y-1.5">
                          {visibleCategories.map((category) => {
                            const children = category.children ?? [];
                            const expanded = expandedCategoryIds.includes(
                              category.id,
                            );
                            const categoryHref = `/shop/${encodeURIComponent(category.slug)}`;
                            const active = pathname === categoryHref;

                            return (
                              <div
                                key={category.id}
                                className="overflow-hidden rounded-2xl border border-[#EEE8DC] bg-white/55"
                              >
                                <div className="flex min-h-12 items-center">
                                  <Link
                                    href={categoryHref}
                                    onClick={() => setMobileOpen(false)}
                                    className={cn(
                                      "min-w-0 flex-1 truncate px-4 py-3 text-sm font-medium",
                                      active
                                        ? "text-[#273E1C]"
                                        : "text-[#4F594B]",
                                    )}
                                  >
                                    {category.name}
                                  </Link>
                                  {children.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedCategoryIds((current) =>
                                          current.includes(category.id)
                                            ? current.filter(
                                                (id) => id !== category.id,
                                              )
                                            : [...current, category.id],
                                        )
                                      }
                                      className="flex h-11 w-12 shrink-0 items-center justify-center text-[#6C8349]"
                                      aria-expanded={expanded}
                                      aria-controls={"storefront-category-" + category.id}
                                      aria-label={category.name}
                                    >
                                      <ChevronDown
                                        className={cn(
                                          "h-4 w-4 transition-transform duration-200",
                                          expanded && "rotate-180",
                                        )}
                                      />
                                    </button>
                                  )}
                                </div>
                                {expanded && (
                                  <div id={"storefront-category-" + category.id} className="border-t border-[#EEE8DC] bg-[#FAF8F2] px-3 py-2">
                                    {children.map((child) => (
                                      <Link
                                        key={child.id}
                                        href={`/shop/${encodeURIComponent(child.slug)}`}
                                        onClick={() => setMobileOpen(false)}
                                        className="flex min-h-11 items-center rounded-xl px-3 py-2 text-sm text-[#68725F] transition-colors hover:bg-white hover:text-[#273E1C]"
                                      >
                                        {child.name}
                                      </Link>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    <div className="surface-olive mt-6 p-5">
                      <p className="text-[10px] uppercase tracking-[0.26em] text-[#6C8349]">
                        {t("nav.brandNoteLabel")}
                      </p>
                      <p className="mt-3 text-sm leading-7 text-[#43503E]">
                        {t("nav.brandNote")}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <VisitStoreCTA variant="solid" showArrow />
                        <button
                          onClick={() => { setSearchLoaded(true); setSearchOpen(true); }}
                          className="btn-gold"
                        >
                          {t("common.search")}
                        </button>
                        {!session && (
                          <Link
                            href="/login"
                            onClick={() => setMobileOpen(false)}
                            className="btn-outline-gold"
                          >
                            {t("common.signIn")}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </nav>

      {cartLoaded && <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />}
      {searchLoaded && <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </>
  );
}
