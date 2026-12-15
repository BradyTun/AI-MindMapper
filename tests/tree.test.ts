import { describe, expect, it } from 'vitest';
import { addNode, alignTree, childrenOf, descendants, freshDocument, nodeSize, remapDocument, reparent, visibleNodes, welcomeDocument } from '../src/lib/tree';
import { documentSchema } from '../src/lib/validation';
import { MapLayout, MindNode, palette } from '../src/lib/types';

const layouts: MapLayout[] = ['mindmap', 'orgchart', 'tree-right', 'tree-left'];
function expectNoOverlaps(nodes: MindNode[], measured: Record<string, { width: number; height: number }> = {}) {
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach(b => {
    const sa = measured[a.id] ?? nodeSize(a), sb = measured[b.id] ?? nodeSize(b);
    const overlap = a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y;
    expect(overlap, `${a.text} overlaps ${b.text}`).toBe(false);
  }));
}

describe('tree editing', () => {
  it('adds balanced branches without moving existing nodes', () => {
    const original = freshDocument();
    const first = addNode(original.nodes, original.nodes[0].id);
    const second = addNode(first.nodes, original.nodes[0].id);
    expect(second.nodes.slice(0, first.nodes.length)).toEqual(first.nodes);
    expect(childrenOf(second.nodes, original.nodes[0].id).map(n => n.side)).toEqual(['right', 'left']);
    expect(documentSchema.safeParse({ ...original, nodes: second.nodes }).success).toBe(true);
  });

  it('protects root, self and descendants as reparenting targets', () => {
    const nodes = welcomeDocument().nodes;
    const branch = nodes.find(n => n.parentId === nodes[0].id)!;
    const leaf = childrenOf(nodes, branch.id)[0];
    expect(reparent(nodes, nodes[0].id, branch.id)).toBe(nodes);
    expect(reparent(nodes, branch.id, branch.id)).toBe(nodes);
    expect(reparent(nodes, branch.id, leaf.id)).toBe(nodes);
  });

  it('avoids revealed descendants when adding to a collapsed parent', () => {
    const doc = freshDocument();
    const branch = addNode(doc.nodes, doc.nodes[0].id);
    const first = addNode(branch.nodes, branch.id);
    const collapsed = first.nodes.map(n => n.id === branch.id ? { ...n, collapsed: true } : n);
    const second = addNode(collapsed, branch.id);
    const oldChild = second.nodes.find(n => n.id === first.id)!;
    const newChild = second.nodes.find(n => n.id === second.id)!;
    expect(newChild.y).toBeGreaterThanOrEqual(oldChild.y + nodeSize(oldChild).height);
    expect(second.nodes.find(n => n.id === branch.id)?.collapsed).toBe(false);
  });

  it('reparents an entire branch, preserves each node color and expands its target', () => {
    const colors = Object.keys(palette) as MindNode['color'][];
    const nodes = welcomeDocument().nodes.map((n, i) => ({ ...n, color: colors[i % colors.length], width: 180 + i * 5 }));
    const [moving, target] = childrenOf(nodes, nodes[0].id);
    const input = nodes.map(n => n.id === target.id ? { ...n, collapsed: true } : n);
    const result = reparent(input, moving.id, target.id);
    expect(result.find(n => n.id === moving.id)?.parentId).toBe(target.id);
    expect(result.find(n => n.id === target.id)?.collapsed).toBe(false);
    for (const id of descendants(nodes, moving.id)) {
      expect(result.find(n => n.id === id)?.side).toBe(target.side);
    }
    expect(result.map(n => [n.id, n.color, n.width])).toEqual(nodes.map(n => [n.id, n.color, n.width]));
    expect(documentSchema.safeParse({ ...freshDocument(), nodes: result }).success).toBe(true);
  });

  it('hides descendants but preserves their data when collapsed', () => {
    const nodes = welcomeDocument().nodes;
    const branch = childrenOf(nodes, nodes[0].id)[0];
    const collapsed = nodes.map(n => n.id === branch.id ? { ...n, collapsed: true } : n);
    const visible = visibleNodes(collapsed);
    expect(visible.some(n => n.id === branch.id)).toBe(true);
    expect(visible.some(n => n.parentId === branch.id)).toBe(false);
    expect(collapsed).toHaveLength(nodes.length);
  });

  it('creates fresh IDs while retaining all relationships and content', () => {
    const doc = welcomeDocument();
    doc.layout = 'orgchart';
    doc.nodes[0].width = 360;
    doc.nodes[0].height = 180;
    const copy = remapDocument(doc);
    const oldIds = new Set(doc.nodes.map(n => n.id));
    expect(copy.nodes.every(n => !oldIds.has(n.id))).toBe(true);
    expect(copy.nodes.map(n => n.text)).toEqual(doc.nodes.map(n => n.text));
    expect(copy.layout).toBe('orgchart');
    expect(copy.nodes[0]).toMatchObject({ width: 360, height: 180 });
    expect(documentSchema.safeParse(copy).success).toBe(true);
    copy.nodes.forEach((node, index) => {
      const oldParentIndex = doc.nodes.findIndex(n => n.id === doc.nodes[index].parentId);
      expect(node.parentId).toBe(oldParentIndex < 0 ? null : copy.nodes[oldParentIndex].id);
    });
  });

  it.each(layouts)('adds nodes without overlap in %s layout, keeping existing positions', layout => {
    const doc = welcomeDocument();
    const sized = doc.nodes.map((n, i) => ({ ...n, width: 140 + (i % 4) * 130, height: 90 + (i % 3) * 160 }));
    const input = alignTree(sized, {}, layout);
    const parent = childrenOf(input, input[0].id)[1];
    const first = addNode(input, parent.id, 'Added child', layout);
    const second = addNode(first.nodes, parent.id, 'Added sibling', layout);
    expect(second.nodes.slice(0, input.length)).toEqual(input);
    expectNoOverlaps(second.nodes);
    for (const id of [first.id, second.id]) {
      const node = second.nodes.find(n => n.id === id)!;
      if (layout === 'orgchart') expect(node.y).toBeGreaterThanOrEqual(parent.y + nodeSize(parent).height);
      else if (layout === 'tree-left' || (layout === 'mindmap' && parent.side === 'left')) expect(node.x + nodeSize(node).width).toBeLessThan(parent.x);
      else expect(node.x).toBeGreaterThan(parent.x + nodeSize(parent).width);
    }
    expect(documentSchema.safeParse({ ...doc, layout, nodes: second.nodes }).success).toBe(true);
  });
});

