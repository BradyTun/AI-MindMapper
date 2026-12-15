import { NextResponse } from 'next/server';
import { route } from '@/lib/db';
import { clearSession } from '@/lib/session';

export async function POST() {
  return route(async () => {
    await clearSession();
    return NextResponse.json({ ok: true });
  });
}
