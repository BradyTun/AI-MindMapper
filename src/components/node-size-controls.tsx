'use client';
import { useEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import { Scaling } from 'lucide-react';
import { NODE_MIN_WIDTH, NODE_MAX_WIDTH, NODE_MIN_HEIGHT, NODE_MAX_HEIGHT, type MindNode } from '@/lib/types';
import { nodeSize } from '@/lib/tree';
import { useEditor } from './editor-context';

export function NodeSizeControls({ node }: { node: MindNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const flow = useReactFlow();
  const beginResize = useEditor(s => s.beginResize);
  const resize = useEditor(s => s.resize);
  const endResize = useEditor(s => s.endResize);
  const resetSize = useEditor(s => s.resetSize);
  const measured = flow.getNode(node.id)?.measured;
  const size = nodeSize(node);
  const width = Math.round(node.width ?? measured?.width ?? size.width);
  const height = Math.min(NODE_MAX_HEIGHT, Math.round(node.height ?? measured?.height ?? size.height));
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as globalThis.Node)) menu.current?.removeAttribute('open');
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) {
        event.stopPropagation();
        menu.current.removeAttribute('open');
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    menu.current?.addEventListener('keydown', escape);
    const element = menu.current;
    return () => { document.removeEventListener('pointerdown', close); element?.removeEventListener('keydown', escape); };
  }, []);
  return <details ref={menu} className="node-size-menu">
    <summary className="icon-button" aria-label="Node size" title="Node size"><Scaling size={17} /></summary>
    <form className="node-size-popover" aria-label="Node size settings" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      beginResize();
      resize(node.id, { width: Number(data.get('width')), height: Number(data.get('height')) });
      endResize();
      menu.current?.removeAttribute('open');
    }}>
      <strong>Node size</strong>
      <p>Drag a corner, or enter a size in pixels. Text can expand the height.</p>
      <div className="node-size-fields">
        <label>Width<input key={`width-${width}`} aria-label="Node width" name="width" type="number" required min={NODE_MIN_WIDTH} max={NODE_MAX_WIDTH} defaultValue={width} /></label>
        <label>Height<input key={`height-${height}`} aria-label="Node height" name="height" type="number" required min={NODE_MIN_HEIGHT} max={NODE_MAX_HEIGHT} defaultValue={height} /></label>
      </div>
      <div className="node-size-actions"><button type="button" className="secondary-button" onClick={() => { resetSize(node.id); menu.current?.removeAttribute('open'); }}>Reset size</button><button type="submit" className="primary-button">Apply size</button></div>
    </form>
  </details>;
}
