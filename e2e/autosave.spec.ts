import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

type TestMap = { id: string; revision: number; document: { nodes: { id: string; text: string }[] } };
const created = new Map<string, string[]>();

async function seed(request: APIRequestContext, testId: string) {
  const response = await request.post('/api/maps', { data: {
    title: `Autosave integration ${randomUUID().slice(0, 8)}`, folderId: null,
    document: { version: 1, nodes: [{ id: randomUUID(), parentId: null, order: 0, text: 'Original thought', x: 0, y: 0, side: 'right', color: 'sage', collapsed: false }], viewport: { x: 400, y: 300, zoom: 1 } },
  } });
  expect(response.status()).toBe(201);
  const map = await response.json() as TestMap;
  created.set(testId, [...(created.get(testId) ?? []), map.id]);
  return map;
}

async function openMap(page: Page, id: string) {
  await page.goto(`/maps/${id}`);
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  // Fit/restore viewport happens after React Flow measures the node. Wait for its
  // position to settle before forcing the initial viewport save.
  await expect(page.locator('.react-flow__node')).toBeVisible();
  await page.locator('.react-flow__node').click();
  await page.keyboard.press('Control+s');
  await expect(page.locator('.save-state')).toHaveText('All changes saved');
}

async function editRoot(page: Page, text: string) {
  await page.locator('.react-flow__node').dblclick();
  const input = page.getByRole('textbox', { name: 'Node text' });
  await expect(input).toBeVisible();
  await input.fill(text);
  await input.press('Enter');
  await expect(input).toHaveCount(0);
}

async function rootText(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/maps/${id}`);
  expect(response.ok()).toBeTruthy();
  return (await response.json() as TestMap).document.nodes[0].text;
}

test.afterEach(async ({ request }, testInfo) => {
  for (const id of created.get(testInfo.testId) ?? []) {
    const response = await request.delete(`/api/maps/${id}`);
    expect([204, 404]).toContain(response.status());
  }
  created.delete(testInfo.testId);
});

test('Back waits for an in-flight save and drains newer edits in order', async ({ page, request }, testInfo) => {
  const map = await seed(request, testInfo.testId);
  await openMap(page, map.id);
  let releaseFirst!: () => void;
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  let firstStarted!: () => void;
  const started = new Promise<void>(resolve => { firstStarted = resolve; });
  let active = 0, maxActive = 0;
  const savedTexts: string[] = [];
  await page.route(`**/api/maps/${map.id}`, async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    const text = route.request().postDataJSON().document.nodes[0].text as string;
    active++; maxActive = Math.max(maxActive, active);
    try {
      if (text === 'First pending edit') { firstStarted(); await firstGate; }
      const response = await route.fetch();
      savedTexts.push(text);
      await route.fulfill({ response });
    } finally { active--; }
  });
  try {
    await editRoot(page, 'First pending edit');
    await page.keyboard.press('Control+s');
    await started;
    await editRoot(page, 'Latest edit must survive');
    await page.getByRole('button', { name: 'Back to my maps', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/maps/${map.id}$`));
    releaseFirst();
    await expect(page).toHaveURL(/\/$/);
    expect(await rootText(request, map.id)).toBe('Latest edit must survive');
    expect(savedTexts.slice(-2)).toEqual(['First pending edit', 'Latest edit must survive']);
    expect(maxActive).toBe(1);
  } finally { releaseFirst(); }
});