describe('automatic layout', () => {
  it.each(layouts)('respects measured dimensions with no pairwise overlaps in %s layout', layout => {
    const doc = welcomeDocument();
    const measured = Object.fromEntries(doc.nodes.map((n, i) => [n.id, { width: 170 + i * 11, height: 60 + i * 23 }]));
    const output = alignTree(doc.nodes, measured, layout);
    expect(output[0]).toMatchObject({ x: doc.nodes[0].x, y: doc.nodes[0].y });
    output.forEach((a, i) => output.slice(i + 1).forEach(b => {
      const sa = measured[a.id], sb = measured[b.id];
      const overlap = a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y;
      expect(overlap, `${a.text} overlaps ${b.text}`).toBe(false);
    }));
    expect(output.map(n => [n.parentId, n.order, n.side])).toEqual(doc.nodes.map(n => [n.parentId, n.order, n.side]));
  });

  it('uses taller fallback sizes for multiline and long text', () => {
    const node = freshDocument().nodes[0];
    expect(nodeSize({ ...node, text: 'a\nb\nc\nd\ne' }).height).toBeGreaterThan(nodeSize(node).height);
    expect(nodeSize({ ...node, text: 'x'.repeat(300) }).height).toBeGreaterThan(nodeSize(node).height);
    expect(nodeSize({ ...node, text: 'Hello\nWorld' }).height).toBeGreaterThanOrEqual(48 + 2 * 29);
  });

  it('honors custom dimensions while allowing enough height for wrapped text', () => {
    const node = { ...freshDocument().nodes[0], text: 'A short topic', width: 420, height: 210 };
    expect(nodeSize(node)).toEqual({ width: 420, height: 210 });
    const long = { ...node, text: 'A long topic '.repeat(30), height: 56 };
    expect(nodeSize({ ...long, width: 140 }).height).toBeGreaterThan(nodeSize({ ...long, width: 640 }).height);
    expect(nodeSize({ ...long, width: 140 }).height).toBeGreaterThan(long.height);
  });

  it.each(layouts)('arranges resized nodes without overlap in %s layout and keeps branch data', layout => {
    const doc = welcomeDocument();
    const input = doc.nodes.map((n, i) => ({ ...n, width: 140 + (i % 5) * 125, height: 56 + (i % 4) * 170 }));
    const output = alignTree(input, {}, layout);
    expect(output[0]).toEqual(input[0]);
    expectNoOverlaps(output);
    expect(alignTree(output, {}, layout)).toEqual(output);
    expect(output.map((n, i) => ({ ...n, x: input[i].x, y: input[i].y }))).toEqual(input);
    for (const node of output.filter(n => n.parentId)) {
      const parent = output.find(n => n.id === node.parentId)!;
      if (layout === 'orgchart') expect(node.y).toBeGreaterThan(parent.y + nodeSize(parent).height);
      else if (layout === 'tree-left' || (layout === 'mindmap' && node.side === 'left')) expect(node.x + nodeSize(node).width).toBeLessThan(parent.x);
      else expect(node.x).toBeGreaterThan(parent.x + nodeSize(parent).width);
    }
    if (layout === 'orgchart') {
      const depth = (n: MindNode): number => n.parentId ? depth(output.find(p => p.id === n.parentId)!) + 1 : 0;
      for (const level of [1, 2]) expect(new Set(output.filter(n => depth(n) === level).map(n => n.y)).size).toBe(1);
    }
  });

  it.each(layouts)('preserves hidden descendant positions and custom colors in %s layout', layout => {
    const doc = welcomeDocument();
    const branch = childrenOf(doc.nodes, doc.nodes[0].id)[0];
    const hidden = descendants(doc.nodes, branch.id);
    hidden.delete(branch.id);
    const input = doc.nodes.map(n => n.id === branch.id ? { ...n, collapsed: true } : n);
    const output = alignTree(input, {}, layout);
    expect(output.filter(n => hidden.has(n.id))).toEqual(input.filter(n => hidden.has(n.id)));
    expectNoOverlaps(visibleNodes(output));
    expect(documentSchema.safeParse({ ...doc, layout, nodes: output }).success).toBe(true);
  });

  it('leaves a collapsed root and hidden descendants untouched', () => {
    const nodes = welcomeDocument().nodes.map(n => n.parentId === null ? { ...n, collapsed: true } : n);
    expect(alignTree(nodes)).toEqual(nodes);
  });
});
