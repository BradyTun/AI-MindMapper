import { MapDocument, MapLayout, MindNode, Color, palette } from './types';

export const childrenOf = (nodes: MindNode[], id: string) => nodes.filter(n => n.parentId === id).sort((a, b) => a.order - b.order);
export function descendants(nodes: MindNode[], id: string): Set<string> {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length) {
    const current = queue.pop()!;
    if (result.has(current)) continue;
    result.add(current);
    for (const n of nodes) if (n.parentId === current) queue.push(n.id);
  }
  return result;
}
export function visibleNodes(nodes: MindNode[]) {
  const hidden = new Set<string>();
  for (const n of nodes) if (n.collapsed) for (const id of descendants(nodes, n.id)) if (id !== n.id) hidden.add(id);
  return nodes.filter(n => !hidden.has(n.id));
}
export function nodeSize(n: MindNode) {
  const root = n.parentId === null;
  const width = n.width ?? (root ? 220 : 190);
  // Fallback before React Flow measures the node: include its real padding and
  // line height, with extra allowance for wider glyphs and word wrapping.
  const columns = (root ? 18 : 22) * Math.max(1, width - (root ? 44 : 40)) / (root ? 176 : 150);
  const lines = n.text.split('\n').reduce((sum, line) => {
    const length = [...line].reduce((width, char) => width + (/[^\x00-\x7f]/.test(char) ? 2 : /[MW@#%]/.test(char) ? 1.7 : 1), 0);
    return sum + Math.max(1, Math.ceil(length / columns));
  }, 0);
  return { width, height: Math.max(n.height ?? (root ? 76 : 56), (root ? 48 : 34) + lines * (root ? 29 : 22)) };
}
export function alignTree(nodes: MindNode[], measured: Record<string, { width: number; height: number }> = {}, layout: MapLayout = 'mindmap'): MindNode[] {
  const root = nodes.find(n => n.parentId === null);
  if (!root || root.collapsed) return nodes;
  const sizes = (n: MindNode) => {
    const actual = measured[n.id];
    if (!actual) return nodeSize(n);
    return { width: n.width ?? actual.width, height: Math.max(n.height ?? 0, actual.height) };
  };
  const children = new Map<string, MindNode[]>();
  for (const n of nodes) if (n.parentId !== null) {
    const siblings = children.get(n.parentId) ?? [];
    siblings.push(n);
    children.set(n.parentId, siblings);
  }
  for (const siblings of children.values()) siblings.sort((a, b) => a.order - b.order);
  const kidsOf = (n: MindNode) => n.collapsed ? [] : children.get(n.id) ?? [];
  const vertical = layout === 'orgchart';
  const gap = 26;
  const levelGap = 95;
  const depthHeights: number[] = [];
  const spans = new Map<string, number>();
  const span = (n: MindNode, depth: number): number => {
    const kids = kidsOf(n);
    const size = sizes(n);
    depthHeights[depth] = Math.max(depthHeights[depth] ?? 0, size.height);
    const value = Math.max(vertical ? size.width : size.height, kids.reduce((s, k) => s + span(k, depth + 1), 0) + Math.max(0, kids.length - 1) * gap);
    spans.set(n.id, value);
    return value;
  };
  span(root, 0);
  const positions = new Map<string, { x: number; y: number }>();
  positions.set(root.id, { x: root.x, y: root.y });
  const arrange = (parent: MindNode, kids: MindNode[], side: 'left' | 'right', center: number, depth: number) => {
    const total = kids.reduce((s, n) => s + spans.get(n.id)!, 0) + Math.max(0, kids.length - 1) * gap;
    let top = center - total / 2;
    for (const n of kids) {
      const pos = positions.get(parent.id)!;
      const extent = spans.get(n.id)!;
      const x = vertical ? top + extent / 2 - sizes(n).width / 2
        : side === 'right' ? pos.x + sizes(parent).width + levelGap : pos.x - sizes(n).width - levelGap;
      const y = vertical ? pos.y + depthHeights[depth] + levelGap : top + extent / 2 - sizes(n).height / 2;
      positions.set(n.id, { x, y });
      arrange(n, kidsOf(n), side, top + extent / 2, depth + 1);
      top += extent + gap;
    }
  };
  if (layout === 'mindmap') {
    for (const side of ['left', 'right'] as const) arrange(root, kidsOf(root).filter(n => n.side === side), side, root.y + sizes(root).height / 2, 0);
  } else {
    arrange(root, kidsOf(root), layout === 'tree-left' ? 'left' : 'right', vertical ? root.x + sizes(root).width / 2 : root.y + sizes(root).height / 2, 0);
  }
  return nodes.map(n => positions.has(n.id) ? { ...n, ...positions.get(n.id)! } : n);
}
export function addNode(nodes: MindNode[], parentId: string, text = 'New idea', layout: MapLayout = 'mindmap'): { nodes: MindNode[]; id: string } {
  const parent = nodes.find(n => n.id === parentId)!;
  const kids = childrenOf(nodes, parentId);
  const rightCount = kids.filter(n => n.side === 'right').length;
  const side = parent.parentId === null
    ? layout === 'tree-left' ? 'left' : layout === 'tree-right' ? 'right' : (rightCount <= kids.length / 2 ? 'right' : 'left')
    : parent.side;
  const colors = Object.keys(palette) as Color[];
  const node: MindNode = {
    id: crypto.randomUUID(), parentId, order: kids.length ? Math.max(...kids.map(n => n.order)) + 1 : 0,
    text, side, color: parent.parentId === null ? colors[kids.length % colors.length] : parent.color,
    x: 0, y: 0, collapsed: false,
  };
  const size = nodeSize(node), parentSize = nodeSize(parent);
  const positionSide = layout === 'tree-left' ? 'left' : layout === 'tree-right' ? 'right' : side;
  node.x = layout === 'orgchart' ? parent.x + (parentSize.width - size.width) / 2
    : positionSide === 'right' ? parent.x + parentSize.width + 95 : parent.x - size.width - 95;
  node.y = layout === 'orgchart' ? parent.y + parentSize.height + 95 : parent.y + (parentSize.height - size.height) / 2;
  const expanded = nodes.map(n => n.id === parentId ? { ...n, collapsed: false } : n);
  const visible = visibleNodes(expanded);
  // Jump past intersecting boxes along the sibling axis, keeping every existing
  // position intact and respecting unusually wide or tall resized nodes.
  let overlaps: MindNode[];
  while ((overlaps = visible.filter(n => {
    const other = nodeSize(n);
    return node.x < n.x + other.width + 20 && node.x + size.width + 20 > n.x
      && node.y < n.y + other.height + 20 && node.y + size.height + 20 > n.y;
  })).length) {
    if (layout === 'orgchart') node.x = Math.max(...overlaps.map(n => n.x + nodeSize(n).width + 26));
    else node.y = Math.max(...overlaps.map(n => n.y + nodeSize(n).height + 26));
  }
  return { nodes: [...expanded, node], id: node.id };
}
export function reparent(nodes: MindNode[], id: string, parentId: string): MindNode[] {
  const node = nodes.find(n => n.id === id);
  const parent = nodes.find(n => n.id === parentId);
  if (!node || !parent || node.parentId === null || descendants(nodes, id).has(parentId)) return nodes;
  const branch = descendants(nodes, id);
  return nodes.map(n => n.id === parentId ? { ...n, collapsed: false } : branch.has(n.id) ? {
    ...n, side: parent.parentId === null ? node.side : parent.side,
    ...(n.id === id ? { parentId, order: Math.max(-1, ...childrenOf(nodes, parentId).map(k => k.order)) + 1 } : {}),
  } : n);
}
export function freshDocument(title = 'Untitled map'): MapDocument {
  return { version: 1, nodes: [{ id: crypto.randomUUID(), parentId: null, order: 0, text: title, x: 0, y: 0, side: 'right', color: 'lavender', collapsed: false }], viewport: { x: 0, y: 0, zoom: 1 } };
}
export function remapDocument(doc: MapDocument): MapDocument {
  const ids = new Map(doc.nodes.map(n => [n.id, crypto.randomUUID()]));
  return { ...doc, nodes: doc.nodes.map(n => ({ ...n, id: ids.get(n.id)!, parentId: n.parentId ? ids.get(n.parentId)! : null })) };
}
export function welcomeDocument(): MapDocument {
  const doc = freshDocument('Project plan');
  let nodes = doc.nodes;
  const branches = [
    ['Scope', 'Define requirements', 'Set priorities'],
    ['Timeline', 'Set milestones', 'Review deadlines'],
    ['Research', 'Collect references', 'https://example.com'],
    ['Next steps', 'Assign tasks', 'Schedule a review'],
  ];
  for (const [label, ...leaves] of branches) {
    const added = addNode(nodes, nodes[0].id, label); nodes = added.nodes;
    for (const leaf of leaves) nodes = addNode(nodes, added.id, leaf).nodes;
  }
  return { ...doc, nodes: alignTree(nodes) };
}
