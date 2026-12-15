import { redirect } from 'next/navigation';
import { getUser } from '@/lib/session';
import { SettingsView } from '@/components/settings';

export default async function SettingsPage() {
  const user = await getUser();
  if (!user) redirect('/login');
  return <SettingsView user={user} />;
}
