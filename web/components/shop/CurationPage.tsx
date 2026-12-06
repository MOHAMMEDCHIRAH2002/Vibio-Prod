import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { SERVER_API_URL } from '@/lib/serverApiUrl';
import { localizeServerData } from '@/lib/i18n/server';
import type { CuratedGroup, CurationKind } from '@/lib/curations';
import CurationCatalogue from './CurationCatalogue';

const getGroup = cache(
  async (kind: CurationKind, slug: string): Promise<CuratedGroup | null> => {
    const response = await fetch(
      `${SERVER_API_URL}/api/curations/${kind}/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Unable to load collection');
    return response.json();
  },
);
export async function curationMetadata(
  kind: CurationKind,
  slug: string,
): Promise<Metadata> {
  const group = await getGroup(kind, slug);
  if (!group) return { robots: { index: false } };
  const localized = localizeServerData({
    name: group.title,
    name_ar: group.title_ar,
    description: group.description,
    description_ar: group.description_ar,
  });
  return {
    title: localized.name,
    description: localized.description || undefined,
    alternates: { canonical: `/${kind}/${group.slug}` },
  };
}
export default async function CurationPage({
  kind,
  slug,
}: {
  kind: CurationKind;
  slug: string;
}) {
  const group = await getGroup(kind, slug);
  if (!group) notFound();
  return <CurationCatalogue group={localizeServerData(group)} kind={kind} />;
}
