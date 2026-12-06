'use client';

import { startTransition, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  emptySiteContent,
  fetchSiteContent,
  installSiteContent,
  siteContentKey,
  type SiteContent,
} from '@/lib/siteContent';
import { usePathname } from 'next/navigation';
import { I18nextProvider } from 'react-i18next';
import i18n, {
  applyDocumentDirection,
  getStoredLanguage,
  scopeFromPath,
  type Language,
} from '@/lib/i18n/config';

/**
 * Wraps the app with the i18next instance. Initial render uses the default
 * language (fr) so server and client HTML match; the persisted language is
 * applied after mount. Storefront and admin keep INDEPENDENT languages —
 * navigating between the two scopes re-applies that scope's stored language.
 */
export default function I18nProvider({
  children,
  initialContent = emptySiteContent,
}: {
  children: React.ReactNode;
  initialContent?: SiteContent;
}) {
  const pathname = usePathname();
  const admin = scopeFromPath(pathname) === 'admin';
  const [instance, setInstance] = useState(() => {
    const scoped = i18n.cloneInstance({ forkResourceStore: true });
    installSiteContent(scoped, initialContent);
    return scoped;
  });
  const content = useQuery({
    queryKey: siteContentKey,
    queryFn: fetchSiteContent,
    initialData: initialContent,
    // An ISR response can contain the previous revision during regeneration.
    // Check the API immediately on a new visit instead of marking it fresh.
    initialDataUpdatedAt: 0,
    enabled: !admin,
    staleTime: 30000,
    refetchInterval: admin ? false : 60000,
    retry: false,
  });
  useEffect(() => {
    if (content.data) installSiteContent(instance, content.data);
  }, [content.data, instance]);

  useEffect(() => {
    const sync = (lng: string) => {
      applyDocumentDirection(lng as Language);
      // The API localization helper uses the shared language, but never CMS copy.
      void i18n.changeLanguage(lng);
    };
    instance.on('languageChanged', sync);

    const scope = scopeFromPath(pathname);
    const stored = getStoredLanguage(scope);

    if (stored !== instance.resolvedLanguage) {
      // Keep the server's French snapshot intact until deferred boundaries
      // hydrate. Mutating that instance here causes Arabic hydration errors.
      const localized = instance.cloneInstance({
        forkResourceStore: true,
        lng: stored,
      });
      startTransition(() => setInstance(localized));
      sync(stored);
    } else {
      applyDocumentDirection(stored);
    }

    return () => {
      instance.off('languageChanged', sync);
    };
  }, [pathname, instance]);

  return (
    <I18nextProvider
      i18n={instance}
      defaultNS={admin ? 'translation' : 'storefront'}
    >
      {children}
    </I18nextProvider>
  );
}
