import { NextResponse } from 'next/server';
import { z } from 'zod';
import { route, readJson, query, HttpError } from '@/lib/db';
import { requireUser, clearSession } from '@/lib/session';
import { hashPassword, verifyPassword } from '@/lib/auth';

const schema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  currentPassword: z.string().min(1).max(200).optional(),
  newPassword: z.string().min(8).max(200).optional(),
});

export async function PATCH(request: Request) {
  return route(async () => {
    const user = await requireUser();
    const input = schema.parse(await readJson(request));
    if (input.name) await query('UPDATE users SET name = $2 WHERE id = $1', [user.id, input.name]);
    if (input.newPassword) {
      if (!input.currentPassword) throw new HttpError(400, 'Current password is required.', 'VALIDATION_ERROR');
      const row = (await query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [user.id])).rows[0];
      if (!row || !verifyPassword(input.currentPassword, row.password_hash)) throw new HttpError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
      await query('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, hashPassword(input.newPassword)]);
    }
    const updated = (await query<{ id: string; email: string; name: string; created_at: Date }>('SELECT id,email,name,created_at FROM users WHERE id=$1',[user.id])).rows[0];
    return NextResponse.json({ id: updated.id, email: updated.email, name: updated.name, createdAt: new Date(updated.created_at).toISOString() });
  });
}

export async function DELETE() {
  return route(async () => {
    const user = await requireUser();
    await query('DELETE FROM users WHERE id = $1', [user.id]);
    await clearSession();
    return NextResponse.json({ ok: true });
  });
}
