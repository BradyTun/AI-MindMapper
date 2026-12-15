import { redirect } from 'next/navigation';
import { getUser } from '@/lib/session';
import { LibraryView } from '@/components/library';

export default async function AppPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <LibraryView user={user} />;
}
