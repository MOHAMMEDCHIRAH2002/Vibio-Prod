import 'server-only';
import { SERVER_API_URL } from './serverApiUrl';
import { emptySiteContent, type SiteContent } from './siteContent';
import { storefrontResources } from './siteContent';
import { getServerLanguage } from './i18n/server';
import fr from './i18n/locales/fr.json';
import ar from './i18n/locales/ar.json';

export async function getStorefrontCopy() {
  const lang = getServerLanguage();
  const content = await getSiteContent();
  return storefrontResources(
    lang === 'ar' ? ar : fr,
    content.translations[lang],
  );
}

export async function getSiteContent(): Promise<SiteContent> {
  try {
    const response = await fetch(`${SERVER_API_URL}/api/content/site`, {
      next: { revalidate: 30, tags: ['site-content'] },
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return response.json();
  } catch {
    /* Existing copy remains available while the API is offline. */
  }
  return emptySiteContent;
}
