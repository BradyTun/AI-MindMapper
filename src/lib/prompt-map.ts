import { alignTree, freshDocument } from './tree';
import type { MapDocument, MindNode, Color } from './types';

type OutlineNode = { text?: unknown; children?: unknown };
export type MindmapOutline = { title?: unknown; nodes?: unknown };

const colors: Color[] = ['lavender', 'blue', 'sage', 'peach', 'rose', 'sand'];

function cleanText(value: unknown, max = 120) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function asChildren(value: unknown): OutlineNode[] {
  return Array.isArray(value) ? value.filter((v): v is OutlineNode => !!v && typeof v === 'object') : [];
}

export function outlineToDocument(outline: MindmapOutline, fallbackTitle: string): MapDocument {
  const title = cleanText(outline.title, 160) || fallbackTitle.slice(0, 160) || 'Untitled map';
  const doc = freshDocument(title);
  let nodes: MindNode[] = doc.nodes;
  const rootId = nodes[0].id;
  let total = 1;

  const add = (parentId: string, item: OutlineNode, depth: number, color: Color) => {
    if (total >= 120 || depth > 4) return;
    const text = cleanText(item.text, 120);
    if (!text) return;
    const id = crypto.randomUUID();
    const kids = nodes.filter(n => n.parentId === parentId);
    const order = kids.length ? Math.max(...kids.map(n => n.order)) + 1 : 0;
    const parent = nodes.find(n => n.id === parentId)!;
    const side = parent.parentId === null ? (kids.filter(n => n.side === 'right').length <= kids.length / 2 ? 'right' : 'left') : parent.side;
    const node: MindNode = { id, parentId, order, text, x: 0, y: 0, side, color, collapsed: false };
    nodes = [...nodes, node];
    total++;
    for (const child of asChildren(item.children).slice(0, 8)) add(id, child, depth + 1, color);
  };

  const roots = asChildren(outline.nodes).slice(0, 8);
  roots.forEach((item, i) => add(rootId, item, 1, colors[i % colors.length]));
  if (nodes.length === 1) {
    // fallback: make a small useful starter
    for (const [i, text] of ['Key ideas', 'Details', 'Examples', 'Next steps'].entries()) {
      add(rootId, { text }, 1, colors[i % colors.length]);
    }
  }
  return { ...doc, nodes: alignTree(nodes) };
}

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try { return JSON.parse(trimmed); } catch {}
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) try { return JSON.parse(fenced[1].trim()); } catch {}
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
  throw new Error('Model returned invalid JSON.');
}
