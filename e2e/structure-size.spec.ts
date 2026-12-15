import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { MapDocument, MapLayout, MindMap } from '../src/lib/types';

async function createFixture(request: APIRequestContext): Promise<MindMap> {
  const root = randomUUID(), branch = randomUUID();
  const document: MapDocument = {
    version: 1,
    layout: 'mindmap',
    viewport: { x: 0, y: 0, zoom: 1 },
    nodes: [
      { id: root, parentId: null, order: 0, text: 'Delivery plan', x: 0, y: 0, side: 'right', color: 'lavender', collapsed: false },
      { id: branch, parentId: root, order: 0, text: 'Design', x: 320, y: 0, side: 'right', color: 'blue', collapsed: false },
      { id: randomUUID(), parentId: branch, order: 0, text: 'Review', x: 610, y: 0, side: 'right', color: 'sage', collapsed: false },
      { id: randomUUID(), parentId: root, order: 1, text: 'Research', x: -290, y: 0, side: 'left', color: 'peach', collapsed: false },
    ],
  };
  const response = await request.post('/api/maps', { data: { title: `Structure and size ${randomUUID()}`, folderId: null, document } });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function savedMap(request: APIRequestContext, id: string): Promise<MindMap> {
  const response = await request.get(`/api/maps/${id}`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

function node(page: Page, id: string) {
  return page.locator(`.react-flow__node[data-id="${id}"]`);
}

async function expectGeometry(page: Page, map: MindMap, layout: Exclude<MapLayout, 'mindmap'>) {
  await expect.poll(async () => {
    const boxes = await page.locator('.react-flow__node').evaluateAll(elements => Object.fromEntries(elements.map(element => {
      const box = element.getBoundingClientRect();
      return [element.getAttribute('data-id'), { x: box.x, y: box.y, right: box.right, bottom: box.bottom }];
    })));
    return map.document.nodes.every(topic => {
      if (!topic.parentId) return true;
      const child = boxes[topic.id], parent = boxes[topic.parentId];
      if (!child || !parent) return false;
      return layout === 'orgchart' ? child.y > parent.bottom
        : layout === 'tree-right' ? child.x > parent.right : child.right < parent.x;
    });
  }).toBe(true);
}

test('node colors are independent, including root appearance and saved descendants', async ({ page, request }) => {
  const map = await createFixture(request);
  const [root, branch, leaf, other] = map.document.nodes;
  try {
    await page.goto(`/maps/${map.id}`);
    await expect(page.locator('.react-flow__node')).toHaveCount(4);
    await node(page, root.id).locator('.node-label').click();
    await page.getByRole('button', { name: 'rose node color', exact: true }).click();
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('background-color', 'rgb(54, 31, 50)');
    await expect.poll(async () => (await savedMap(request, map.id)).document.nodes.map(topic => topic.color)).toEqual(['rose', branch.color, leaf.color, other.color]);

    await node(page, branch.id).locator('.node-label').click();
    await page.getByRole('button', { name: 'sand node color', exact: true }).click();
    await expect.poll(async () => (await savedMap(request, map.id)).document.nodes.map(topic => topic.color)).toEqual(['rose', 'sand', leaf.color, other.color]);
    await page.reload();
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('background-color', 'rgb(54, 31, 50)');
    await expect(node(page, branch.id).locator('.mind-node')).toHaveCSS('background-color', 'rgb(48, 41, 20)');
    await expect(node(page, leaf.id).locator('.mind-node')).toHaveCSS('background-color', 'rgb(22, 46, 41)');
  } finally { await request.delete(`/api/maps/${map.id}`); }
});

test('numeric sizing, corner resize, one-step undo, and automatic size reset persist', async ({ page, request }) => {
  const map = await createFixture(request);
  const root = map.document.nodes[0];
  const dimensions = async () => {
    const topic = (await savedMap(request, map.id)).document.nodes.find(topic => topic.id === root.id)!;
    return { width: topic.width ?? null, height: topic.height ?? null };
  };
  try {
    await page.goto(`/maps/${map.id}`);
    await expect(node(page, root.id)).toBeVisible();
    await page.locator('summary[aria-label="Node size"]').click();
    await page.getByRole('spinbutton', { name: 'Node width', exact: true }).fill('320');
    await page.getByRole('spinbutton', { name: 'Node height', exact: true }).fill('180');
    await page.getByRole('button', { name: 'Apply size', exact: true }).click();
    await expect.poll(dimensions).toEqual({ width: 320, height: 180 });
    await page.reload();
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('width', '320px');
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('min-height', '180px');
    await expect(node(page, root.id).locator('.node-resize-handle')).toHaveCount(4);

    const handle = node(page, root.id).locator('.node-resize-handle.bottom.right');
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 95, box.y + box.height / 2 + 65, { steps: 16 });
    await page.mouse.up();
    await expect.poll(async () => {
      const size = await dimensions();
      return size.width !== null && size.height !== null && size.width > 350 && size.height > 200;
    }).toBe(true);
    await page.getByRole('button', { name: 'Undo · Ctrl/⌘ Z', exact: true }).click();
    await expect.poll(dimensions).toEqual({ width: 320, height: 180 });

    await page.locator('summary[aria-label="Node size"]').click();
    await page.getByRole('button', { name: 'Reset size', exact: true }).click();
    await expect.poll(dimensions).toEqual({ width: null, height: null });
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('width', '220px');
    // Clicking a corner without dragging must not leave autosave blocked.
    await handle.click();
    await page.getByRole('button', { name: 'blue node color', exact: true }).click();
    await expect.poll(async () => (await savedMap(request, map.id)).document.nodes[0].color).toBe('blue');
    await page.reload();
    await expect(node(page, root.id).locator('.mind-node')).toHaveCSS('width', '220px');
  } finally { await request.delete(`/api/maps/${map.id}`); }
});

test('structures place children correctly, preserve additions, and expose mobile controls', async ({ page, request }) => {
  const map = await createFixture(request);
  const [root, branch] = map.document.nodes;
  try {
    await page.goto(`/maps/${map.id}`);
    await expect(page.locator('.react-flow__node')).toHaveCount(4);
    for (const layout of ['orgchart', 'tree-right', 'tree-left'] as const) {
      await page.getByRole('combobox', { name: 'Map structure', exact: true }).selectOption(layout);
      await expect.poll(async () => (await savedMap(request, map.id)).document.layout).toBe(layout);
      await expectGeometry(page, map, layout);
      if (layout === 'orgchart') await page.screenshot({ path: 'artifacts/orgchart-desktop.png' });
      const collapse = node(page, root.id).getByRole('button', { name: 'Collapse branch', exact: true });
      await expect(collapse).toHaveClass(layout === 'orgchart' ? /fold-bottom/ : layout === 'tree-left' ? /fold-left/ : /fold-button/);
    }

    await node(page, branch.id).locator('.node-label').click();
    await page.getByRole('button', { name: 'Add child node', exact: true }).click();
    await page.getByRole('textbox', { name: 'Node text', exact: true }).fill('Implementation');
    await page.getByRole('textbox', { name: 'Node text', exact: true }).press('Enter');
    await expect.poll(async () => (await savedMap(request, map.id)).document.nodes.find(topic => topic.text === 'Implementation')?.parentId).toBe(branch.id);
    await page.reload();
    await expect(page.locator('.react-flow__node')).toHaveCount(5);
    await expect(page.getByRole('combobox', { name: 'Map structure', exact: true })).toHaveValue('tree-left');
    await expectGeometry(page, await savedMap(request, map.id), 'tree-left');

    await page.setViewportSize({ width: 390, height: 844 });
    for (const layout of ['orgchart', 'tree-right', 'tree-left'] as const) {
      await page.getByRole('combobox', { name: 'Map structure', exact: true }).selectOption(layout);
      await expect.poll(async () => (await savedMap(request, map.id)).document.layout).toBe(layout);
      await expect(page.getByRole('group', { name: 'Append nodes', exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByRole('combobox', { name: 'Map structure', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.canvas-top-tools')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.node-toolbar')).toBeInViewport({ ratio: 1 });
    await page.locator('summary[aria-label="Node size"]').click();
    await expect(page.getByRole('form', { name: 'Node size settings', exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: 'artifacts/node-size-mobile.png' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  } finally { await request.delete(`/api/maps/${map.id}`); }
});
