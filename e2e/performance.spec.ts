import { expect, test } from '@playwright/test';
import { addNode, alignTree, freshDocument } from '../src/lib/tree';

test('300-node canvas remains interactive and persists edits', async ({ page, request }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const document = freshDocument('A bigger picture');
  for (let i = 1; i < 300; i++) {
    const parent = document.nodes[Math.floor((i - 1) / 3)];
    document.nodes = addNode(document.nodes, parent.id, `Idea ${i}${i % 4 === 0 ? '\nA little more detail' : ''}`).nodes;
  }
  document.nodes = alignTree(document.nodes);
  let id = '';
  try {
    const created = await request.post('/api/maps', { data: { title: `300 ideas ${Date.now()}`, folderId: null, document } });
    expect(created.ok()).toBeTruthy();
    id = (await created.json()).id;
    await page.goto(`/maps/${id}`);
    await expect(page.locator('.react-flow__node')).toHaveCount(300, { timeout: 20000 });
    await page.getByRole('button', { name: 'Auto-align', exact: true }).click({ timeout: 20000 });
    await expect(page.getByText('All changes saved', { exact: true })).toBeVisible({ timeout: 20000 });
    const initialZoom = await page.locator('.zoom-value').innerText();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click({ timeout: 20000 });
    await expect(page.locator('.zoom-value')).not.toHaveText(initialZoom, { timeout: 20000 });
    await page.getByRole('button', { name: 'Fit map · 0', exact: true }).click();
    await page.getByRole('button', { name: 'Edit node · F2', exact: true }).click();
    await page.getByRole('textbox', { name: 'Node text', exact: true }).fill('A bigger picture, refined');
    await page.getByRole('textbox', { name: 'Node text', exact: true }).press('Enter');
    await expect.poll(async () => {
      const response = await request.get(`/api/maps/${id}`);
      const map = await response.json();
      return map.document.nodes.find((node: { parentId: string | null }) => node.parentId === null).text;
    }, { timeout: 20000 }).toBe('A bigger picture, refined');
    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(300, { timeout: 20000 });
    await expect(page.locator('.root-node .node-label')).toHaveText('A bigger picture, refined');
    expect(errors).toEqual([]);
  } finally {
    if (id) await request.delete(`/api/maps/${id}`);
  }
});
