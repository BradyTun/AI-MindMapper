import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { folderRow, query, readJson, route } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { folderSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return route(async () => {
    const user = await requireUser();
    const { name } = folderSchema.parse(await readJson(request));
    const result = await query('INSERT INTO folders (id, user_id, name) VALUES ($1, $2, $3) RETURNING *', [randomUUID(), user.id, name]);
    return NextResponse.json(folderRow(result.rows[0]), { status: 201 });
  });
}
