export type CurationKind = 'selections' | 'rituels';
export interface CuratedGroup {
  id: string;
  kind: 'SELECTION' | 'RITUAL';
  slug: string;
  title: string;
  title_ar: string;
  description: string;
  description_ar: string;
  image: string;
  isActive?: boolean;
  sortOrder: number;
  updatedAt: string;
  _count?: { products: number };
  products?: {
    productId: string;
    position: number;
    product: {
      id: string;
      name: string;
      name_ar?: string;
      isActive: boolean;
      deletedAt?: string | null;
    };
  }[];
}
export type CurationInput = Pick<
  CuratedGroup,
  'title' | 'title_ar' | 'description' | 'description_ar' | 'slug' | 'image'
> & { isActive: boolean; productIds: string[] };
