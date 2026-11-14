'use client';

import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { categoriesApi } from '@/lib/api';
import { localizeApiData } from '@/lib/i18n/localized';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function usePublicCategories() {
  const { i18n } = useTranslation();
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const query = useQuery({
    queryKey: ['categories'],
    queryFn: categoriesApi.listPublic,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    select: data => localizeApiData(data, i18n.resolvedLanguage),
  });
  // A late-hydrating observer must not see cache data absent from its server HTML.
  return {
    ...query,
    data: mounted ? query.data : undefined,
    isLoading: mounted ? query.isLoading : true,
    isError: mounted ? query.isError : false,
  };
}
