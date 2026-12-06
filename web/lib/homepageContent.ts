import fr from './i18n/locales/fr.json';
import ar from './i18n/locales/ar.json';

export interface HomepageItem {
  enabled: boolean;
  title: string;
  title_ar: string;
  href: string;
  image?: string;
}
export interface HomepageSection {
  enabled: boolean;
  title: string;
  title_ar: string;
  subtitle?: string;
  subtitle_ar?: string;
  items: HomepageItem[];
}
export interface HomepageContent {
  announcement: HomepageSection;
  selections: HomepageSection;
  rituals: HomepageSection;
}
const item = (
  title: string,
  title_ar: string,
  href = '',
  image = '',
): HomepageItem => ({ enabled: true, title, title_ar, href, image });
export const homepageDefaults: HomepageContent = {
  announcement: {
    enabled: true,
    title: '',
    title_ar: '',
    items: [
      item(fr.homeDesign.curated, ar.homeDesign.curated, '/shop'),
      item(fr.homeDesign.delivery, ar.homeDesign.delivery, '/shop'),
      item(fr.homeDesign.boutique, ar.homeDesign.boutique, '/store'),
    ],
  },
  selections: {
    enabled: true,
    title: fr.catalogueDesign.selections,
    title_ar: ar.catalogueDesign.selections,
    subtitle: fr.catalogueDesign.selectionsSubtitle,
    subtitle_ar: ar.catalogueDesign.selectionsSubtitle,
    items: [],
  },
  rituals: {
    enabled: true,
    title: fr.catalogueDesign.rituals,
    title_ar: ar.catalogueDesign.rituals,
    items: [],
  },
};
export function mergeHomepageContent(
  data?: Partial<HomepageContent>,
): HomepageContent {
  return { ...homepageDefaults, ...data };
}
export function contentText(
  value: { title: string; title_ar?: string },
  arabic: boolean,
) {
  return (arabic && value.title_ar) || value.title;
}
