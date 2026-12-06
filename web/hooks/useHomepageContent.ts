'use client';
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { api, ApiRequestConfig } from '@/lib/api';
import { HomepageContent, mergeHomepageContent } from '@/lib/homepageContent';

export const homepageContentKey = ['homepage-content'];
const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
export async function fetchHomepageContent() {
  // The shared interceptor already unwraps response.data.
  const data = await api.get<
    Partial<HomepageContent>,
    Partial<HomepageContent>
  >('/content/homepage', {
    publicRequest: true,
    skipLocalization: true,
  } as ApiRequestConfig);
  return mergeHomepageContent(data);
}
export function useHomepageContent() {
  const mounted = useSyncExternalStore(
    subscribe,
    clientSnapshot,
    serverSnapshot,
  );
  const query = useQuery({
    queryKey: homepageContentKey,
    queryFn: fetchHomepageContent,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  // A section can hydrate after another observer has populated the shared cache.
  // Its first client render must still match the default content in its server HTML.
  return { ...query, data: mounted ? query.data : undefined };
}
