import fr from './i18n/locales/fr.json';
import ar from './i18n/locales/ar.json';
import type { i18n } from 'i18next';

export interface SiteContent {
  revision: number;
  translations: { fr: Record<string, string>; ar: Record<string, string> };
}
export interface SiteContentEntry {
  key: string;
  fr: string;
  ar: string;
  kind?: string;
  shared?: boolean;
}
export interface SiteContentChange {
  key: string;
  fr?: string | null;
  ar?: string | null;
}
export const emptySiteContent: SiteContent = {
  revision: 0,
  translations: { fr: {}, ar: {} },
};
export const siteContentKey = ['site-content'];
export async function fetchSiteContent(): Promise<SiteContent> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/content/site`,
    { cache: 'no-store' },
  );
  if (!response.ok) throw new Error('Unable to load site content');
  return response.json();
}
export function storefrontResources(base: object, overrides: Record<string, string>) {
  const result = JSON.parse(JSON.stringify(base));
  for (const [key, value] of Object.entries(overrides)) {
    const parts = key.split('.');
    if (
      parts.some((part) =>
        ['__proto__', 'constructor', 'prototype'].includes(part),
      )
    )
      continue;
    let object = result;
    for (const part of parts.slice(0, -1)) object = object[part] ??= {};
    object[parts[parts.length - 1]] = value;
  }
  return result;
}
export function installSiteContent(instance: i18n, content: SiteContent) {
  for (const [lang, base] of [
    ['fr', fr],
    ['ar', ar],
  ] as const) {
    instance.removeResourceBundle(lang, 'storefront');
    instance.addResourceBundle(
      lang,
      'storefront',
      storefrontResources(base, content.translations[lang]),
      true,
      true,
    );
  }
}
