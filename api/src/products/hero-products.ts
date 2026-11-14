import { Prisma } from '@prisma/client';

export const heroProductSelect = {
  id: true, slug: true, categoryId: true,
  name: true, name_ar: true,
  shortDesc: true, shortDesc_ar: true,
  description: true, description_ar: true,
  basePrice: true, comparePrice: true, isFeatured: true, images: true,
  variants: { take: 1, orderBy: { price: 'asc' }, select: { price: true } },
} satisfies Prisma.ProductSelect;

type HeroProduct = Prisma.ProductGetPayload<{ select: typeof heroProductSelect }>;

export function selectHeroProducts(products: HeroProduct[]) {
  // Preserve the original newest-100 window, image filtering and category choices.
  // Taking only three rows in SQL would silently remove category representatives.
  const selected = new Set(products.filter(product => product.images[0]).slice(0, 3).map(product => product.id));
  const categories = new Set<string>();
  const illustratedCategories = new Set<string>();
  for (const product of products) {
    if (!categories.has(product.categoryId)) {
      categories.add(product.categoryId);
      selected.add(product.id);
    }
    if (product.images[0] && !illustratedCategories.has(product.categoryId)) {
      illustratedCategories.add(product.categoryId);
      selected.add(product.id);
    }
  }
  return products.filter(product => selected.has(product.id)).map(product => ({
    ...product,
    images: product.images.slice(0, 1),
  }));
}
