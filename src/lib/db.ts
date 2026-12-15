import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { Folder, MindMap } from './types';

const globalDb = globalThis as unknown as { mapsPool?: Pool };

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

function pool() {
  if (!process.env.DATABASE_URL) throw new HttpError(503, 'Connect a Postgres database: set DATABASE_URL in .env.local, then run npm run db:migrate.', 'DATABASE_NOT_CONFIGURED');
  if (!globalDb.mapsPool) {
    globalDb.mapsPool = new Pool({ connectionString: process.env.DATABASE_URL, enableChannelBinding: true, max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 30000 });
    globalDb.mapsPool.on('error', () => console.error('An idle database connection closed unexpectedly.'));
  }
  return globalDb.mapsPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) {
  return pool().query<T>(sql, values);
}

export async function transaction<T>(work: (client: Pick<PoolClient, 'query'>) => Promise<T>) {
  const client = await pool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export function mapRow(row: QueryResultRow): MindMap {
  return { id: row.id, title: row.title, folderId: row.folder_id, document: row.document, revision: row.revision, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() };
}

export function folderRow(row: QueryResultRow): Folder {
  return { id: row.id, name: row.name, createdAt: new Date(row.created_at).toISOString() };
}

export function route(handler: () => Promise<Response>): Promise<Response> {
  return handler().catch((error: unknown) => {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid request.', code: 'VALIDATION_ERROR' }, { status: 400 });
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code === '42P01') return NextResponse.json({ error: 'The database is connected but needs setup. Run npm run db:migrate.', code: 'DATABASE_NOT_MIGRATED' }, { status: 503 });
    if (code === '23503') return NextResponse.json({ error: 'That folder no longer exists. Choose another folder and try again.', code: 'FOLDER_NOT_FOUND' }, { status: 400 });
    console.error('Database request failed:', code || (error instanceof Error ? error.name : 'UnknownError'));
    return NextResponse.json({ error: 'Unable to reach the database. Your changes have not been saved. Please try again.', code: 'DATABASE_UNAVAILABLE' }, { status: 503 });
  });
}

export function validateId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new HttpError(400, 'Invalid identifier.', 'VALIDATION_ERROR');
  return id;
}

export function assertMutationOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const url = new URL(request.url);
  // Next may normalize request.url to localhost behind a proxy or dev server.
  // Host is the browser-facing authority, and browsers cannot override it.
  const host = request.headers.get('host') ?? url.host;
  const forwardedProtocol = request.headers.get('x-forwarded-proto');
  const protocol = forwardedProtocol === 'https' || forwardedProtocol === 'http' ? `${forwardedProtocol}:` : url.protocol;
  const ownOrigin = `${protocol}//${host}`;
  if ((origin && origin !== ownOrigin) || request.headers.get('sec-fetch-site') === 'cross-site') throw new HttpError(403, 'Cross-origin changes are not allowed.');
}

export async function readJson(request: Request) {
  assertMutationOrigin(request);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Send JSON with Content-Type: application/json.');
  const limit = 4 * 1024 * 1024;
  const length = Number(request.headers.get('content-length'));
  if (length > limit) throw new HttpError(413, 'This map is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'A JSON body is required.');
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new HttpError(413, 'This map is too large.'); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown; }
  catch { throw new HttpError(400, 'The request contains invalid JSON.', 'VALIDATION_ERROR'); }
}
