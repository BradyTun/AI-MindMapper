import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { mapRow, query, readJson, route } from '@/lib/db';
import { createMapSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return route(async () => {
    const input = createMapSchema.parse(await readJson(request));
    const result = await query('INSERT INTO maps (id, title, folder_id, document) VALUES ($1, $2, $3, $4::jsonb) RETURNING *', [randomUUID(), input.title, input.folderId, JSON.stringify(input.document)]);
    return NextResponse.json(mapRow(result.rows[0]), { status: 201 });
  });
}
