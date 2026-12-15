import { NextResponse } from 'next/server';
import { assertMutationOrigin, folderRow, HttpError, query, readJson, route, transaction, validateId } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { folderSchema } from '@/lib/validation';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  return route(async () => {
    const user = await requireUser();
    const id = validateId((await context.params).id);
    const { name } = folderSchema.parse(await readJson(request));
    const result = await query('UPDATE folders SET name = $3 WHERE id = $1 AND user_id = $2 RETURNING *', [id, user.id, name]);
    if (!result.rows[0]) throw new HttpError(404, 'This folder no longer exists.', 'FOLDER_NOT_FOUND');
    return NextResponse.json(folderRow(result.rows[0]));
  });
}

export async function DELETE(request: Request, context: Context) {
  return route(async () => {
    assertMutationOrigin(request);
    const user = await requireUser();
    const id = validateId((await context.params).id);
    // Increment revisions when unfiling maps so older tabs cannot restore the deleted folder.
    await transaction(async client => {
      const existing = await client.query('SELECT id FROM folders WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, user.id]);
      if (!existing.rowCount) throw new HttpError(404, 'This folder no longer exists.', 'FOLDER_NOT_FOUND');
      await client.query('UPDATE maps SET folder_id = NULL, revision = revision + 1, updated_at = now() WHERE folder_id = $1 AND user_id = $2', [id, user.id]);
      await client.query('DELETE FROM folders WHERE id = $1 AND user_id = $2', [id, user.id]);
    });
    return new Response(null, { status: 204 });
  });
}