test('failed saves keep the editor open and Retry persists the same edits', async ({ page, request }, testInfo) => {
  const map = await seed(request, testInfo.testId);
  await openMap(page, map.id);
  await page.route(`**/api/maps/${map.id}`, route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, json: { error: 'Test database temporarily unavailable' } })
    : route.continue());
  await editRoot(page, 'Keep me through a failed save');
  await page.getByRole('button', { name: 'Back to my maps', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('Save failed');
  await expect(page).toHaveURL(new RegExp(`/maps/${map.id}$`));
  expect(await rootText(request, map.id)).toBe('Original thought');
  await expect(page.locator('.recovery-banner')).toContainText('Test database temporarily unavailable');
  await page.unroute(`**/api/maps/${map.id}`);
  await page.getByRole('button', { name: 'Retry save', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('All changes saved');
  expect(await rootText(request, map.id)).toBe('Keep me through a failed save');
});

test('a stale tab conflicts without overwriting the server and can save its own copy', async ({ page, context, request }, testInfo) => {
  const map = await seed(request, testInfo.testId);
  await openMap(page, map.id);
  const other = await context.newPage();
  try {
    await openMap(other, map.id);
    // Reload the first tab after the second tab has restored its viewport, so
    // both text edits start from the same persisted revision.
    await openMap(page, map.id);
    await editRoot(page, 'First tab owns the saved version');
    await page.keyboard.press('Control+s');
    await expect(page.locator('.save-state')).toHaveText('All changes saved');
    await editRoot(other, 'Second tab keeps a different idea');
    await other.keyboard.press('Control+s');
    await expect(other.locator('.save-state')).toHaveText('Newer version found');
    expect(await rootText(request, map.id)).toBe('First tab owns the saved version');
    await other.getByRole('button', { name: 'Back to my maps', exact: true }).click();
    await expect(other).toHaveURL(new RegExp(`/maps/${map.id}$`));
    await other.getByRole('button', { name: 'Save as copy', exact: true }).click();
    await expect(other).not.toHaveURL(new RegExp(`/maps/${map.id}$`));
    const copyId = new URL(other.url()).pathname.split('/').at(-1)!;
    created.set(testInfo.testId, [...(created.get(testInfo.testId) ?? []), copyId]);
    expect(await rootText(request, copyId)).toBe('Second tab keeps a different idea');
    expect(await rootText(request, map.id)).toBe('First tab owns the saved version');
  } finally { await other.close(); }
});

test('reload preserves the dirty draft, and pending recovery cannot be overwritten', async ({ page, request }, testInfo) => {
  const map = await seed(request, testInfo.testId);
  await openMap(page, map.id);
  page.on('dialog', dialog => void dialog.accept());
  await page.route(`**/api/maps/${map.id}`, route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, json: { error: 'Offline for recovery test' } })
    : route.continue());
  await editRoot(page, 'Recover this precious thought');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.save-state')).toHaveText('Save failed');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Restore draft', exact: true })).toBeVisible();
  await editRoot(page, 'Interim edits must not replace the waiting draft');
  const drafts = await page.evaluate(id => Object.keys(localStorage).filter(key => key.startsWith(`kyawko-recovery:${id}`)).map(key => JSON.parse(localStorage.getItem(key)!)), map.id);
  expect(drafts.some(draft => draft.snapshot.document.nodes[0].text === 'Recover this precious thought')).toBeTruthy();
  await page.unroute(`**/api/maps/${map.id}`);
  await page.getByRole('button', { name: 'Restore draft', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('All changes saved');
  expect(await rootText(request, map.id)).toBe('Recover this precious thought');
  await expect.poll(() => page.evaluate(id => Object.keys(localStorage).filter(key => key.startsWith(`kyawko-recovery:${id}`)).length, map.id)).toBe(0);
});

test('saving a copy waits for an active resize and includes its final dimensions', async ({ page, request }, testInfo) => {
  const map = await seed(request, testInfo.testId);
  await openMap(page, map.id);
  await page.route(`**/api/maps/${map.id}`, route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 409, json: { error: 'A newer version is saved.', code: 'REVISION_CONFLICT' } })
    : route.continue());
  await editRoot(page, 'Keep the final node size in this copy');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.save-state')).toHaveText('Newer version found');

  let releaseCopy!: () => void;
  const gate = new Promise<void>(resolve => { releaseCopy = resolve; });
  let copyStarted!: () => void;
  const started = new Promise<void>(resolve => { copyStarted = resolve; });
  let copyCreated!: (id: string) => void;
  const completed = new Promise<string>(resolve => { copyCreated = resolve; });
  await page.route('**/api/maps', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    copyStarted();
    await gate;
    const response = await route.fetch();
    const copy = await response.json() as TestMap;
    created.set(testInfo.testId, [...(created.get(testInfo.testId) ?? []), copy.id]);
    await route.fulfill({ response });
    copyCreated(copy.id);
  });
  try {
    await page.getByRole('button', { name: 'Save as copy', exact: true }).click();
    await started;
    const handle = page.locator('.node-resize-handle.bottom.right');
    await expect(handle).toBeVisible();
    const corner = (await handle.boundingBox())!;
    const x = corner.x + corner.width / 2, y = corner.y + corner.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 50, { steps: 8 });
    releaseCopy();
    const copyId = await completed;
    // A database read allows the copy response to finish processing while the
    // pointer stays down; the editor must remain open until that gesture ends.
    const initial = await request.get(`/api/maps/${copyId}`);
    expect(initial.ok()).toBeTruthy();
    await expect(page).toHaveURL(new RegExp(`/maps/${map.id}$`));
    await page.mouse.move(x + 140, y + 90, { steps: 8 });
    const finalSize = await page.locator('.mind-node').evaluate(node => ({
      width: parseFloat((node as HTMLElement).style.width),
      height: parseFloat((node as HTMLElement).style.minHeight),
    }));
    await page.mouse.up();
    await expect(page).toHaveURL(new RegExp(`/maps/${copyId}$`));
    const saved = await (await request.get(`/api/maps/${copyId}`)).json();
    expect(saved.document.nodes[0]).toMatchObject(finalSize);
    expect(saved.document.nodes[0].text).toBe('Keep the final node size in this copy');
  } finally {
    releaseCopy();
    await page.mouse.up();
  }
});
