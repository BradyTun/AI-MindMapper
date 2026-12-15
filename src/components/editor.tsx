'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, useReactFlow, type Edge, type Viewport } from '@xyflow/react';
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, CircleHelp, Cloud, Download, Expand, FileJson, Hand, Image as ImageIcon, LayoutList, LoaderCircle, Maximize, Minus, MousePointer2, Plus, Redo2, Sparkles, Trash2, Undo2, X, Link2, PanelLeftClose, Pencil, GitBranch, CircleAlert } from 'lucide-react';
import { toPng } from 'html-to-image';
import { api } from '@/lib/api';
import { createEditorStore } from '@/lib/editor-store';
import { childrenOf, descendants, nodeSize, visibleNodes, welcomeDocument } from '@/lib/tree';
import { palette, type Color, type MapLayout, type MindMap } from '@/lib/types';
import { EditorContext, useEditor } from './editor-context';
import { MindNode, type CanvasNode } from './mind-node';
import { NodeSizeControls } from './node-size-controls';
import { useAutosave } from './use-autosave';
import '@xyflow/react/dist/style.css';
import './editor.css';

const nodeTypes = { mind: MindNode };

function Logo() {
  return <span className="editor-logo"><span className="logo-symbol"><GitBranch size={21} strokeWidth={1.7} /></span><span>kyawko<span className="logo-slash"> / </span><span className="logo-light">maps</span></span></span>;
}
function Tool({ label, children, onClick, disabled, active }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; active?: boolean }) {
  return <button type="button" className={`icon-button ${active ? 'active' : ''}`} title={label} aria-label={label} onClick={onClick} disabled={disabled}>{children}</button>;
}
function download(href: string, name: string) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }
function safeFilename(title: string) { return title.replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().slice(0, 100) || 'mind-map'; }

export function EditorLoader({ id }: { id: string }) {
  const [map, setMap] = useState<MindMap | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const result = id === 'demo' ? { id: 'demo', title: 'Project plan', folderId: null, document: welcomeDocument(), revision: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : await api.getMap(id);
        if (live) { setMap(result); setError(''); }
      } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Could not open this map.'); }
    };
    void load(); return () => { live = false; };
  }, [id, attempt]);
  if (error) return <main className="center-state"><CircleAlert size={30} /><h1>Unable to open this map</h1><p>The map may have been removed, or the connection is unavailable.</p><button className="primary-button" onClick={() => { setError(''); setAttempt(n => n + 1); }}>Try again</button><Link href="/">Back to my maps</Link></main>;
  if (!map || map.id !== id) return <main className="center-state"><LoaderCircle className="spin" size={24} /><p>Loading map…</p></main>;
  return <EditorSession key={map.id} map={map} demo={id === 'demo'} />;
}

function EditorSession({ map, demo }: { map: MindMap; demo: boolean }) {
  const [store] = useState(() => createEditorStore(map));
  const saving = useAutosave(store, map, demo);
  return <EditorContext.Provider value={store}><ReactFlowProvider><EditorCanvas demo={demo} saving={saving} /></ReactFlowProvider></EditorContext.Provider>;
}

