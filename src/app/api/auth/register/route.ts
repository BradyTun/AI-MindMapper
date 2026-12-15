import { NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '@/lib/auth';
import { readJson, route, query, HttpError } from '@/lib/db';
import { createSession } from '@/lib/session';

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(200).transform(v => v.toLowerCase()),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  return route(async () => {
    const input = schema.parse(await readJson(request));
    const existing = await query('SELECT id FROM users WHERE email = $1', [input.email]);
    if (existing.rows[0]) throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
    const result = await query<{ id: string; email: string; name: string; created_at: Date }>(
      'INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, email, name, created_at',
      [randomUUID(), input.email, input.name, hashPassword(input.password)],
    );
    const user = result.rows[0];
    await createSession(user.id);
    return NextResponse.json({ id: user.id, email: user.email, name: user.name, createdAt: new Date(user.created_at).toISOString() }, { status: 201 });
  });
}
