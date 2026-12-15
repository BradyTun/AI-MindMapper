import { describe, expect, it } from 'vitest';
import { createEditorStore } from '../src/lib/editor-store';
import { alignTree, childrenOf, descendants, nodeSize, visibleNodes, welcomeDocument } from '../src/lib/tree';
import type { MapLayout, MindMap } from '../src/lib/types';

function makeStore() {
  const map: MindMap = { id: crypto.randomUUID(), title: 'Example', folderId: null, document: welcomeDocument(), revision: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  return createEditorStore(map);
}

describe('editor history and movement', () => {
  it('moves a whole subtree and records a drag as one undoable action', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const branch = childrenOf(before.document.nodes, before.document.nodes[0].id)[0];
    const affected = descendants(before.document.nodes, branch.id);
    store.getState().beginDrag();
    store.getState().drag(branch.id, branch.x + 30, branch.y + 40, null);
    store.getState().drag(branch.id, branch.x + 70, branch.y - 20, null);
    expect(store.getState().past).toHaveLength(0);
    store.getState().endDrag(branch.id);
    expect(store.getState().past).toHaveLength(1);
    store.getState().snapshot.document.nodes.forEach((node, index) => {
      const original = before.document.nodes[index];
      expect(node.x).toBe(original.x + (affected.has(node.id) ? 70 : 0));
      expect(node.y).toBe(original.y + (affected.has(node.id) ? -20 : 0));
    });
    const after = store.getState().snapshot;
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
    store.getState().redo();
    expect(store.getState().snapshot).toEqual(after);
  });

  it('deletes a subtree, keeps its parent selected, and can restore it', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const root = before.document.nodes[0];
    const branch = childrenOf(before.document.nodes, root.id)[0];
    store.getState().select(root.id);
    store.getState().remove();
    expect(store.getState().snapshot).toBe(before);
    store.getState().select(branch.id);
    store.getState().remove();
    expect(store.getState().selectedId).toBe(root.id);
    expect(store.getState().snapshot.document.nodes.every(n => !descendants(before.document.nodes, branch.id).has(n.id))).toBe(true);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });

  it('places a dropped branch beside its new parent without overlap and preserves subtree offsets', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const [moving, target] = childrenOf(before.document.nodes, before.document.nodes[0].id);
    const branch = descendants(before.document.nodes, moving.id);
    store.getState().beginDrag();
    store.getState().drag(moving.id, target.x, target.y, target.id);
    store.getState().endDrag(moving.id);
    const after = store.getState().snapshot;
    const relocated = after.document.nodes.find(n => n.id === moving.id)!;
    expect(relocated.parentId).toBe(target.id);
    expect(relocated.x).toBe(target.side === 'right' ? target.x + nodeSize(target).width + 95 : target.x - nodeSize(relocated).width - 95);
    for (const n of after.document.nodes) {
      const original = before.document.nodes.find(old => old.id === n.id)!;
      if (branch.has(n.id)) {
        expect(n.x - relocated.x).toBe(original.x - moving.x);
        expect(n.y - relocated.y).toBe(original.y - moving.y);
      } else {
        expect({ x: n.x, y: n.y }).toEqual({ x: original.x, y: original.y });
      }
    }
    const visible = visibleNodes(after.document.nodes);
    for (const a of visible.filter(n => branch.has(n.id))) for (const b of visible.filter(n => !branch.has(n.id))) {
      const sa = nodeSize(a), sb = nodeSize(b);
      expect(a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y).toBe(false);
    }
    expect(store.getState().past).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });

  it('keeps an invalid descendant drop as an ordinary drag', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const moving = childrenOf(before.document.nodes, before.document.nodes[0].id)[0];
    const child = childrenOf(before.document.nodes, moving.id)[0];
    store.getState().beginDrag();
    store.getState().drag(moving.id, moving.x + 50, moving.y + 40, child.id);
    store.getState().endDrag(moving.id);
    expect(store.getState().snapshot.document.nodes.find(n => n.id === moving.id)).toMatchObject({ parentId: moving.parentId, x: moving.x + 50, y: moving.y + 40 });
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });

  it('clears redo after new edits and does not put viewport gestures in edit history', () => {
    const store = makeStore();
    store.getState().rename('First');
    store.getState().undo();
    expect(store.getState().future).toHaveLength(1);
    store.getState().rename('Second');
    expect(store.getState().future).toHaveLength(0);
    const historyLength = store.getState().past.length;
    const serial = store.getState().serial;
    store.getState().viewport({ x: 20, y: 30, zoom: 0.6 });
    expect(store.getState().past).toHaveLength(historyLength);
    expect(store.getState().serial).toBeGreaterThan(serial);
  });

  it('makes automatic layout undoable', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    store.getState().align(Object.fromEntries(before.document.nodes.map(n => [n.id, { width: 260, height: 100 }])));
    expect(store.getState().snapshot.document.nodes).not.toEqual(before.document.nodes);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });
});

