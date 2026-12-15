import { expect, it } from 'vitest';
import { createEditorStore } from '../src/lib/editor-store';
import { alignTree, descendants, freshDocument } from '../src/lib/tree';
import { documentSchema } from '../src/lib/validation';
import type { MindNode } from '../src/lib/types';

it('lays out, drags and reparents a 300-topic map without overlap or lost nodes', () => {
  const document = freshDocument('Large project');
  const nodes = document.nodes;
  for (let i = 1; i < 300; i++) {
    const parent = nodes[Math.floor((i - 1) / 3)];
    nodes.push({ ...parent, id: crypto.randomUUID(), parentId: parent.id, order: (i - 1) % 3,
      text: `Idea ${i}\n${'more detail '.repeat(i % 5)}`, side: parent.parentId === null ? (i % 2 ? 'right' : 'left') : parent.side });
  }
  const measured = Object.fromEntries(nodes.map((n, i) => [n.id, { width: 190 + i % 4 * 20, height: 56 + i % 5 * 24 }]));
  const checkLayout = (arranged: MindNode[]) => {
    for (let i = 0; i < arranged.length; i++) {
      const a = arranged[i], sa = measured[a.id];
      for (let j = i + 1; j < arranged.length; j++) {
        const b = arranged[j], sb = measured[b.id];
        if (a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y) {
          throw new Error(`Layout overlaps ${a.text} with ${b.text}`);
        }
      }
    }
  };
  const started = performance.now();
  document.nodes = alignTree(nodes, measured);
  checkLayout(document.nodes);
  const store = createEditorStore({ id: crypto.randomUUID(), title: 'Large project', folderId: null, document, revision: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const branch = document.nodes[1], target = document.nodes[2];
  const moving = descendants(document.nodes, branch.id);
  store.getState().beginDrag();
  for (let i = 1; i <= 30; i++) store.getState().drag(branch.id, branch.x + i * 5, branch.y + i * 3, target.id);
  store.getState().endDrag(branch.id);
  const moved = store.getState().snapshot.document.nodes;
  for (const n of moved.filter(n => moving.has(n.id))) expect(n.side).toBe(target.side);
  expect(moved.find(n => n.id === branch.id)?.parentId).toBe(target.id);
  store.getState().align(measured);
  checkLayout(store.getState().snapshot.document.nodes);
  expect(documentSchema.safeParse(store.getState().snapshot.document).success).toBe(true);
  expect(store.getState().snapshot.document.nodes).toHaveLength(300);
  // Catch accidental pathological regressions with headroom for shared CI machines.
  expect(performance.now() - started).toBeLessThan(3000);
}, 10000);
