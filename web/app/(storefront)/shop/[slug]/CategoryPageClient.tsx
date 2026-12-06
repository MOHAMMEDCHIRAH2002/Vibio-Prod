'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import ShopCatalogue from '@/components/shop/ShopCatalogue';
import { categoriesApi } from '@/lib/api';

interface Props {
  category: any;
}

export default function CategoryPageClient({
  category: initialCategory,
}: Props) {
  const router = useRouter();
  const { data: category = initialCategory } = useQuery({
    queryKey: ['category', initialCategory.slug],
    queryFn: () => categoriesApi.bySlug(initialCategory.slug),
    initialData: initialCategory,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (category.slug !== initialCategory.slug) {
      router.replace(`/shop/${encodeURIComponent(category.slug)}`);
    }
  }, [category.slug, initialCategory.slug, router]);

  return <ShopCatalogue category={category} />;
}
