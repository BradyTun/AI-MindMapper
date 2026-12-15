import { createStore } from 'zustand/vanilla';
import { Color, MapDocument, MapLayout, MindMap, MindNode, NODE_MIN_WIDTH, NODE_MAX_WIDTH, NODE_MIN_HEIGHT, NODE_MAX_HEIGHT } from './types';
import { addNode, alignTree, descendants, nodeSize, reparent, visibleNodes } from './tree';

function placeReparentedBranch(nodes: MindNode[], id: string, parentId: string, layout: MapLayout): MindNode[] {
  const node = nodes.find(n => n.id === id)!;
  const parent = nodes.find(n => n.id === parentId)!;
  const branch = descendants(nodes, id);
  const side = layout === 'tree-left' ? 'left' : layout === 'tree-right' ? 'right' : node.side;
  const targetX = layout === 'orgchart' ? parent.x + (nodeSize(parent).width - nodeSize(node).width) / 2 : side === 'right' ? parent.x + nodeSize(parent).width + 95 : parent.x - nodeSize(node).width - 95;
  const dx = targetX - node.x;
  const dy = (layout === 'orgchart' ? parent.y + nodeSize(parent).height + 95 : parent.y) - node.y;
  const positioned = nodes.map(n => branch.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n);
  const visible = visibleNodes(positioned);
  const moving = visible.filter(n => branch.has(n.id)).map(n => ({ ...n, ...nodeSize(n) }));
  const others = visible.filter(n => !branch.has(n.id)).map(n => ({ ...n, ...nodeSize(n) }));
  let shift = 0;
  // Resolve collisions without rearranging anyone else's manually placed topics.
  // The bounded fallback puts the branch beneath all obstacles if it is very dense.
  for (let attempt = 0; attempt < 32; attempt++) {
    let next = shift;
    for (const a of moving) for (const b of others) {
      const x = a.x + (layout === 'orgchart' ? shift : 0);
      const y = a.y + (layout === 'orgchart' ? 0 : shift);
      if (x < b.x + b.width + 20 && x + a.width + 20 > b.x && y < b.y + b.height + 20 && y + a.height + 20 > b.y) {
        next = Math.max(next, layout === 'orgchart' ? b.x + b.width + 20 - a.x : b.y + b.height + 20 - a.y);
      }
    }
    if (next === shift) break;
    shift = attempt === 31 ? Math.max(next, Math.max(...others.map(n => layout === 'orgchart' ? n.x + n.width : n.y + n.height)) + 20 - Math.min(...moving.map(n => layout === 'orgchart' ? n.x : n.y))) : next;
  }
  return positioned.map(n => branch.has(n.id) ? { ...n, ...(layout === 'orgchart' ? { x: n.x + shift } : { y: n.y + shift }) } : n);
}

