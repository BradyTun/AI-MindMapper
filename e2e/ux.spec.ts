import { expect, test } from '@playwright/test';
import { welcomeDocument } from '../src/lib/tree';
import type { MindMap } from '../src/lib/types';

test('dark workspace has usable node actions and scoped keyboard shortcuts', async ({ page, request }) => {
  const response = await request.post('/api/maps', { data: { title: 'Project planning', folderId: null, document: welcomeDocument() } });
  const map: MindMap = await response.json();
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'All maps', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Project planning', exact: true })).toBeVisible();
    await expect(page.locator('.library-intro')).toHaveCount(0);
    await page.screenshot({ path: 'artifacts/dark-library-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'New map', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'New map', exact: true })).toBeVisible();
    await page.screenshot({ path: 'artifacts/dark-library-dialog.png' });
    await page.keyboard.press('Escape');
    await page.goto(`/maps/${map.id}`);
    await expect(page.locator('.react-flow__node')).toHaveCount(13);
    await expect(page.getByRole('button', { name: 'Add sibling node', exact: true })).toBeDisabled();
    // Normal keyboard navigation must not create nodes before canvas interaction.
    await page.keyboard.press('Tab');
    await expect(page.locator('.react-flow__node')).toHaveCount(13);
    await page.getByRole('button', { name: 'Add child node', exact: true }).click();
    await page.getByRole('textbox', { name: 'Node text' }).fill('New workstream');
    await page.getByRole('textbox', { name: 'Node text' }).press('Enter');
    await expect(page.locator('.react-flow__node')).toHaveCount(14);
    const child = page.getByRole('button', { name: 'Add child node', exact: true });
    const sibling = page.getByRole('button', { name: 'Add sibling node', exact: true });
    await expect(sibling).toBeEnabled();
    await sibling.click();
    await page.getByRole('textbox', { name: 'Node text' }).fill('Parallel workstream');
    await page.getByRole('textbox', { name: 'Node text' }).press('Enter');
    await expect(page.locator('.react-flow__node')).toHaveCount(15);
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.react-flow__node')).toHaveCount(15);
    await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
    const saved: MindMap = await (await request.get(`/api/maps/${map.id}`)).json();
    expect(saved.document.nodes.find(n => n.text === 'New workstream')?.parentId).toBe(saved.document.nodes.find(n => n.text === 'Parallel workstream')?.parentId);
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click({ clickCount: 3, delay: 250 });
    await expect(child).toBeVisible();
    expect((await child.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await page.getByRole('button', { name: 'Auto-align', exact: true }).click();
    await page.screenshot({ path: 'artifacts/dark-editor-desktop.png' });
    expect(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(11, 13, 23)');
    await page.locator('.export-menu summary').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.export-menu')).not.toHaveAttribute('open');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Fit map · 0', exact: true }).click();
    await expect(page.locator('.canvas-top-tools')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: 'artifacts/dark-editor-mobile.png' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Back to my maps', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'All maps', exact: true })).toBeVisible();
    await page.screenshot({ path: 'artifacts/dark-library-mobile.png', fullPage: true });
  } finally { await request.delete(`/api/maps/${map.id}`); }
});
