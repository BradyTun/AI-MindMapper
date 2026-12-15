import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { hashToken, newSessionToken } from './auth';
import { HttpError, query } from './db';

const COOKIE = 'km_session';
const SESSION_DAYS = 30;

export type AuthUser = { id: string; email: string; name: string; createdAt: string };

export async function getUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const result = await query<{ id: string; email: string; name: string; created_at: Date }>(
    `SELECT u.id, u.email, u.name, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() LIMIT 1`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, createdAt: new Date(row.created_at).toISOString() };
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getUser();
  if (!user) throw new HttpError(401, 'Please sign in.', 'UNAUTHORIZED');
  return user;
}

export async function createSession(userId: string) {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await query('INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)', [randomUUID(), userId, hashToken(token), expiresAt.toISOString()]);
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: expiresAt });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]).catch(() => {});
  jar.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: new Date(0) });
}

export function unauthorized() {
  return NextResponse.json({ error: 'Please sign in.', code: 'UNAUTHORIZED' }, { status: 401 });
}
