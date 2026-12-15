import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { folderRow, query, readJson, route } from '@/lib/db';
import { folderSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return route(async () => {
    const { name } = folderSchema.parse(await readJson(request));
    const result = await query('INSERT INTO folders (id, name) VALUES ($1, $2) RETURNING *', [randomUUID(), name]);
    return NextResponse.json(folderRow(result.rows[0]), { status: 201 });
  });
}
