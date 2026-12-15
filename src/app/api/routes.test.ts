import { beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DELETE, GET, PUT } from './maps/[id]/route';
import { POST } from './maps/route';
import { GET as getLibrary } from './library/route';
import { DELETE as deleteFolder } from './folders/[id]/route';
import { HttpError, query, route } from '@/lib/db';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const mockQuery = vi.fn();
  return { ...actual, query: mockQuery, transaction: async (work: (client: { query: typeof mockQuery }) => Promise<unknown>) => work({ query: mockQuery }) };
});
vi.mock('@/lib/session', () => ({ requireUser: vi.fn(async () => ({ id: 'user-1', email: 'a@example.com', name: 'Test', createdAt: new Date().toISOString() })) }));

const mapId = randomUUID();
const input = {
  title: 'A map', folderId: null, revision: 1,
  document: { version: 1, nodes: [{ id: randomUUID(), parentId: null, order: 0, text: 'A topic', x: 0, y: 0, side: 'right', color: 'sage', collapsed: false }], viewport: { x: 0, y: 0, zoom: 1 } },
};
const row = { id: mapId, title: input.title, folder_id: null, document: input.document, revision: 2, created_at: new Date(), updated_at: new Date() };
const context = { params: Promise.resolve({ id: mapId }) };
function request(method: string, body: unknown = input, origin = 'http://localhost:3000') {
  return new Request(`http://localhost:3000/api/maps/${mapId}`, { method, headers: { 'Content-Type': 'application/json', Origin: origin }, body: method === 'DELETE' ? undefined : JSON.stringify(body) });
}
function result(rows: Record<string, unknown>[]) {
  return { rows, rowCount: rows.length, command: '', oid: 0, fields: [] };
}

beforeEach(() => vi.mocked(query).mockReset());

describe('map routes', () => {
  it('creates validated maps and returns a camelCase record', async () => {
    vi.mocked(query).mockResolvedValue(result([row]));
    const response = await POST(request('POST'));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ id: mapId, folderId: null, revision: 2, document: input.document });
  });
  it('rejects cross-origin mutations before touching the database', async () => {
    expect((await PUT(request('PUT', input, 'https://other.example'), context)).status).toBe(403);
    expect((await DELETE(request('DELETE', undefined, 'https://other.example'), context)).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });
  it('accepts the browser-facing host when Next normalizes its internal URL', async () => {
    vi.mocked(query).mockResolvedValue(result([row]));
    const proxied = request('PUT', input, 'https://maps.example');
    proxied.headers.set('host', 'maps.example');
    proxied.headers.set('x-forwarded-proto', 'https');
    expect((await PUT(proxied, context)).status).toBe(200);
  });
  it('rejects malformed trees before saving', async () => {
    const bad = { ...input, document: { ...input.document, nodes: [...input.document.nodes, ...input.document.nodes] } };
    expect((await PUT(request('PUT', bad), context)).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
  it('returns a conflict when a previous revision is submitted', async () => {
    vi.mocked(query).mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([{ id: mapId }]));
    const response = await PUT(request('PUT'), context);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(vi.mocked(query).mock.calls[0]).toBeTruthy();
  });
  it('returns 404 when a map was deleted before saving', async () => {
    vi.mocked(query).mockResolvedValue(result([]));
    expect((await PUT(request('PUT'), context)).status).toBe(404);
  });
  it('validates route identifiers without making a query', async () => {
    expect((await GET(new Request('http://localhost:3000'), { params: Promise.resolve({ id: 'invalid' }) })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
  it('rejects oversized bodies before parsing', async () => {
    const oversized = request('PUT');
    oversized.headers.set('content-length', String(5 * 1024 * 1024));
    expect((await PUT(oversized, context)).status).toBe(413);
    expect(query).not.toHaveBeenCalled();
  });
  it('enforces body size when Content-Length is absent', async () => {
    const oversized = new Request(`http://localhost:3000/api/maps/${mapId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(4 * 1024 * 1024 + 1) });
    expect((await PUT(oversized, context)).status).toBe(413);
    expect(query).not.toHaveBeenCalled();
  });
  it('unfiles maps and bumps revisions when deleting a folder', async () => {
    vi.mocked(query).mockResolvedValue(result([{ id: mapId }]));
    expect((await deleteFolder(request('DELETE'), context)).status).toBe(204);
    expect(vi.mocked(query).mock.calls.some(c => String(c[0]).includes('revision = revision + 1'))).toBe(true);
  });
});

describe('database error responses', () => {
  it('detects a missing DATABASE_URL before attempting a connection', async () => {
    vi.stubEnv('DATABASE_URL', '');
    try {
      const actual = await vi.importActual<typeof import('@/lib/db')>('@/lib/db');
      await expect(actual.query('SELECT 1')).rejects.toMatchObject({ status: 503, code: 'DATABASE_NOT_CONFIGURED' });
    } finally { vi.unstubAllEnvs(); }
  });
  it('explains missing configuration and migrations', async () => {
    const configured = await route(async () => { throw new HttpError(503, 'Set DATABASE_URL.', 'DATABASE_NOT_CONFIGURED'); });
    expect(configured.status).toBe(503);
    expect(await configured.json()).toMatchObject({ code: 'DATABASE_NOT_CONFIGURED' });
    const migrated = await route(async () => { throw { code: '42P01' }; });
    expect(await migrated.json()).toMatchObject({ code: 'DATABASE_NOT_MIGRATED' });
  });
});

describe('library streaming', () => {
  it('streams valid multibyte JSON in bounded chunks without a content-length', async () => {
    const longRow = { ...row, title: 'မြန်မာ', document: { ...input.document, nodes: [{ ...input.document.nodes[0], text: 'မြန်မာ'.repeat(20000) }] } };
    vi.mocked(query).mockResolvedValueOnce(result([longRow])).mockResolvedValueOnce(result([]));
    const response = await getLibrary();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBeNull();
    const reader = response.body!.getReader();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      expect(value.byteLength).toBeLessThanOrEqual(64 * 1024);
      chunks.push(value);
    }
    expect(chunks.length).toBeGreaterThan(1);
    const decoded = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(decoded.maps[0].document).toEqual(longRow.document);
    expect(decoded.folders).toEqual([]);
  });
});