export type Snapshot = { title: string; folderId: string | null; document: MapDocument };
export type EditorState = {
  snapshot: Snapshot; past: Snapshot[]; future: Snapshot[]; serial: number;
  selectedId: string | null; editingId: string | null; dropTarget: string | null;
  dragOrigin: Snapshot | null; resizeOrigin: Snapshot | null;
  select: (id: string | null) => void;
  edit: (id: string | null) => void;
  commit: (change: (s: Snapshot) => Snapshot) => void;
  restore: (snapshot: Snapshot) => void;
  rename: (title: string) => void;
  setText: (id: string, text: string) => void;
  add: (sibling?: boolean) => void;
  remove: () => void;
  color: (color: Color) => void;
  collapse: (id: string) => void;
  align: (measured?: Record<string, { width: number; height: number }>) => void;
  setLayout: (layout: MapLayout, measured?: Record<string, { width: number; height: number }>) => void;
  viewport: (viewport: MapDocument['viewport']) => void;
  undo: () => void; redo: () => void;
  beginDrag: () => void;
  drag: (id: string, x: number, y: number, target: string | null) => void;
  endDrag: (id: string) => void;
  beginResize: () => void;
  resize: (id: string, size: { width: number; height: number; x?: number; y?: number }) => void;
  endResize: () => void;
  resetSize: (id: string) => void;
};
export function createEditorStore(map: MindMap) {
  return createStore<EditorState>((set, get) => ({
    snapshot: { title: map.title, folderId: map.folderId, document: map.document },
    past: [], future: [], serial: 0, selectedId: map.document.nodes[0].id, editingId: null, dropTarget: null, dragOrigin: null, resizeOrigin: null,
    select: selectedId => set({ selectedId }), edit: editingId => set({ editingId, ...(editingId ? { selectedId: editingId } : {}) }),
    commit: change => {
      if (get().resizeOrigin) get().endResize();
      const s = get(); const snapshot = change(s.snapshot);
      if (snapshot === s.snapshot) return;
      set({ snapshot, past: [...s.past.slice(-99), s.snapshot], future: [], serial: s.serial + 1 });
    },
    restore: snapshot => get().commit(() => snapshot),
    rename: title => { if (title.trim() && title.trim() !== get().snapshot.title) get().commit(s => ({ ...s, title: title.trim().slice(0, 160) })); },
    setText: (id, text) => {
      if (get().snapshot.document.nodes.find(n => n.id === id)?.text === text) return;
      get().commit(s => ({ ...s, document: { ...s.document, nodes: s.document.nodes.map(n => n.id === id ? { ...n, text } : n) } }));
    },
    add: (sibling = false) => {
      const { snapshot, selectedId } = get();
      if (snapshot.document.nodes.length >= 2000) return;
      const node = snapshot.document.nodes.find(n => n.id === selectedId) ?? snapshot.document.nodes[0];
      const parentId = sibling && node.parentId ? node.parentId : node.id;
      const result = addNode(snapshot.document.nodes, parentId, 'New idea', snapshot.document.layout ?? 'mindmap');
      get().commit(s => ({ ...s, document: { ...s.document, nodes: result.nodes } }));
      set({ selectedId: result.id, editingId: result.id });
    },
    remove: () => {
      const { snapshot, selectedId } = get(); const node = snapshot.document.nodes.find(n => n.id === selectedId);
      if (!node?.parentId) return;
      const ids = descendants(snapshot.document.nodes, node.id);
      get().commit(s => ({ ...s, document: { ...s.document, nodes: s.document.nodes.filter(n => !ids.has(n.id)) } }));
      set({ selectedId: node.parentId, editingId: null });
    },
    color: color => {
      const { snapshot, selectedId } = get(); if (!selectedId) return;
      const node = snapshot.document.nodes.find(n => n.id === selectedId);
      if (!node || node.color === color) return;
      get().commit(s => ({ ...s, document: { ...s.document, nodes: s.document.nodes.map(n => n.id === selectedId ? { ...n, color } : n) } }));
    },
    collapse: id => get().commit(s => ({ ...s, document: { ...s.document, nodes: s.document.nodes.map(n => n.id === id ? { ...n, collapsed: !n.collapsed } : n) } })),
    align: measured => get().commit(s => ({ ...s, document: { ...s.document, nodes: alignTree(s.document.nodes, measured, s.document.layout ?? 'mindmap') } })),
    setLayout: (layout, measured) => {
      if ((get().snapshot.document.layout ?? 'mindmap') === layout) return;
      get().commit(s => ({ ...s, document: { ...s.document, layout, nodes: alignTree(s.document.nodes, measured, layout) } }));
    },
    viewport: viewport => {
      const s = get(); if (JSON.stringify(viewport) === JSON.stringify(s.snapshot.document.viewport)) return;
      set({ snapshot: { ...s.snapshot, document: { ...s.snapshot.document, viewport } }, serial: s.serial + 1 });
    },
    undo: () => {
      if (get().resizeOrigin) get().endResize();
      const s = get(); if (!s.past.length) return;
      set({ snapshot: s.past.at(-1)!, past: s.past.slice(0, -1), future: [s.snapshot, ...s.future], serial: s.serial + 1, editingId: null });
    },
    redo: () => {
      if (get().resizeOrigin) get().endResize();
      const s = get(); if (!s.future.length) return;
      set({ snapshot: s.future[0], past: [...s.past, s.snapshot], future: s.future.slice(1), serial: s.serial + 1, editingId: null });
    },
    beginDrag: () => { if (!get().resizeOrigin) set({ dragOrigin: get().snapshot, editingId: null }); },
    drag: (id, x, y, dropTarget) => {
      const origin = get().dragOrigin; if (!origin) return;
      const node = origin.document.nodes.find(n => n.id === id)!;
      const ids = descendants(origin.document.nodes, id);
      set({ snapshot: { ...origin, document: { ...origin.document, nodes: origin.document.nodes.map(n => ids.has(n.id) ? { ...n, x: n.x + x - node.x, y: n.y + y - node.y } : n) } }, dropTarget });
    },
    endDrag: id => {
      const s = get(); if (!s.dragOrigin) return;
      let nodes = s.dropTarget ? reparent(s.snapshot.document.nodes, id, s.dropTarget) : s.snapshot.document.nodes;
      if (s.dropTarget && nodes !== s.snapshot.document.nodes) nodes = placeReparentedBranch(nodes, id, s.dropTarget, s.snapshot.document.layout ?? 'mindmap');
      set({ snapshot: { ...s.snapshot, document: { ...s.snapshot.document, nodes } }, past: [...s.past.slice(-99), s.dragOrigin], future: [], dragOrigin: null, dropTarget: null, serial: s.serial + 1 });
    },
    beginResize: () => {
      const s = get();
      if (s.dragOrigin || s.resizeOrigin) return;
      set({ resizeOrigin: s.snapshot, editingId: null, dropTarget: null });
    },
    resize: (id, size) => {
      const s = get();
      if (!s.resizeOrigin || !Number.isFinite(size.width) || !Number.isFinite(size.height)) return;
      const node = s.snapshot.document.nodes.find(n => n.id === id);
      if (!node) return;
      const width = Math.min(NODE_MAX_WIDTH, Math.max(NODE_MIN_WIDTH, size.width));
      const height = Math.min(NODE_MAX_HEIGHT, Math.max(NODE_MIN_HEIGHT, size.height));
      const x = size.x !== undefined && Number.isFinite(size.x) ? size.x : node.x;
      const y = size.y !== undefined && Number.isFinite(size.y) ? size.y : node.y;
      if (node.width === width && node.height === height && node.x === x && node.y === y) return;
      set({ snapshot: { ...s.snapshot, document: { ...s.snapshot.document, nodes: s.snapshot.document.nodes.map(n => n.id === id ? { ...n, width, height, x, y } : n) } } });
    },
    endResize: () => {
      const s = get();
      if (!s.resizeOrigin) return;
      if (s.snapshot === s.resizeOrigin) { set({ resizeOrigin: null }); return; }
      set({ past: [...s.past.slice(-99), s.resizeOrigin], future: [], resizeOrigin: null, serial: s.serial + 1 });
    },
    resetSize: id => {
      const node = get().snapshot.document.nodes.find(n => n.id === id);
      if (!node || (node.width === undefined && node.height === undefined)) return;
      get().commit(s => ({ ...s, document: { ...s.document, nodes: s.document.nodes.map(n => {
        if (n.id !== id) return n;
        const resized = { ...n };
        delete resized.width;
        delete resized.height;
        return resized;
      }) } }));
    },
  }));
}
export type EditorStore = ReturnType<typeof createEditorStore>;