describe('individual node appearance', () => {
  it('colors only the selected parent and restores its previous color with undo', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const parent = childrenOf(before.document.nodes, before.document.nodes[0].id)[0];
    store.getState().select(parent.id);
    store.getState().color('rose');
    expect(store.getState().snapshot.document.nodes.find(n => n.id === parent.id)?.color).toBe('rose');
    expect(store.getState().snapshot.document.nodes.filter(n => n.id !== parent.id)).toEqual(before.document.nodes.filter(n => n.id !== parent.id));
    expect(store.getState().past).toHaveLength(1);
    store.getState().color('rose');
    expect(store.getState().past).toHaveLength(1);
    expect(store.getState().serial).toBe(1);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });

  it('keeps descendants fixed during live resizing and commits one complete undo step', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const parent = childrenOf(before.document.nodes, before.document.nodes[0].id)[0];
    store.getState().beginResize();
    store.getState().resize(parent.id, { width: 300, height: 150, x: parent.x - 50, y: parent.y - 20 });
    store.getState().resize(parent.id, { width: 360, height: 210, x: parent.x - 100, y: parent.y - 60 });
    expect(store.getState().serial).toBe(0);
    expect(store.getState().past).toHaveLength(0);
    expect(store.getState().resizeOrigin).toBe(before);
    expect(store.getState().snapshot.document.nodes.filter(n => n.id !== parent.id)).toEqual(before.document.nodes.filter(n => n.id !== parent.id));
    expect(store.getState().snapshot.document.nodes.find(n => n.id === parent.id)).toMatchObject({ width: 360, height: 210, x: parent.x - 100, y: parent.y - 60 });
    store.getState().endResize();
    const after = store.getState().snapshot;
    expect(store.getState().resizeOrigin).toBeNull();
    expect(store.getState().past).toHaveLength(1);
    expect(store.getState().serial).toBe(1);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
    store.getState().redo();
    expect(store.getState().snapshot).toEqual(after);
  });

  it('bounds node dimensions, ignores invalid sizes, and makes automatic size restoration undoable', () => {
    const store = makeStore();
    const original = store.getState().snapshot;
    const id = original.document.nodes[0].id;
    store.getState().resize(id, { width: 300, height: 200 });
    expect(store.getState().snapshot).toBe(original);
    store.getState().beginResize();
    store.getState().resize(id, { width: NaN, height: 100 });
    expect(store.getState().snapshot).toBe(original);
    store.getState().resize(id, { width: 900, height: 1, x: Infinity });
    store.getState().endResize();
    expect(store.getState().snapshot.document.nodes[0]).toMatchObject({ width: 640, height: 56, x: original.document.nodes[0].x });
    const sized = store.getState().snapshot;
    store.getState().resetSize(id);
    expect(store.getState().snapshot.document.nodes[0]).toEqual(original.document.nodes[0]);
    expect(store.getState().past).toHaveLength(2);
    store.getState().resetSize(id);
    expect(store.getState().past).toHaveLength(2);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(sized);
  });

  it('does not record an empty resize and resolves resizing before undo', () => {
    const store = makeStore();
    const before = store.getState().snapshot;
    store.getState().beginResize();
    store.getState().endResize();
    expect(store.getState().serial).toBe(0);
    expect(store.getState().past).toHaveLength(0);
    store.getState().beginResize();
    store.getState().resize(before.document.nodes[0].id, { width: 310, height: 150 });
    store.getState().undo();
    expect(store.getState().resizeOrigin).toBeNull();
    expect(store.getState().snapshot).toEqual(before);
    store.getState().redo();
    expect(store.getState().snapshot.document.nodes[0]).toMatchObject({ width: 310, height: 150 });
  });

  it('persists explicit sizes that match natural content size and only skips identical saved sizes', () => {
    const store = makeStore();
    const original = store.getState().snapshot;
    const root = original.document.nodes[0];
    const natural = nodeSize(root);
    store.getState().beginResize();
    store.getState().resize(root.id, natural);
    store.getState().endResize();
    expect(store.getState().snapshot.document.nodes[0]).toMatchObject(natural);
    expect(store.getState().serial).toBe(1);
    store.getState().beginResize();
    store.getState().resize(root.id, natural);
    store.getState().endResize();
    expect(store.getState().serial).toBe(1);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(original);

    store.getState().setText(root.id, 'A topic with several lines of text that expands beyond its saved minimum height.');
    store.getState().beginResize();
    store.getState().resize(root.id, { width: 220, height: 56 });
    store.getState().endResize();
    const expandedSize = nodeSize(store.getState().snapshot.document.nodes[0]);
    expect(expandedSize.height).toBeGreaterThan(56);
    store.getState().beginResize();
    store.getState().resize(root.id, expandedSize);
    store.getState().endResize();
    store.getState().setText(root.id, 'Short');
    expect(store.getState().snapshot.document.nodes[0].height).toBe(expandedSize.height);
    expect(nodeSize(store.getState().snapshot.document.nodes[0]).height).toBe(expandedSize.height);
  });
});

