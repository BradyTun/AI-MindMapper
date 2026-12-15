import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.APP_URL ?? 'http://127.0.0.1:3000';
async function call(path, method = 'GET', body, expected = 200, origin = base) {
  const response = await fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', Origin: origin },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = response.status === 204 ? undefined : await response.json();
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
}
const ids = { folder: null, map: null };
try {
  const folder = await call('/api/folders', 'POST', { name: `Smoke ${Date.now()}` }, 201);
  ids.folder = folder.id;
  const renamed = await call(`/api/folders/${folder.id}`, 'PATCH', { name: 'Smoke renamed' });
  assert.equal(renamed.name, 'Smoke renamed');
  const document = { version: 1, nodes: [{ id: randomUUID(), parentId: null, order: 0, text: 'Smoke root', x: 10, y: 20, side: 'right', color: 'sage', collapsed: false }], viewport: { x: 0, y: 0, zoom: 1 } };
  const map = await call('/api/maps', 'POST', { title: 'Smoke map', folderId: folder.id, document }, 201);
  ids.map = map.id;
  assert.equal(map.revision, 1);
  const stored = await call(`/api/maps/${map.id}`);
  assert.deepEqual(stored.document, document);
  const saved = await call(`/api/maps/${map.id}`, 'PUT', { ...stored, title: 'Smoke saved' });
  assert.equal(saved.revision, 2);
  assert.equal(saved.title, 'Smoke saved');
  const conflict = await call(`/api/maps/${map.id}`, 'PUT', stored, 409);
  assert.equal(conflict.code, 'REVISION_CONFLICT');
  await call(`/api/maps/${map.id}`, 'PUT', saved, 403, 'https://cross-origin.invalid');
  const library = await call('/api/library');
  assert.ok(library.maps.some(item => item.id === map.id && item.title === 'Smoke saved'));
  await call(`/api/folders/${folder.id}`, 'DELETE', undefined, 204);
  ids.folder = null;
  const unfiled = await call(`/api/maps/${map.id}`);
  assert.equal(unfiled.folderId, null);
  assert.equal(unfiled.revision, 3);
  await call(`/api/maps/${map.id}`, 'PUT', saved, 409);
  await call(`/api/maps/${map.id}`, 'DELETE', undefined, 204);
  ids.map = null;
  await call(`/api/maps/${map.id}`, 'GET', undefined, 404);
  console.log('API smoke passed: folder/map CRUD, persisted document, revision conflict, origin protection, folder unfiling, stale-save protection, deletion.');
} finally {
  if (ids.map) await call(`/api/maps/${ids.map}`, 'DELETE', undefined, 204).catch(console.error);
  if (ids.folder) await call(`/api/folders/${ids.folder}`, 'DELETE', undefined, 204).catch(console.error);
}