function EditorCanvas({ demo, saving }: { demo: boolean; saving: ReturnType<typeof useAutosave> }) {
  const router = useRouter();
  const snapshot = useEditor(s => s.snapshot);
  const selectedId = useEditor(s => s.selectedId);
  const editingId = useEditor(s => s.editingId);
  const select = useEditor(s => s.select);
  const edit = useEditor(s => s.edit);
  const add = useEditor(s => s.add);
  const remove = useEditor(s => s.remove);
  const undo = useEditor(s => s.undo);
  const redo = useEditor(s => s.redo);
  const restore = useEditor(s => s.restore);
  const canUndo = useEditor(s => s.past.length > 0);
  const canRedo = useEditor(s => s.future.length > 0);
  const align = useEditor(s => s.align);
  const setLayout = useEditor(s => s.setLayout);
  const rename = useEditor(s => s.rename);
  const color = useEditor(s => s.color);
  const collapse = useEditor(s => s.collapse);
  const beginDrag = useEditor(s => s.beginDrag);
  const drag = useEditor(s => s.drag);
  const endDrag = useEditor(s => s.endDrag);
  const saveViewport = useEditor(s => s.viewport);
  const flow = useReactFlow();
  const [outline, setOutline] = useState(false);
  const [hand, setHand] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const helpDialog = useRef<HTMLDialogElement>(null);
  const aiDialog = useRef<HTMLDialogElement>(null);
  const renameInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const canvasActive = useRef(false);
  const exportMenu = useRef<HTMLDetailsElement>(null);
  const didInit = useRef(false);
  const visible = useMemo(() => visibleNodes(snapshot.document.nodes), [snapshot.document.nodes]);
  const selected = snapshot.document.nodes.find(n => n.id === selectedId);
  const layout = snapshot.document.layout ?? 'mindmap';
  const nodes: CanvasNode[] = useMemo(() => visible.map(mind => ({
    id: mind.id, type: 'mind', position: { x: mind.x, y: mind.y }, selected: mind.id === selectedId,
    data: { mind, childCount: childrenOf(snapshot.document.nodes, mind.id).length },
    style: { width: mind.width, height: 'auto' },
    ariaLabel: mind.text, dragHandle: '.mind-node',
  })), [visible, selectedId, snapshot.document.nodes]);
  const edges: Edge[] = useMemo(() => visible.filter(n => n.parentId).map(n => {
    const side = layout === 'tree-left' ? 'left' : layout === 'tree-right' ? 'right' : n.side;
    return {
      id: `edge-${n.id}`, source: n.parentId!, target: n.id,
      sourceHandle: layout === 'orgchart' ? 'bottom' : side,
      targetHandle: layout === 'orgchart' ? 'target-top' : side === 'left' ? 'target-right' : 'target-left',
      type: layout === 'orgchart' ? 'smoothstep' : 'default',
      style: { stroke: palette[n.color].stroke, strokeWidth: 1.65 }, selectable: false, focusable: false,
    };
  }), [visible, layout]);
  const fit = useCallback(() => { void flow.fitView({ padding: 0.22, duration: 350, maxZoom: 1.1 }); }, [flow]);
  const autoAlign = useCallback(() => {
    const measured: Record<string, { width: number; height: number }> = {};
    for (const n of flow.getNodes()) if (n.measured?.width && n.measured?.height) measured[n.id] = { width: n.measured.width, height: n.measured.height };
    align(measured);
    requestAnimationFrame(() => requestAnimationFrame(fit));
  }, [align, fit, flow]);
  const changeLayout = (next: MapLayout) => {
    const measured: Record<string, { width: number; height: number }> = {};
    for (const n of flow.getNodes()) if (n.measured?.width && n.measured?.height) measured[n.id] = { width: n.measured.width, height: n.measured.height };
    setLayout(next, measured);
    requestAnimationFrame(() => requestAnimationFrame(fit));
  };
  useEffect(() => {
    if (renaming) { renameInput.current?.focus(); renameInput.current?.select(); }
  }, [renaming]);
  useEffect(() => { if (aiOpen) { aiDialog.current?.showModal(); aiDialog.current?.querySelector('textarea')?.focus(); } else aiDialog.current?.close(); }, [aiOpen]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!exportMenu.current?.contains(event.target as HTMLElement)) exportMenu.current?.removeAttribute('open');
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') exportMenu.current?.removeAttribute('open'); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, []);
  useEffect(() => {
    if (!editingId) return;
    const timer = setTimeout(() => {
      const node = flow.getNode(editingId), bounds = canvas.current?.getBoundingClientRect();
      if (!node || !bounds) return;
      const vp = flow.getViewport(), width = node.measured?.width ?? 190, height = node.measured?.height ?? 56;
      const x = node.position.x * vp.zoom + vp.x, y = node.position.y * vp.zoom + vp.y;
      if (vp.zoom < 0.75 || x < 24 || y < 90 || x + width * vp.zoom > bounds.width - 24 || y + height * vp.zoom > bounds.height - 170) {
        void flow.setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: Math.max(0.85, vp.zoom), duration: 180 });
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [editingId, flow]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 6000); return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input,textarea,select,[contenteditable="true"],dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void saving.saveNow(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (target.closest('button,a,summary')) return;
      if (!canvasActive.current || (e.key === 'Tab' && e.shiftKey)) return;
      if (e.key === 'Escape') { select(null); edit(null); setHand(false); }
      else if (e.key === 'Tab' && selectedId) { e.preventDefault(); add(); }
      else if (e.key === 'Enter' && selectedId && target.tagName !== 'BUTTON' && target.tagName !== 'A') { e.preventDefault(); add(true); }
      else if (e.key === 'F2' && selectedId) { e.preventDefault(); edit(selectedId); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) { e.preventDefault(); remove(); }
      else if (e.key.toLowerCase() === 'h') setHand(true);
      else if (e.key.toLowerCase() === 'v') setHand(false);
      else if (e.key === '0') fit();
      else if (e.key === '?') helpDialog.current?.showModal();
    };
    window.addEventListener('keydown', keyboard); return () => window.removeEventListener('keydown', keyboard);
  }, [add, edit, fit, redo, remove, saving, select, selectedId, undo]);

  const generateFromPrompt = async (mode: 'new' | 'edit') => {
    const prompt = aiPrompt.trim();
    if (!prompt || aiBusy) return;
    setAiBusy(true); setAiError('');
    try {
      const payload: Record<string, unknown> = { prompt, title: snapshot.title, mode };
      if (mode === 'edit') payload.current = { title: snapshot.title, document: snapshot.document };
      const res = await fetch('/api/generate-map', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json() as { title?: string; document?: unknown; error?: string };
      if (!res.ok || !data.document) throw new Error(typeof data.error === 'string' ? data.error : 'Could not generate map.');
      restore({ title: (data.title || snapshot.title).slice(0, 160), folderId: snapshot.folderId, document: data.document as typeof snapshot.document });
      setAiOpen(false); setAiPrompt(''); setNotice(mode === 'edit' ? 'Mind map updated. Review and edit as needed.' : 'Mind map generated. Review and edit as needed.');
      requestAnimationFrame(() => requestAnimationFrame(() => { void flow.fitView({ padding: 0.22, duration: 350, maxZoom: 1.1 }); }));
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Could not generate map.');
    } finally { setAiBusy(false); }
  };
  const exportJson = () => {
    exportMenu.current?.removeAttribute('open');
    const blob = new Blob([JSON.stringify({ format: 'kyawko-maps', version: 1, title: snapshot.title, document: snapshot.document }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); download(url, `${safeFilename(snapshot.title)}.json`); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportPng = async () => {
    exportMenu.current?.removeAttribute('open');
    const element = canvas.current?.querySelector<HTMLElement>('.react-flow__viewport'); if (!element) return;
    setExporting(true);
    canvas.current?.classList.add('is-exporting');
    try {
      const bounds = flow.getNodesBounds(flow.getNodes()); const padding = 90;
      const scale = Math.min(1, 6000 / (bounds.width + padding * 2), 6000 / (bounds.height + padding * 2));
      const width = Math.ceil((bounds.width + padding * 2) * scale), height = Math.ceil((bounds.height + padding * 2) * scale);
      const url = await toPng(element, {
        backgroundColor: getComputedStyle(canvas.current!).backgroundColor, width, height, pixelRatio: Math.min(2, 8000 / Math.max(width, height)),
        style: { width: `${width}px`, height: `${height}px`, transform: `translate(${(-bounds.x + padding) * scale}px, ${(-bounds.y + padding) * scale}px) scale(${scale})` },
        filter: node => !(node instanceof HTMLElement && (node.classList.contains('node-controls') || node.classList.contains('react-flow__handle'))),
      });
      download(url, `${safeFilename(snapshot.title)}.png`);
    } catch { setNotice('Could not export the image. Try JSON export to keep a copy of your map.'); }
    finally { canvas.current?.classList.remove('is-exporting'); setExporting(false); }
  };
  const goBack = async () => {
    if (demo || await saving.ensureSaved()) router.push('/app');
  };
  const titleDone = () => { rename(titleDraft); setRenaming(false); };
  const onMove = (_: unknown, viewport: Viewport) => setZoom(viewport.zoom);
  const statuses = { saved: 'All changes saved', saving: 'Saving…', unsaved: 'Unsaved changes', error: 'Save failed', conflict: 'Newer version found', demo: 'Preview · not saved' };
  return <main className="editor-shell">
    <header className="editor-header" onPointerDownCapture={() => { canvasActive.current = false; }} onFocusCapture={() => { canvasActive.current = false; }}>
      <button className="editor-home" onClick={goBack} aria-label="Back to my maps"><Logo /></button>
      <span className="header-divider" />
      <div className="editor-title-group">
        <button className="editor-breadcrumb" onClick={goBack}><ArrowLeft size={11} /> Workspace</button>
        {renaming ? <input ref={renameInput} className="map-title-input" aria-label="Map title" maxLength={160} value={titleDraft} onChange={e => setTitleDraft(e.target.value)} onBlur={titleDone} onKeyDown={e => { if (e.key === 'Enter') titleDone(); if (e.key === 'Escape') setRenaming(false); }} /> : <button className="map-title" title="Rename map" onClick={() => { setTitleDraft(snapshot.title); setRenaming(true); }}>{snapshot.title}<ChevronDown size={13} /></button>}
      </div>
      <div className={`save-state save-${saving.status}`} role="status">{saving.status === 'saving' ? <LoaderCircle className="spin" size={13} /> : saving.status === 'saved' ? <Cloud size={14} /> : saving.status === 'error' || saving.status === 'conflict' ? <CircleAlert size={14} /> : <span className="status-dot" />}<span>{statuses[saving.status]}</span></div>
      <button className="secondary-button ai-generate-button" onClick={() => { setAiError(''); setAiOpen(true); }}><Sparkles size={14} /><span>AI generate</span></button>
      <details ref={exportMenu} className="export-menu"><summary className="secondary-button"><Download size={14} /><span>Export</span><ChevronDown size={12} /></summary><div className="export-popover"><button onClick={exportJson}><FileJson size={16} /><span>Export JSON<small>Editable backup</small></span></button><button disabled={exporting} onClick={() => void exportPng()}>{exporting ? <LoaderCircle className="spin" size={16} /> : <ImageIcon size={16} />}<span>Export image<small>Full visible map · PNG</small></span></button></div></details>
      <span className="avatar" title="Your personal workspace">K</span>
    </header>
    <div className="canvas-area" ref={canvas} onPointerDownCapture={e => { canvasActive.current = !!(e.target as HTMLElement).closest('.react-flow'); }} onFocusCapture={e => { if ((e.target as HTMLElement).closest('.react-flow')) canvasActive.current = true; }}>
      <ReactFlow<CanvasNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} minZoom={0.1} maxZoom={3} nodesDraggable={!hand} nodesConnectable={false} elementsSelectable={!hand} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null} panOnDrag panOnScroll zoomOnDoubleClick={false} fitView defaultViewport={snapshot.document.viewport} fitViewOptions={{ padding: 0.22, maxZoom: 1.1 }}
        onInit={instance => {
          if (didInit.current) return; didInit.current = true;
          const vp = snapshot.document.viewport;
          if (vp.x !== 0 || vp.y !== 0 || vp.zoom !== 1) requestAnimationFrame(() => void instance.setViewport(vp));
        }}
        onMove={onMove} onMoveEnd={(_, viewport) => saveViewport(viewport)}
        onNodeClick={(_, node) => select(node.id)} onPaneClick={() => { select(null); edit(null); }}
        onNodeDoubleClick={(_, node) => edit(node.id)}
        onNodeDragStart={(_, node) => { select(node.id); beginDrag(); }}
        onNodeDrag={(_, node) => {
          const branch = descendants(snapshot.document.nodes, node.id);
          const moving = snapshot.document.nodes.find(n => n.id === node.id)!;
          const size = node.measured ?? nodeSize(moving);
          const cx = node.position.x + (size.width ?? 190) / 2, cy = node.position.y + (size.height ?? 56) / 2;
          const target = flow.getNodes().find(n => !branch.has(n.id) && cx >= n.position.x - 12 && cx <= n.position.x + (n.measured?.width ?? 190) + 12 && cy >= n.position.y - 12 && cy <= n.position.y + (n.measured?.height ?? 56) + 12);
          drag(node.id, node.position.x, node.position.y, target?.id ?? null);
        }}
        onNodeDragStop={(_, node) => endDrag(node.id)}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#343c58" />
      </ReactFlow>

      <div className="canvas-label"><span>{snapshot.document.nodes.length} nodes{visible.length < snapshot.document.nodes.length && <> <i /> {visible.length} visible</>}</span></div>
      <label className="structure-control"><span>Structure</span><select aria-label="Map structure" value={layout} onChange={event => changeLayout(event.target.value as MapLayout)}><option value="mindmap">Mind map</option><option value="orgchart">Org chart</option><option value="tree-right">Tree · right</option><option value="tree-left">Tree · left</option></select></label>
      <div className="canvas-top-tools"><Tool label="Toggle map outline" active={outline} onClick={() => setOutline(v => !v)}><LayoutList size={17} /></Tool><div className="toolbar-separator" /><Tool label="Select tool · V" active={!hand} onClick={() => setHand(false)}><MousePointer2 size={17} /></Tool><Tool label="Pan tool · H" active={hand} onClick={() => setHand(true)}><Hand size={17} /></Tool><div className="toolbar-separator" /><button className="align-button" onClick={autoAlign}><Sparkles size={15} /> Auto-align</button><div className="toolbar-separator" /><Tool label="Undo · Ctrl/⌘ Z" disabled={!canUndo || !!editingId} onClick={undo}><Undo2 size={16} /></Tool><Tool label="Redo · Ctrl/⌘ Shift Z" disabled={!canRedo || !!editingId} onClick={redo}><Redo2 size={16} /></Tool></div>

      {outline && <aside className="outline-panel"><div className="outline-heading"><span>Map outline</span><Tool label="Close outline" onClick={() => setOutline(false)}><PanelLeftClose size={15} /></Tool></div><div className="outline-list">{(() => {
        const root = snapshot.document.nodes.find(n => n.parentId === null)!;
        const render = (id: string, depth: number): ReactNode => {
          const n = snapshot.document.nodes.find(n => n.id === id)!; const children = childrenOf(snapshot.document.nodes, id);
          return <div key={id}><div className={`outline-row ${id === selectedId ? 'selected' : ''}`} style={{ paddingLeft: 12 + Math.min(depth, 8) * 14 }}><button className="outline-fold" aria-label={n.collapsed ? 'Expand branch' : 'Collapse branch'} disabled={!children.length} onClick={() => collapse(id)}>{children.length ? n.collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} /> : <span className="outline-dot" style={{ background: palette[n.color].stroke }} />}</button><button className="outline-text" onClick={() => { select(id); const size = nodeSize(n); void flow.setCenter(n.x + size.width / 2, n.y + size.height / 2, { zoom: 1, duration: 350 }); }}>{n.text || 'Untitled idea'}</button></div>{!n.collapsed && children.map(child => render(child.id, depth + 1))}</div>;
        }; return render(root.id, 0);
      })()}</div></aside>}

      {(saving.recovery || saving.status === 'error' || saving.status === 'conflict') && <div className="recovery-banner" role="alert"><CircleAlert size={18} /><div><strong>{saving.recovery ? 'An unsaved draft is waiting' : saving.status === 'conflict' ? 'This map changed in another tab' : 'Your changes haven’t reached the database'}</strong><p>{saving.recovery ? 'Restore your local changes, or continue with the saved map.' : saving.error}</p></div><div className="recovery-actions">{saving.recovery ? <><button onClick={saving.restore}>Restore draft</button><button onClick={saving.discard}>Discard draft</button></> : saving.status === 'conflict' ? <><button onClick={() => void saving.saveCopy()}>Save as copy</button><button onClick={saving.reload}>Reload saved map</button></> : <><button onClick={saving.retry}>Retry save</button><button onClick={exportJson}>Export backup</button></>}</div></div>}
      {demo && <div className="demo-note"><span className="status-dot" /><span>Preview mode · Changes aren’t saved.</span><button onClick={exportJson}>Export a copy <ArrowUpRight size={12} /></button></div>}
      {notice && <div className="editor-toast" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14} /></button></div>}

      {selected && <div className="node-toolbar"><span className="selection-label">{selected.parentId === null ? 'Central node' : 'Node'}</span><div className="color-swatches">{(Object.keys(palette) as Color[]).map(c => <button key={c} title={`${c} node`} aria-label={`${c} node color`} aria-pressed={selected.color === c} style={{ background: palette[c].fill, borderColor: palette[c].stroke }} className={selected.color === c ? 'chosen' : ''} onClick={() => color(c)}>{selected.color === c && <Check size={11} />}</button>)}</div><div className="toolbar-separator" /><NodeSizeControls key={selected.id} node={selected} /><Tool label="Edit node · F2" onClick={() => edit(selected.id)}><Pencil size={15} /></Tool><Tool label="Delete branch" disabled={selected.parentId === null} onClick={remove}><Trash2 size={15} /></Tool></div>}
      <div className="canvas-bottom-left"><button onClick={() => helpDialog.current?.showModal()}><CircleHelp size={16} /><span>Keyboard & help</span></button></div>
      <div className="canvas-shortcuts"><span><kbd>Tab</kbd> child</span><span><kbd>Enter</kbd> sibling</span><span>Double-click to edit</span></div>
      <div className="zoom-toolbar"><Tool label="Zoom out" onClick={() => void flow.zoomOut({ duration: 180 })}><Minus size={15} /></Tool><button className="zoom-value" title="Reset zoom to 100%" onClick={() => void flow.zoomTo(1, { duration: 180 })}>{Math.round(zoom * 100)}%</button><Tool label="Zoom in" onClick={() => void flow.zoomIn({ duration: 180 })}><Plus size={15} /></Tool><div className="toolbar-separator" /><Tool label="Fit map · 0" onClick={fit}><Maximize size={15} /></Tool><Tool label="Toggle full screen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => setNotice('Full screen isn’t available in this browser.')); }}><Expand size={15} /></Tool></div>
    </div>
        <dialog className="guide-dialog" aria-labelledby="ai-title" ref={aiDialog} onClick={e => { if (e.target === e.currentTarget && !aiBusy) setAiOpen(false); }} onCancel={e => { if (aiBusy) e.preventDefault(); }}>
      <button className="icon-button guide-close" aria-label="Close" disabled={aiBusy} onClick={() => setAiOpen(false)}><X size={18} /></button>
      <h2 id="ai-title">Prompt to mind map</h2>
      <p>Describe a topic, plan, or problem. AI will generate a structured mind map you can edit.</p>
      <label className="ai-prompt-label">Your prompt<textarea className="ai-prompt-input" rows={6} maxLength={6000} value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} placeholder="e.g. A launch plan for a mobile coffee cart business, including product, marketing, operations, and finances" /></label>
      {aiError && <p className="ai-prompt-error" role="alert">{aiError}</p>}
      <div className="ai-prompt-actions"><button className="secondary-button" disabled={aiBusy} onClick={() => setAiOpen(false)}>Cancel</button><button className="secondary-button" disabled={aiBusy || aiPrompt.trim().length < 4} onClick={() => void generateFromPrompt('edit')}>{aiBusy ? <LoaderCircle className="spin" size={14} /> : <Pencil size={14} />} Edit current map</button><button className="primary-button" disabled={aiBusy || aiPrompt.trim().length < 4} onClick={() => void generateFromPrompt('new')}>{aiBusy ? <><LoaderCircle className="spin" size={14} /> Generating...</> : <><Sparkles size={14} /> Generate new</>}</button></div>
      <p className="ai-prompt-note">&quot;Edit current map&quot; sends your current map as context. &quot;Generate new&quot; uses only your prompt. You can undo.</p>
    </dialog>
