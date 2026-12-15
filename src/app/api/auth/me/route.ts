import { NextResponse } from 'next/server';
import { route } from '@/lib/db';
import { getUser } from '@/lib/session';

export async function GET() {
  return route(async () => {
    const user = await getUser();
    return NextResponse.json({ user });
  });
}
