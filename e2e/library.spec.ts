import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { welcomeDocument } from '../src/lib/tree';
import type { MindMap } from '../src/lib/types';

test('library search, rename, duplicate, move and folder deletion work on mobile too', async ({ page, request }) => {
  const prefix = `Library ${Date.now()}`;
  const mapIds: string[] = [];
  let folderId = '';
  try {
    const folderResponse = await request.post('/api/folders', { data: { name: `${prefix} folder` } });
    expect(folderResponse.ok()).toBeTruthy();
    folderId = (await folderResponse.json()).id;
    const mapResponse = await request.post('/api/maps', { data: { title: `${prefix} original`, folderId: null, document: welcomeDocument() } });
    expect(mapResponse.ok()).toBeTruthy();
    const original: MindMap = await mapResponse.json();
    mapIds.push(original.id);
    await page.goto('/');
    await page.getByRole('searchbox', { name: 'Search maps' }).fill(`${prefix} original`);
    await expect(page.locator('.library-map-card')).toHaveCount(1);
    await page.getByRole('button', { name: `Actions for ${prefix} original`, exact: true }).click();
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await page.getByRole('textbox', { name: 'Map name' }).fill(`${prefix} renamed`);
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await page.getByRole('searchbox', { name: 'Search maps' }).fill(prefix);
    await expect(page.getByRole('heading', { name: `${prefix} renamed`, exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Actions for ${prefix} renamed`, exact: true }).click();
    const copyResponse = page.waitForResponse(r => r.url().endsWith('/api/maps') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
    const copy: MindMap = await (await copyResponse).json();
    mapIds.push(copy.id);
    expect(copy.document.nodes.every(n => !original.document.nodes.some(old => old.id === n.id))).toBe(true);
    await expect(page.locator('.library-map-card')).toHaveCount(2);
    await page.getByRole('button', { name: `Actions for ${prefix} renamed`, exact: true }).click();
    await page.getByRole('button', { name: 'Move to folder', exact: true }).click();
    await page.getByLabel('Choose a folder').selectOption(folderId);
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    expect((await (await request.get(`/api/maps/${original.id}`)).json()).folderId).toBe(folderId);
    await page.getByRole('button', { name: `Rename ${prefix} folder`, exact: true }).click();
    await page.getByRole('textbox', { name: 'Folder name' }).fill(`${prefix} archive`);
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('button', { name: `${prefix} archive`, exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Delete ${prefix} archive`, exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Your maps will move to Unfiled');
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    expect((await (await request.get(`/api/maps/${original.id}`)).json()).folderId).toBeNull();
    folderId = '';
    await page.getByRole('button', { name: `Actions for ${copy.title}`, exact: true }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.locator('.library-map-card')).toHaveCount(1);
    expect((await request.get(`/api/maps/${copy.id}`)).status()).toBe(404);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('searchbox', { name: 'Search maps' }).fill(prefix);
    await expect(page.getByRole('heading', { name: `${prefix} renamed`, exact: true })).toBeVisible();
    await page.screenshot({ path: 'artifacts/library-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(page.getByRole('button', { name: /^Unfiled/ })).toBeVisible();
    await page.getByRole('button', { name: /^Unfiled/ }).click();
    await expect(page.getByRole('heading', { name: 'Unfiled', exact: true })).toBeVisible();
  } finally {
    for (const id of mapIds) await request.delete(`/api/maps/${id}`);
    if (folderId) await request.delete(`/api/folders/${folderId}`);
  }
});

test('JSON export imports with fresh IDs and invalid imports stay in the library', async ({ page, request }) => {
  const ids: string[] = [];
  try {
    const response = await request.post('/api/maps', { data: { title: `Import roundtrip ${Date.now()}`, folderId: null, document: welcomeDocument() } });
    expect(response.ok()).toBeTruthy();
    const original: MindMap = await response.json();
    ids.push(original.id);
    await page.goto(`/maps/${original.id}`);
    await expect(page.locator('.react-flow__node')).toHaveCount(original.document.nodes.length);
    await page.locator('.export-menu summary').click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export JSON/ }).click();
    const download = await downloading;
    const backup = await readFile((await download.path())!);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Import', exact: true })).toBeEnabled();
    await page.locator('input[type=file]').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
    await expect(page.getByRole('status')).toContainText('This file contains invalid JSON.');
    await page.locator('input[type=file]').setInputFiles({ name: 'unsupported.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'other', version: 9 })) });
    await expect(page.getByRole('status')).toContainText('This is not a valid Kyawko Maps export.');
    const created = page.waitForResponse(r => r.url().endsWith('/api/maps') && r.request().method() === 'POST');
    await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
    const imported: MindMap = await (await created).json();
    ids.push(imported.id);
    await expect(page).toHaveURL(new RegExp(`/maps/${imported.id}$`));
    expect(imported.title).toBe(original.title);
    expect(imported.document.nodes.map(n => n.text)).toEqual(original.document.nodes.map(n => n.text));
    expect(imported.document.nodes.every(n => !original.document.nodes.some(old => old.id === n.id))).toBe(true);
    for (let i = 0; i < imported.document.nodes.length; i++) {
      const oldParent = original.document.nodes.findIndex(n => n.id === original.document.nodes[i].parentId);
      expect(imported.document.nodes[i].parentId).toBe(oldParent < 0 ? null : imported.document.nodes[oldParent].id);
    }
    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(original.document.nodes.length);
  } finally {
    for (const id of ids) await request.delete(`/api/maps/${id}`);
  }
});
