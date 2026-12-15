import { NextResponse } from 'next/server';
import { assertMutationOrigin, HttpError, mapRow, query, readJson, route, validateId } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { updateMapSchema } from '@/lib/validation';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return route(async () => {
    const user = await requireUser();
    const id = validateId((await context.params).id);
    const result = await query('SELECT * FROM maps WHERE id = $1 AND user_id = $2', [id, user.id]);
    if (!result.rows[0]) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
    return NextResponse.json(mapRow(result.rows[0]), { headers: { 'Cache-Control': 'no-store' } });
  });
}

export async function PUT(request: Request, context: Context) {
  return route(async () => {
    const user = await requireUser();
    const id = validateId((await context.params).id);
    const input = updateMapSchema.parse(await readJson(request));
    if (input.folderId) {
      const folder = await query('SELECT id FROM folders WHERE id = $1 AND user_id = $2', [input.folderId, user.id]);
      if (!folder.rows[0]) throw new HttpError(400, 'That folder no longer exists. Choose another folder and try again.', 'FOLDER_NOT_FOUND');
    }
    const result = await query('UPDATE maps SET title = $3, folder_id = $4, document = $5::jsonb, revision = revision + 1, updated_at = now() WHERE id = $1 AND user_id = $2 AND revision = $6 RETURNING *', [id, user.id, input.title, input.folderId, JSON.stringify(input.document), input.revision]);
    if (!result.rows[0]) {
      const existing = await query('SELECT id FROM maps WHERE id = $1 AND user_id = $2', [id, user.id]);
      if (!existing.rows[0]) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
      throw new HttpError(409, 'This map changed in another tab. Reload the latest version or save your changes as a copy.', 'REVISION_CONFLICT');
    }
    return NextResponse.json(mapRow(result.rows[0]));
  });
}

export async function DELETE(request: Request, context: Context) {
  return route(async () => {
    assertMutationOrigin(request);
    const user = await requireUser();
    const id = validateId((await context.params).id);
    const result = await query('DELETE FROM maps WHERE id = $1 AND user_id = $2 RETURNING id', [id, user.id]);
    if (!result.rowCount) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
    return new Response(null, { status: 204 });
  });
}
