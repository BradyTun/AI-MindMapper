import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { mapRow, query, readJson, route } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { createMapSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return route(async () => {
    const user = await requireUser();
    const input = createMapSchema.parse(await readJson(request));
    if (input.folderId) {
      const folder = await query('SELECT id FROM folders WHERE id = $1 AND user_id = $2', [input.folderId, user.id]);
      if (!folder.rows[0]) return NextResponse.json({ error: 'That folder no longer exists. Choose another folder and try again.', code: 'FOLDER_NOT_FOUND' }, { status: 400 });
    }
    const result = await query('INSERT INTO maps (id, user_id, title, folder_id, document) VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *', [randomUUID(), user.id, input.title, input.folderId, JSON.stringify(input.document)]);
    return NextResponse.json(mapRow(result.rows[0]), { status: 201 });
  });
}
