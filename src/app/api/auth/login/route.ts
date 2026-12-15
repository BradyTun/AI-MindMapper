import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyPassword } from '@/lib/auth';
import { readJson, route, query, HttpError } from '@/lib/db';
import { createSession } from '@/lib/session';

const schema = z.object({
  email: z.string().trim().email().max(200).transform(v => v.toLowerCase()),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  return route(async () => {
    const input = schema.parse(await readJson(request));
    const result = await query<{ id: string; email: string; name: string; created_at: Date; password_hash: string }>(
      'SELECT id, email, name, created_at, password_hash FROM users WHERE email = $1', [input.email]
    );
    const user = result.rows[0];
    if (!user || !verifyPassword(input.password, user.password_hash)) throw new HttpError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    await createSession(user.id);
    return NextResponse.json({ id: user.id, email: user.email, name: user.name, createdAt: new Date(user.created_at).toISOString() });
  });
}
