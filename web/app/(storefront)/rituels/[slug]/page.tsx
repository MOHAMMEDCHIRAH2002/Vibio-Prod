import CurationPage, { curationMetadata } from '@/components/shop/CurationPage';
export const dynamic = 'force-dynamic';
export function generateMetadata({ params }: { params: { slug: string } }) {
  return curationMetadata('rituels', params.slug);
}
export default function Page({ params }: { params: { slug: string } }) {
  return <CurationPage kind="rituels" slug={params.slug} />;
}
