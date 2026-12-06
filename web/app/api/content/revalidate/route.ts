import { getServerSession } from 'next-auth';
import { revalidatePath, revalidateTag } from 'next/cache';
import { authOptions } from '@/lib/auth';

export async function POST() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== 'ADMIN')
    return Response.json({ message: 'Admin access required' }, { status: 403 });
  revalidateTag('site-content');
  revalidatePath('/', 'layout');
  return Response.json({ success: true });
}
