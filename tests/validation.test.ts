import { describe, expect, it } from 'vitest';
import { documentSchema, exportSchema, updateMapSchema } from '../src/lib/validation';
import { welcomeDocument } from '../src/lib/tree';

describe('document and import validation', () => {
  it('accepts the current export format', () => {
    expect(exportSchema.safeParse({ format: 'kyawko-maps', version: 1, title: 'Project', document: welcomeDocument() }).success).toBe(true);
  });

  it('keeps older version-one documents valid without dimensions or a layout', () => {
    const original = welcomeDocument();
    expect(documentSchema.parse(original)).toEqual(original);
    expect(documentSchema.parse(original).layout ?? 'mindmap').toBe('mindmap');
  });

  it.each(['mindmap', 'orgchart', 'tree-right', 'tree-left'])('retains %s layout and custom dimensions through export parsing', layout => {
    const document = { ...welcomeDocument(), layout };
    document.nodes[0].width = 140;
    document.nodes[0].height = 56;
    document.nodes[1].width = 640;
    document.nodes[1].height = 600;
    const input = { format: 'kyawko-maps', version: 1, title: 'Resized map', document };
    expect(exportSchema.parse(JSON.parse(JSON.stringify(input)))).toEqual(input);
  });

  it.each([
    ['width', 139], ['width', 641], ['width', NaN], ['width', Infinity], ['width', null], ['width', '240'],
    ['height', 55], ['height', 601], ['height', -Infinity], ['height', null], ['height', '120'],
  ])('rejects invalid %s dimension %s', (dimension, value) => {
    const doc = welcomeDocument();
    Object.assign(doc.nodes[0], { [dimension]: value });
    expect(documentSchema.safeParse(doc).success).toBe(false);
  });

  it('rejects unsupported layouts', () => {
    expect(documentSchema.safeParse({ ...welcomeDocument(), layout: 'radial' }).success).toBe(false);
  });

  it.each(['duplicate', 'orphan', 'cycle', 'two roots', 'no root', 'self parent'] as const)('rejects %s trees', kind => {
    const doc = welcomeDocument();
    const [root, branch, leaf] = doc.nodes;
    if (kind === 'duplicate') doc.nodes.push({ ...branch });
    if (kind === 'orphan') branch.parentId = crypto.randomUUID();
    if (kind === 'cycle') branch.parentId = leaf.id;
    if (kind === 'two roots') branch.parentId = null;
    if (kind === 'no root') root.parentId = branch.id;
    if (kind === 'self parent') branch.parentId = branch.id;
    expect(documentSchema.safeParse(doc).success).toBe(false);
  });

  it('rejects unsupported formats and invalid coordinates', () => {
    const doc = welcomeDocument();
    expect(documentSchema.safeParse({ ...doc, version: 2 }).success).toBe(false);
    expect(exportSchema.safeParse({ format: 'other-app', version: 1, title: 'Project', document: doc }).success).toBe(false);
    doc.nodes[0].x = Infinity;
    expect(documentSchema.safeParse(doc).success).toBe(false);
  });

  it('rejects imported descendants with inconsistent branch sides', () => {
    const doc = welcomeDocument();
    const leaf = doc.nodes.find(n => n.parentId !== null && n.parentId !== doc.nodes[0].id)!;
    leaf.side = leaf.side === 'left' ? 'right' : 'left';
    expect(documentSchema.safeParse(doc).success).toBe(false);
  });

  it('requires a positive integer revision for optimistic saves', () => {
    const input = { title: 'Project', folderId: null, document: welcomeDocument() };
    expect(updateMapSchema.safeParse(input).success).toBe(false);
    expect(updateMapSchema.safeParse({ ...input, revision: 0 }).success).toBe(false);
    expect(updateMapSchema.safeParse({ ...input, revision: 1 }).success).toBe(true);
  });

  it('enforces the aggregate UTF-8 document limit, including multibyte text', () => {
    const doc = welcomeDocument();
    const root = doc.nodes[0];
    doc.nodes = [root, ...Array.from({ length: 300 }, (_, i) => ({
      ...root, id: crypto.randomUUID(), parentId: root.id, order: i, text: '界'.repeat(4500),
    }))];
    expect(documentSchema.safeParse(doc).success).toBe(false);
    doc.nodes = doc.nodes.slice(0, 200);
    expect(documentSchema.safeParse(doc).success).toBe(true);
  });
});
