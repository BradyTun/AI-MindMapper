import { NextResponse } from 'next/server';
import { assertMutationOrigin, HttpError, mapRow, query, readJson, route, validateId } from '@/lib/db';
import { updateMapSchema } from '@/lib/validation';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return route(async () => {
    const id = validateId((await context.params).id);
    const result = await query('SELECT * FROM maps WHERE id = $1', [id]);
    if (!result.rows[0]) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
    return NextResponse.json(mapRow(result.rows[0]), { headers: { 'Cache-Control': 'no-store' } });
  });
}

export async function PUT(request: Request, context: Context) {
  return route(async () => {
    const id = validateId((await context.params).id);
    const input = updateMapSchema.parse(await readJson(request));
    const result = await query('UPDATE maps SET title = $2, folder_id = $3, document = $4::jsonb, revision = revision + 1, updated_at = now() WHERE id = $1 AND revision = $5 RETURNING *', [id, input.title, input.folderId, JSON.stringify(input.document), input.revision]);
    if (!result.rows[0]) {
      const existing = await query('SELECT id FROM maps WHERE id = $1', [id]);
      if (!existing.rows[0]) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
      throw new HttpError(409, 'This map changed in another tab. Reload the latest version or save your changes as a copy.', 'REVISION_CONFLICT');
    }
    return NextResponse.json(mapRow(result.rows[0]));
  });
}

export async function DELETE(request: Request, context: Context) {
  return route(async () => {
    assertMutationOrigin(request);
    const id = validateId((await context.params).id);
    const result = await query('DELETE FROM maps WHERE id = $1 RETURNING id', [id]);
    if (!result.rowCount) throw new HttpError(404, 'This map no longer exists.', 'MAP_NOT_FOUND');
    return new Response(null, { status: 204 });
  });
}