<dialog className="guide-dialog" aria-labelledby="guide-title" ref={helpDialog} onClick={e => { if (e.target === e.currentTarget) helpDialog.current?.close(); }}><button className="icon-button guide-close" aria-label="Close quick guide" onClick={() => helpDialog.current?.close()}><X size={18} /></button><h2 id="guide-title">Keyboard & editing</h2><p>Select a node to add a child or sibling. Double-click its text to edit.</p><div className="guide-grid"><div><MousePointer2 /><h3>Move a branch</h3><p>Drag a node to move its descendants. Drop it on another node to change its parent.</p></div><div><Sparkles /><h3>Auto-align</h3><p>Arrange visible branches automatically. Undo restores your previous positions.</p></div><div><Link2 /><h3>Add links</h3><p>Paste a web address into a node to create a clickable link.</p></div></div><dl className="shortcut-list">{[['Add child', 'Tab'], ['Add sibling (child at root)', 'Enter'], ['Edit selected node', 'F2 / double-click'], ['New line while editing', 'Shift + Enter'], ['Delete branch', 'Delete'], ['Undo / redo', 'Ctrl/⌘ + Z / Shift + Z'], ['Fit map to view', '0'], ['Pan / select', 'H / V']].map(([label, key]) => <div key={label}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl><button className="primary-button" onClick={() => helpDialog.current?.close()}>Done</button></dialog>
  </main>;
}
