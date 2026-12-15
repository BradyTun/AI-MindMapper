export const palette = {
  lavender: { fill: '#28234a', stroke: '#a5b4fc', text: '#ede9fe' },
  blue: { fill: '#172c44', stroke: '#7dd3fc', text: '#e0f2fe' },
  sage: { fill: '#162e29', stroke: '#6ee7b7', text: '#d1fae5' },
  peach: { fill: '#342116', stroke: '#fdba74', text: '#ffedd5' },
  rose: { fill: '#361f32', stroke: '#f9a8d4', text: '#fce7f3' },
  sand: { fill: '#302914', stroke: '#fde68a', text: '#fef3c7' },
} as const;
export type Color = keyof typeof palette;
export type MapLayout = 'mindmap' | 'orgchart' | 'tree-right' | 'tree-left';
export const NODE_MIN_WIDTH = 140;
export const NODE_MAX_WIDTH = 640;
export const NODE_MIN_HEIGHT = 56;
export const NODE_MAX_HEIGHT = 600;
export type MindNode = {
  id: string; parentId: string | null; order: number; text: string;
  x: number; y: number; side: 'left' | 'right'; color: Color; collapsed: boolean;
  width?: number; height?: number;
};
export type MapDocument = { version: 1; layout?: MapLayout; nodes: MindNode[]; viewport: { x: number; y: number; zoom: number } };
export type MindMap = { id: string; title: string; folderId: string | null; document: MapDocument; revision: number; createdAt: string; updatedAt: string };
export type Folder = { id: string; name: string; createdAt: string };
export type Library = { maps: MindMap[]; folders: Folder[] };
export type User = { id: string; email: string; name: string; createdAt: string };
