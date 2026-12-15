'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Handle, NodeResizer, NodeToolbar, Position, useStore, type NodeProps, type Node, type OnResize, type OnResizeEnd, type OnResizeStart } from '@xyflow/react';
import { ChevronRight, GitBranch, Plus, ExternalLink } from 'lucide-react';
import { MindNode as MindNodeType, palette } from '@/lib/types';
import { splitLinks } from '@/lib/links';
import { useEditor } from './editor-context';
import './node-resize.css';
export type CanvasNode = Node<{ mind: MindNodeType; childCount: number }, 'mind'>;

export const MindNode = memo(function MindNode({ data, selected }: NodeProps<CanvasNode>) {
  const { mind, childCount } = data;
  const editing = useEditor(s => s.editingId === mind.id);
  const drop = useEditor(s => s.dropTarget === mind.id);
  const edit = useEditor(s => s.edit);
  const setText = useEditor(s => s.setText);
  const select = useEditor(s => s.select);
  const collapse = useEditor(s => s.collapse);
  const add = useEditor(s => s.add);
  const beginResize = useEditor(s => s.beginResize);
  const resize = useEditor(s => s.resize);
  const endResize = useEditor(s => s.endResize);
  const layout = useEditor(s => s.snapshot.document.layout ?? 'mindmap');
  const viewport = useStore(s => selected ? s.transform : null);
  const [draft, setDraft] = useState(mind.text);
  const [appendButton, setAppendButton] = useState<HTMLButtonElement | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const nodeElement = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const resizing = useRef(false);
  const color = palette[mind.color];
  const root = mind.parentId === null;
  const foldLeft = layout === 'tree-left' || (layout === 'mindmap' && mind.side === 'left' && !root);
  const resizeStart = useCallback<OnResizeStart>(() => { select(mind.id); }, [mind.id, select]);
  const resizeMove = useCallback<OnResize>((_, { width, height, x, y }) => {
    // A click without movement never emits onResizeEnd, so begin on the first change.
    if (!resizing.current) { beginResize(); resizing.current = true; }
    resize(mind.id, { width, height, x, y });
  }, [beginResize, mind.id, resize]);
  const resizeEnd = useCallback<OnResizeEnd>(() => {
    if (resizing.current) { resizing.current = false; endResize(); }
  }, [endResize]);
  useEffect(() => () => {
    if (resizing.current) { resizing.current = false; endResize(); }
  }, [endResize]);
  useLayoutEffect(() => {
    const toolbar = appendButton?.parentElement;
    const canvas = toolbar?.closest('.react-flow');
    if (!selected || editing || !viewport || !toolbar || !canvas) return;
    let frame = 0;
    const clampToolbar = () => {
      // NodeToolbar follows the node; keep its measured controls inside the canvas.
      toolbar.style.translate = '0px 0px';
      const bounds = canvas.getBoundingClientRect();
      const box = toolbar.getBoundingClientRect();
      const left = Math.max(8, bounds.left + 8), right = Math.min(window.innerWidth - 8, bounds.right - 8);
      const top = Math.max(8, bounds.top + 8), bottom = Math.min(window.innerHeight - 8, bounds.bottom - 8);
      const x = Math.max(left, Math.min(box.x, right - box.width));
      const y = Math.max(top, Math.min(box.y, bottom - box.height));
      toolbar.style.translate = `${x - box.x}px ${y - box.y}px`;
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(clampToolbar); };
    clampToolbar();
    const observer = new ResizeObserver(schedule);
    observer.observe(toolbar);
    observer.observe(canvas);
    if (nodeElement.current) observer.observe(nodeElement.current);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [appendButton, selected, editing, viewport, mind.x, mind.y, mind.width, mind.height, layout]);
  useLayoutEffect(() => {
    if (editing && area.current) { cancelled.current = false; setDraft(mind.text); area.current.focus(); area.current.select(); }
  }, [editing, mind.text]);
  useLayoutEffect(() => {
    if (area.current) { area.current.style.height = '0px'; area.current.style.height = `${area.current.scrollHeight}px`; }
  }, [draft, editing]);
  const start = () => { cancelled.current = false; setDraft(mind.text); edit(mind.id); };
  const finish = () => { if (!cancelled.current) setText(mind.id, draft); edit(null); };
  return <div ref={nodeElement} className={`mind-node ${root ? 'root-node' : ''} ${selected ? 'is-selected' : ''} ${drop ? 'drop-target' : ''}`} style={{ '--branch-fill': color.fill, '--branch-stroke': color.stroke, '--branch-text': color.text, width: mind.width ?? (root ? 220 : 190), minHeight: mind.height ?? (root ? 76 : 56) } as CSSProperties} onDoubleClick={start}>
    <NodeResizer nodeId={mind.id} isVisible={selected && !editing} minWidth={140} maxWidth={640} minHeight={56} maxHeight={600} handleClassName="node-resize-handle node-controls" lineClassName="node-resize-line node-controls" onResizeStart={resizeStart} onResize={resizeMove} onResizeEnd={resizeEnd} />
    <Handle id="left" type="source" position={Position.Left} isConnectable={false} />
    <Handle id="right" type="source" position={Position.Right} isConnectable={false} />
    <Handle id="top" type="source" position={Position.Top} isConnectable={false} />
    <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} />
    <Handle id="target-left" type="target" position={Position.Left} isConnectable={false} />
    <Handle id="target-right" type="target" position={Position.Right} isConnectable={false} />
    <Handle id="target-top" type="target" position={Position.Top} isConnectable={false} />
    <Handle id="target-bottom" type="target" position={Position.Bottom} isConnectable={false} />
    {editing ? <textarea ref={area} className="node-input nodrag nowheel" aria-label="Node text" maxLength={5000} value={draft} onChange={e => setDraft(e.target.value)} onBlur={finish} onKeyDown={e => {
      e.stopPropagation();
      if (e.key === 'Escape') { cancelled.current = true; edit(null); }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(); }
      if (e.key === 'Tab') { e.preventDefault(); finish(); add(); }
    }} /> : <div className="node-label">{splitLinks(mind.text || 'Untitled idea').map((part, i) => part.href ? <a key={i} href={part.href} title={part.href} target="_blank" rel="noopener noreferrer" className="node-link nodrag" onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>{part.text}<ExternalLink size={11} /></a> : <span key={i}>{part.text}</span>)}</div>}
    {childCount > 0 && <button aria-label={mind.collapsed ? 'Expand branch' : 'Collapse branch'} title={mind.collapsed ? 'Expand branch' : 'Collapse branch'} className={`fold-button nodrag node-controls ${layout === 'orgchart' ? 'fold-bottom' : foldLeft ? 'fold-left' : ''} ${mind.collapsed ? 'folded' : ''}`} onClick={e => { e.stopPropagation(); collapse(mind.id); }}>{mind.collapsed ? childCount : <ChevronRight size={11} />}</button>}
    <NodeToolbar nodeId={mind.id} isVisible={selected && !editing} position={Position.Bottom} offset={layout === 'orgchart' && childCount > 0 ? 24 : 12} className="node-append-actions nodrag node-controls" role="group" aria-label="Append nodes" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
      <button type="button" className="node-append-button sibling" disabled={root} title={root ? 'The central topic cannot have siblings' : 'Add sibling · Enter'} aria-label="Add sibling node" onClick={e => { e.stopPropagation(); select(mind.id); add(true); }}><GitBranch size={12} aria-hidden="true" /><span>Add sibling</span></button>
      <button ref={setAppendButton} type="button" className="node-append-button child" title="Add child · Tab" aria-label="Add child node" onClick={e => { e.stopPropagation(); select(mind.id); add(); }}><Plus size={13} aria-hidden="true" /><span>Add child</span></button>
    </NodeToolbar>
  </div>;
});