describe('map structures', () => {
  it.each<MapLayout>(['orgchart', 'tree-right', 'tree-left'])('changes to %s in one undoable step and retains that structure when aligning and adding', layout => {
    const store = makeStore();
    const before = store.getState().snapshot;
    const root = before.document.nodes[0];
    store.getState().setLayout(layout);
    const after = store.getState().snapshot;
    expect(after.document.layout).toBe(layout);
    expect(after.document.nodes).toEqual(alignTree(before.document.nodes, {}, layout));
    expect(store.getState().past).toHaveLength(1);
    expect(store.getState().serial).toBe(1);
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
    store.getState().redo();
    expect(store.getState().snapshot).toEqual(after);
    store.getState().setLayout(layout);
    expect(store.getState().past).toHaveLength(1);
    store.getState().align();
    expect(store.getState().snapshot.document.nodes).toEqual(after.document.nodes);
    store.getState().select(root.id);
    store.getState().add();
    const added = store.getState().snapshot.document.nodes.at(-1)!;
    if (layout === 'orgchart') expect(added.y).toBeGreaterThan(root.y + nodeSize(root).height);
    else if (layout === 'tree-right') expect(added.x).toBeGreaterThan(root.x + nodeSize(root).width);
    else expect(added.x + nodeSize(added).width).toBeLessThan(root.x);
    expect(store.getState().snapshot.document.layout).toBe(layout);
  });

  it('treats a document without layout or size fields as the original mindmap structure', () => {
    const store = makeStore();
    const legacy = { ...store.getState().snapshot, document: { ...store.getState().snapshot.document } };
    delete legacy.document.layout;
    store.getState().restore(legacy);
    const serial = store.getState().serial;
    store.getState().setLayout('mindmap');
    expect(store.getState().serial).toBe(serial);
    store.getState().align();
    expect(store.getState().snapshot.document.nodes).toEqual(alignTree(legacy.document.nodes));
    expect(store.getState().snapshot.document.nodes.every(n => n.width === undefined && n.height === undefined)).toBe(true);
  });

  it('reparents org chart branches below their parent without recoloring their descendants', () => {
    const store = makeStore();
    store.getState().setLayout('orgchart');
    const before = store.getState().snapshot;
    const [moving, target] = childrenOf(before.document.nodes, before.document.nodes[0].id);
    store.getState().beginDrag();
    store.getState().drag(moving.id, target.x, target.y, target.id);
    store.getState().endDrag(moving.id);
    const after = store.getState().snapshot;
    const relocated = after.document.nodes.find(n => n.id === moving.id)!;
    expect(relocated.parentId).toBe(target.id);
    expect(relocated.y).toBe(target.y + nodeSize(target).height + 95);
    expect(after.document.nodes.map(n => n.color)).toEqual(before.document.nodes.map(n => n.color));
    const branch = descendants(after.document.nodes, moving.id);
    const visible = visibleNodes(after.document.nodes);
    for (const a of visible.filter(n => branch.has(n.id))) for (const b of visible.filter(n => !branch.has(n.id))) {
      const sa = nodeSize(a), sb = nodeSize(b);
      expect(a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y).toBe(false);
    }
    store.getState().undo();
    expect(store.getState().snapshot).toEqual(before);
  });
});
