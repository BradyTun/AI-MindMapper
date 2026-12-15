import { z } from 'zod';
import { NODE_MAX_HEIGHT, NODE_MAX_WIDTH, NODE_MIN_HEIGHT, NODE_MIN_WIDTH } from './types';
export const titleSchema = z.string().trim().min(1).max(160);
export const folderSchema = z.object({ name: z.string().trim().min(1).max(120) });
export const documentSchema = z.object({
  version: z.literal(1),
  layout: z.enum(['mindmap', 'orgchart', 'tree-right', 'tree-left']).optional(),
  nodes: z.array(z.object({
    id: z.uuid(), parentId: z.uuid().nullable(), order: z.number().int().min(0),
    text: z.string().max(5000), x: z.number().finite().min(-1000000).max(1000000), y: z.number().finite().min(-1000000).max(1000000),
    side: z.enum(['left', 'right']), color: z.enum(['sage', 'peach', 'lavender', 'blue', 'rose', 'sand']), collapsed: z.boolean(),
    width: z.number().finite().min(NODE_MIN_WIDTH).max(NODE_MAX_WIDTH).optional(),
    height: z.number().finite().min(NODE_MIN_HEIGHT).max(NODE_MAX_HEIGHT).optional(),
  })).min(1).max(2000),
  viewport: z.object({ x: z.number().finite(), y: z.number().finite(), zoom: z.number().min(0.1).max(3) }),
}).superRefine((doc, ctx) => {
  if (new TextEncoder().encode(JSON.stringify(doc)).byteLength > 3.5 * 1024 * 1024) {
    ctx.addIssue({ code: 'custom', message: 'This map is too large. Keep its document below 3.5 MB.' });
  }
  const ids = new Set(doc.nodes.map(n => n.id));
  const parents = new Map(doc.nodes.map(n => [n.id, n.parentId]));
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  let invalid = ids.size !== doc.nodes.length || doc.nodes.filter(n => n.parentId === null).length !== 1;
  for (const n of doc.nodes) {
    const seen = new Set<string>(); let current: string | null = n.id;
    while (current !== null) {
      if (seen.has(current) || !ids.has(current)) { invalid = true; break; }
      seen.add(current); current = parents.get(current) ?? null;
    }
  }
  if (invalid) ctx.addIssue({ code: 'custom', message: 'A map must be one connected tree with unique nodes and no cycles.' });
  if (doc.nodes.some(n => {
    const parent = n.parentId ? byId.get(n.parentId) : undefined;
    return parent?.parentId != null && parent.side !== n.side;
  })) ctx.addIssue({ code: 'custom', message: 'All topics in a branch must use the same side of the central topic.' });
});
export const createMapSchema = z.object({ title: titleSchema, folderId: z.uuid().nullable().default(null), document: documentSchema });
export const updateMapSchema = createMapSchema.extend({ revision: z.number().int().positive() });
export const exportSchema = z.object({ format: z.enum(['brady-maps','kyawko-maps']), version: z.literal(1), title: titleSchema, document: documentSchema });
