"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m as motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, Heart, LogOut, Menu, Package, Search, Settings, ShoppingCart, User, X } from "lucide-react";
import dynamic from "next/dynamic";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import BrandLogo from "@/components/common/BrandLogo";
import ServiceHighlights from "@/components/home/ServiceHighlights";
import { usePublicCategories } from "@/hooks/usePublicCategories";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import { categoriesWithProducts } from "@/lib/categoryUtils";
import { cn } from "@/lib/utils";
import styles from "./Navbar.module.css";

const CartDrawer = dynamic(() => import("@/components/shop/CartDrawer"));
const SearchModal = dynamic(() => import("@/components/common/SearchModal"));
const staticNavLinks = [
  { href: "/about", key: "nav.about" },
  { href: "/contact", key: "nav.contact" },
  { href: "/blog", key: "admin.blog" },
];

export default function Navbar() {
  const { data: categories, isLoading, isError } = usePublicCategories();
  const visibleCategories = useMemo(() => categoriesWithProducts(categories ?? []), [categories]);
  const { t, i18n } = useTranslation();
  const isArabic = i18n.resolvedLanguage?.startsWith("ar") ?? false;
  const pathname = usePathname();
  const previousPathRef = useRef(pathname);
  const { data: session } = useSession();
  const { itemCount } = useCart();
  const { wishlist } = useWishlist();
  const wishlistCount = Array.isArray(wishlist) ? wishlist.length : 0;
  const reducedMotion = useReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTop, setMenuTop] = useState(0);
  const [isDrawer, setIsDrawer] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const toggleMenu = () => {
    setMenuTop(navRef.current?.getBoundingClientRect().bottom ?? 0);
    setMenuOpen(value => !value);
    setUserMenuOpen(false);
  };
  const openSearch = () => { setSearchLoaded(true); setSearchOpen(true); closeMenu(); setUserMenuOpen(false); };
  const openCart = () => { setCartLoaded(true); setCartOpen(true); closeMenu(); setUserMenuOpen(false); };

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsDrawer(breakpoint.matches);
    update();
    breakpoint.addEventListener("change", update);
    return () => breakpoint.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!menuOpen || isDrawer) return;
    const updatePosition = () => setMenuTop(navRef.current?.getBoundingClientRect().bottom ?? 0);
    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    if (navRef.current) observer.observe(navRef.current);
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", updatePosition);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", updatePosition);
    };
  }, [menuOpen, isDrawer]);

  useEffect(() => {
    if (!menuOpen || !isDrawer) return;
    const trigger = menuButtonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => drawerCloseRef.current?.focus());
    const containFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const focusable = Array.from(menuPanelRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])
        .filter(element => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !menuPanelRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !menuPanelRef.current?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", containFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", containFocus);
      trigger?.focus();
    };
  }, [menuOpen, isDrawer]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (previousPathRef.current !== pathname) {
      setMenuOpen(false);
      setUserMenuOpen(false);
    }
    previousPathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen && !userMenuOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) {
        setMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setUserMenuOpen(false);
        if (menuOpen) menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [menuOpen, userMenuOpen]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <ServiceHighlights compact />
      <nav ref={navRef} dir={isArabic ? "rtl" : "ltr"} aria-label={t("nav.menu")}
        className={cn("home-navbar", styles.navbar)} data-scrolled={scrolled}>
        <div className={styles.container}>
          <div className={styles.row}>
            <div className={styles.brand}>
              <button ref={menuButtonRef} type="button" className={styles.menuButton}
                onClick={toggleMenu}
                aria-label={t("nav.menu")} aria-expanded={menuOpen} aria-controls="storefront-menu">
                {menuOpen ? <X size={21} /> : <Menu size={21} />}
              </button>
              <Link href="/" onClick={closeMenu} className={styles.logo}>
                <BrandLogo className={styles.logoImage} sizes="(min-width: 1024px) 160px, 120px" priority trimPadding />
              </Link>
            </div>
            <Link href="/shop" onClick={closeMenu} className={styles.boutique}
              aria-current={isActive("/shop") ? "page" : undefined}>{t("nav.shop")}</Link>
            <div className={styles.searchArea}>
              <button type="button" onClick={openSearch} aria-label={t("nav.openSearch")} className={styles.search}>
                <Search size={18} /><span>{t("nav.searchPlaceholder")}</span>
              </button>
            </div>
            <div className={styles.actions}>
              <button type="button" onClick={openSearch} aria-label={t("nav.openSearch")}
                className={cn("nav-icon-btn", styles.mobileSearch)}><Search size={20} /></button>
              <LanguageSwitcher fullLabels className={styles.languages} />
              {session ? (
                <div className="relative z-20 block">
                  <button
                    onClick={() => { setUserMenuOpen((value) => !value); setMenuOpen(false); }}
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
                        className={styles.accountDropdown}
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
                  className="nav-icon-btn home-login"
                >
                  <User className="h-4 w-4" />
                </Link>
              )}
              <Link href="/wishlist" onClick={closeMenu} aria-label={t("nav.wishlist")}
                className="nav-icon-btn relative">
                <Heart size={20} />
                {wishlistCount > 0 && <span className={styles.badge}>{wishlistCount > 9 ? "9+" : wishlistCount}</span>}
              </Link>
              <button type="button" onClick={openCart} className="nav-icon-btn relative" aria-label={t("nav.openCart")}>
                <ShoppingCart size={20} />
                {itemCount > 0 && <span className={styles.badge}>{itemCount > 9 ? "9+" : itemCount}</span>}
              </button>
            </div>

          </div>
        </div>
        <AnimatePresence>
          {menuOpen && (
            <motion.div id="storefront-menu" ref={menuPanelRef} className={styles.menuPanel}
              style={isDrawer ? undefined : { top: menuTop, maxHeight: `calc(100dvh - ${menuTop}px)` }}
              role={isDrawer ? "dialog" : undefined} aria-modal={isDrawer ? true : undefined} aria-label={t("nav.menu")}
              initial={isDrawer ? { x: reducedMotion ? 0 : isArabic ? "100%" : "-100%", opacity: 1 } : { opacity: 0, y: reducedMotion ? 0 : -6 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={isDrawer ? { x: reducedMotion ? 0 : isArabic ? "100%" : "-100%", opacity: reducedMotion ? 0 : 1 } : { opacity: 0, y: reducedMotion ? 0 : -6 }}
              transition={{ duration: reducedMotion ? 0 : 0.22, ease: "easeOut" }}>
              <div className={styles.drawerHeader}>
                <Link href="/" onClick={closeMenu} aria-label="VIBIO">
                  <BrandLogo className={styles.drawerLogo} sizes="120px" trimPadding />
                </Link>
                <button type="button" ref={drawerCloseRef} className={styles.drawerClose}
                  aria-label={t("promo.close")} onClick={closeMenu}><X size={22} /></button>
              </div>
              <div className={styles.menuContent}>
                <Link href="/shop" onClick={closeMenu} className={styles.drawerShopLink}
                  aria-current={isActive("/shop") ? "page" : undefined}>{t("nav.shop")}</Link>
                <section className={styles.collections} aria-labelledby="storefront-categories-heading" aria-busy={isLoading}>
                  <h2 id="storefront-categories-heading" className={styles.sectionHeading}>{t("homeDesign.univers")}</h2>
                  {isLoading ? (
                    <div role="status" aria-label={t("common.loading")}>
                      {Array.from({length: 3}, (_, index) => <div key={index} className={styles.skeleton} />)}
                    </div>
                  ) : isError ? (
                    <p role="status" className={styles.menuStatus}>{t("hero.loadError")}</p>
                  ) : visibleCategories.length === 0 ? (
                    <p className={styles.menuStatus}>{t("hero.emptyCategories")}</p>
                  ) : (
                    <ul className={styles.categoryList}>
                      {visibleCategories.map(category => {
                        const categoryHref = `/shop/${encodeURIComponent(category.slug)}`;
                        const expanded = expandedCategoryIds.includes(category.id);
                        return (
                          <li key={category.id} className={styles.categoryGroup}>
                            <div className={styles.categoryRow}>
                              <Link href={categoryHref} onClick={closeMenu} className={styles.categoryLink}
                                aria-current={isActive(categoryHref) ? "page" : undefined}>{category.name}</Link>
                              {!!category.children?.length && (
                                <button type="button" className={styles.categoryToggle} aria-label={category.name}
                                  aria-expanded={expanded} aria-controls={"storefront-children-" + category.id}
                                  onClick={() => setExpandedCategoryIds(current => current.includes(category.id)
                                    ? current.filter(id => id !== category.id) : [...current, category.id])}>
                                  <ChevronDown size={17} className={expanded ? styles.rotated : ""} />
                                </button>
                              )}
                            </div>
                            {!!category.children?.length && (
                              <ul id={"storefront-children-" + category.id}
                                className={cn(styles.categoryChildren, expanded && styles.expanded)}>
                                {category.children.map(child => {
                                  const childHref = `/shop/${encodeURIComponent(child.slug)}`;
                                  return <li key={child.id}>
                                    <Link href={childHref} onClick={closeMenu}
                                      aria-current={isActive(childHref) ? "page" : undefined}>{child.name}</Link>
                                  </li>;
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
                <section className={styles.menuPages} aria-labelledby="storefront-pages-heading">
                  <h2 id="storefront-pages-heading" className={styles.sectionHeading}>VIBIO</h2>
                  <ul className={styles.pageLinks}>
                    {staticNavLinks.map(link => (
                      <li key={link.href}>
                        <Link href={link.href} onClick={closeMenu}
                          aria-current={isActive(link.href) ? "page" : undefined}>{t(link.key)}</Link>
                      </li>
                    ))}
                  </ul>
                </section>
                <div className={styles.drawerLanguage}>
                  <LanguageSwitcher fullLabels className={styles.languages} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
      <AnimatePresence>
        {menuOpen && isDrawer && <motion.div className={styles.drawerBackdrop} aria-hidden="true"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.2 }} />}
      </AnimatePresence>
      {cartLoaded && <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />}
      {searchLoaded && <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </>
  );
}
