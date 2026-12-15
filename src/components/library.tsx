'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDownWideNarrow, ArrowRight, ArrowUpRight, Check, Copy, FileUp, Folder, FolderOpen, LayoutGrid, Menu, MoreHorizontal, Network, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Library, MindMap, User } from '@/lib/types';
import { freshDocument, remapDocument, welcomeDocument } from '@/lib/tree';
import { exportSchema } from '@/lib/validation';
import { MapPreview } from './map-preview';
import './library.css';

type Dialog = { kind: 'new-map' | 'new-folder' } | { kind: 'rename-map' | 'move-map' | 'delete-map'; map: MindMap } | { kind: 'rename-folder' | 'delete-folder'; id: string; name: string };
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.');
  return data;
}
function updatedLabel(value: string) {
  const elapsed = Date.now() - new Date(value).getTime();
  if (elapsed < 60000) return 'Just now';
  if (elapsed < 3600000) return `${Math.floor(elapsed / 60000)}m ago`;
  if (elapsed < 86400000) return `${Math.floor(elapsed / 3600000)}h ago`;
  if (elapsed < 604800000) return `${Math.floor(elapsed / 86400000)}d ago`;
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function LibraryView({ user }: { user: User }) {
  const router = useRouter();
  const [library, setLibrary] = useState<Library | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [folder, setFolder] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
  const [sidebar, setSidebar] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const navigationButton = useRef<HTMLButtonElement>(null);
  const navigationPanel = useRef<HTMLElement>(null);
  const closeSidebar = useCallback(() => {
    setSidebar(false);
    if (navigationButton.current?.getClientRects().length) navigationButton.current.focus();
  }, []);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setLibrary(await request<Library>('/api/library')); }
    catch (e) { const msg = e instanceof Error ? e.message : ''; if (msg.includes('sign in')) { router.push('/login'); return; } setError('Check your connection and try again.'); }
    finally { setLoading(false); }
  }, [router]);
  useEffect(() => {
    let active = true;
    const initial = new URLSearchParams(window.location.search).get('folder');
    request<Library>('/api/library').then(data => {
      if (!active) return;
      setLibrary(data); if (initial) setFolder(initial);
    }).catch((e) => { if (!active) return; if (e instanceof Error && e.message.includes('sign in')) { router.push('/login'); return; } setError('Check your connection and try again.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);
  useEffect(() => { if (dialog) dialogRef.current?.showModal(); else dialogRef.current?.close(); }, [dialog]);
  useEffect(() => {
    if (!sidebar) return;
    navigationPanel.current?.querySelector<HTMLButtonElement>('.library-nav-item.active')?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeSidebar();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [sidebar, closeSidebar]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('click', close);
    window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('click', close); window.removeEventListener('keydown', escape); };
  }, [menu]);

  const selectFolder = (id: string) => { setFolder(id); if (sidebar) closeSidebar(); setQuery(''); window.history.replaceState(null, '', id === 'all' ? '/app' : `/app?folder=${encodeURIComponent(id)}`); };
  const openDialog = (next: Dialog) => { setMenu(null); setDialogError(''); setValue('map' in next ? next.kind === 'move-map' ? next.map.folderId ?? '' : next.map.title : 'name' in next ? next.name : ''); setDialog(next); };
  const activeFolder = library?.folders.find(f => f.id === folder);
  const currentFolderId = folder === 'all' || folder === 'unfiled' ? null : folder;
  const maps = (library?.maps ?? []).filter(map => (folder === 'all' || (folder === 'unfiled' ? !map.folderId : map.folderId === folder)) && map.title.toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b) => sort === 'name' ? a.title.localeCompare(b.title) : new Date(b.updatedAt).getTime()-new Date(a.updatedAt).getTime());
  const createExample = async () => { setBusy(true); setNotice(''); try { const map = await request<MindMap>('/api/maps', 'POST', { title: 'Example map', folderId: currentFolderId, document: welcomeDocument() }); router.push(`/maps/${map.id}`); } catch(e) { setNotice(e instanceof Error ? e.message : 'Unable to create example.'); } finally { setBusy(false); } };
  const duplicate = async (map: MindMap) => { setMenu(null); setBusy(true); try { const copy = await request<MindMap>('/api/maps', 'POST', { title: `${map.title.slice(0,153)} (copy)`, folderId: map.folderId, document: remapDocument(map.document) }); setLibrary(prev => prev ? { ...prev, maps: [copy, ...prev.maps] } : prev); setNotice('Map duplicated.'); } catch(e) { setNotice(e instanceof Error ? e.message : 'Unable to duplicate map.'); } finally { setBusy(false); } };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!dialog || busy) return; setBusy(true); setDialogError('');
    try {
      if (dialog.kind === 'new-map') { const map = await request<MindMap>('/api/maps', 'POST', { title: value.trim(), folderId: currentFolderId, document: freshDocument(value.trim()) }); router.push(`/maps/${map.id}`); }
      else if (dialog.kind === 'new-folder') { await request('/api/folders', 'POST', { name: value.trim() }); await load(); }
      else if (dialog.kind === 'rename-folder') { await request(`/api/folders/${dialog.id}`, 'PATCH', { name: value.trim() }); await load(); }
      else if (dialog.kind === 'delete-folder') { await request(`/api/folders/${dialog.id}`, 'DELETE'); if (folder === dialog.id) selectFolder('all'); await load(); }
      else if (dialog.kind === 'delete-map') { await request(`/api/maps/${dialog.map.id}`, 'DELETE'); setLibrary(prev => prev ? { ...prev, maps: prev.maps.filter(m => m.id !== dialog.map.id) } : prev); }
      else if ('map' in dialog) { const map = dialog.map; const updated = await request<MindMap>(`/api/maps/${map.id}`, 'PUT', { title: dialog.kind === 'rename-map' ? value.trim() : map.title, folderId: dialog.kind === 'move-map' ? value || null : map.folderId, document: map.document, revision: map.revision }); setLibrary(prev => prev ? { ...prev, maps: prev.maps.map(m => m.id === updated.id ? updated : m) } : prev); }
      setDialog(null);
    } catch(e) { setDialogError(e instanceof Error ? e.message : 'Unable to save changes.'); } finally { setBusy(false); }
  };
  const importFile = async (file?: File) => { if (!file) return; setBusy(true); setNotice(''); try { if (file.size > 10 * 1024 * 1024) throw new Error('Choose a JSON file smaller than 10 MB.'); const result = exportSchema.safeParse(JSON.parse(await file.text())); if (!result.success) throw new Error('This is not a valid Kyawko Maps export. Choose a version 1 JSON map.'); const map = await request<MindMap>('/api/maps', 'POST', { title: result.data.title, folderId: currentFolderId, document: remapDocument(result.data.document) }); router.push(`/maps/${map.id}`); } catch(e) { setNotice(e instanceof SyntaxError ? 'This file contains invalid JSON.' : e instanceof Error ? e.message : 'Unable to import map.'); } finally { setBusy(false); if (importInput.current) importInput.current.value = ''; } };
  const title = folder === 'all' ? 'All maps' : folder === 'unfiled' ? 'Unfiled' : activeFolder?.name ?? 'Your maps';
  const deleting = dialog?.kind === 'delete-map' || dialog?.kind === 'delete-folder';
  const dialogTitle = !dialog ? '' : ({ 'new-map': 'New map', 'new-folder': 'New folder', 'rename-map': 'Rename map', 'rename-folder': 'Rename folder', 'move-map': 'Move to a folder', 'delete-map': 'Delete this map?', 'delete-folder': 'Delete this folder?' })[dialog.kind];

  return <div className="library-app">
    {sidebar && <button className="library-sidebar-scrim" aria-label="Close navigation" onClick={closeSidebar} />}
    <aside id="library-navigation" ref={navigationPanel} className={`library-sidebar ${sidebar ? 'is-open' : ''}`}>
      <Link href="/app" className="library-brand" aria-label="Kyawko Maps home"><span className="library-brand-mark"><Network size={23} strokeWidth={1.6}/></span><span>kyawko<span className="library-brand-slash"> / </span><span className="library-brand-light">maps</span></span></Link>
      <div className="library-workspace"><div className="library-avatar">{user.name.slice(0,1).toUpperCase()}</div><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
      <div className="library-user-actions"><Link className="library-nav-item" href="/settings"><Pencil size={15}/><span>Settings</span></Link><button className="library-nav-item" onClick={async()=>{ await fetch('/api/auth/logout',{method:'POST'}); router.push('/'); router.refresh(); }}><ArrowRight size={15}/><span>Sign out</span></button></div>
      <p className="library-nav-label">LIBRARY</p>
      <nav aria-label="Map library"><button className={`library-nav-item ${folder==='all'?'active':''}`} onClick={() => selectFolder('all')}><LayoutGrid size={17}/><span>All maps</span><span className="library-count">{library?.maps.length ?? '—'}</span></button><button className={`library-nav-item ${folder==='unfiled'?'active':''}`} onClick={() => selectFolder('unfiled')}><FolderOpen size={18}/><span>Unfiled</span><span className="library-count">{library?.maps.filter(m=>!m.folderId).length ?? '—'}</span></button></nav>
      <div className="library-folder-heading"><p className="library-nav-label">FOLDERS</p><button className="library-icon-button" title="Create folder" aria-label="Create folder" disabled={!library} onClick={() => openDialog({kind:'new-folder'})}><Plus size={17}/></button></div>
      <nav className="library-folders" aria-label="Folders">{library?.folders.map(f => <div className="library-folder-row" key={f.id}><button className={`library-nav-item ${folder===f.id?'active':''}`} onClick={() => selectFolder(f.id)}><Folder size={17}/><span>{f.name}</span></button><button className="library-folder-action library-icon-button" title={`Rename ${f.name}`} aria-label={`Rename ${f.name}`} onClick={() => openDialog({kind:'rename-folder',id:f.id,name:f.name})}><Pencil size={13}/></button><button className="library-folder-action library-icon-button" title={`Delete ${f.name}`} aria-label={`Delete ${f.name}`} onClick={() => openDialog({kind:'delete-folder',id:f.id,name:f.name})}><Trash2 size={13}/></button></div>)}{library && !library.folders.length && <button className="library-add-folder" onClick={() => openDialog({kind:'new-folder'})}><Plus size={15}/> New folder</button>}</nav>
    </aside>
    <div className="library-main"><header className="library-topbar"><div><button ref={navigationButton} className="library-mobile-menu library-icon-button" aria-label="Open navigation" aria-controls="library-navigation" aria-expanded={sidebar} onClick={() => setSidebar(true)}><Menu size={20}/></button><span>Workspace</span><span className="library-breadcrumb-slash">/</span><strong>{title}</strong></div><div className="library-topbar-right"><Link className="library-button secondary" href="/settings">Settings</Link></div></header>
      <main className="library-content">
      <section className="library-maps" aria-label="Your mind maps"><div className="library-section-heading"><div><h1>{title}</h1><span>{loading?'Loading maps…':`${maps.length} ${maps.length===1?'map':'maps'}`}</span></div><div className="library-heading-actions"><button className="library-button secondary" disabled={!library || busy} onClick={() => importInput.current?.click()}><FileUp size={16}/><span>Import</span></button><button className="library-button primary" disabled={!library || busy} onClick={() => openDialog({kind:'new-map'})}><Plus size={17}/> New map</button><input ref={importInput} hidden type="file" accept=".json,application/json" onChange={e => void importFile(e.target.files?.[0])}/></div></div>
      <div className="library-filter-row"><label className="library-search"><Search size={17}/><input type="search" aria-label="Search maps" placeholder="Search maps" value={query} onChange={e=>setQuery(e.target.value)}/><span>Search</span></label><label className="library-sort"><ArrowDownWideNarrow size={16}/><select aria-label="Sort maps" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Last edited</option><option value="name">Name A–Z</option></select></label></div>
      {notice && <div className="library-notice" role="status">{notice}<button className="library-icon-button" aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={15}/></button></div>}
      {loading ? <div className="library-grid" aria-label="Loading maps">{[0,1,2].map(i=><div key={i} className="library-skeleton"><div/><span/><span/></div>)}</div> : error ? <div className="library-empty library-setup"><span className="library-empty-icon"><Network size={30}/></span><h3>Could not load maps</h3><p>{error}</p><div><button className="library-button primary" onClick={()=>void load()}>Retry <ArrowRight size={16}/></button><Link href="/demo" className="library-button secondary">Preview editor <ArrowUpRight size={15}/></Link></div><small>Demo changes are not saved to your library.</small></div> : maps.length ? <div className="library-grid">{maps.map(map=><article className="library-map-card" key={map.id}><Link href={`/maps/${map.id}`} className="library-card-preview" aria-label={`Open ${map.title}`}><MapPreview document={map.document}/><span className="library-open-map">Open map <ArrowUpRight size={14}/></span></Link><div className="library-card-info"><Link href={`/maps/${map.id}`}><h3>{map.title}</h3></Link><div className="library-map-menu"><button className="library-icon-button" aria-label={`Actions for ${map.title}`} aria-expanded={menu===map.id} onClick={e=>{e.stopPropagation();setMenu(menu===map.id?null:map.id);}}><MoreHorizontal size={20}/></button>{menu===map.id&&<div className="library-dropdown" onClick={e=>e.stopPropagation()}><button onClick={()=>openDialog({kind:'rename-map',map})}><Pencil size={14}/>Rename</button><button onClick={()=>openDialog({kind:'move-map',map})}><Folder size={14}/>Move to folder</button><button disabled={busy} onClick={()=>void duplicate(map)}><Copy size={14}/>Duplicate</button><button className="danger" onClick={()=>openDialog({kind:'delete-map',map})}><Trash2 size={14}/>Delete</button></div>}</div><p><span><Folder size={12}/>{library?.folders.find(f=>f.id===map.folderId)?.name ?? 'Unfiled'}</span><span>{updatedLabel(map.updatedAt)}</span></p></div></article>)}<button className="library-new-card" aria-label="Create another map" onClick={()=>openDialog({kind:'new-map'})}><span><Plus size={22}/></span><strong>New map</strong></button></div> : <div className="library-empty"><span className="library-empty-icon">{query?<Search size={28}/>:<Network size={28}/>}</span><h3>{query?'No matching maps':'No maps yet'}</h3><p>{query?'Try a different search.':'Create a map to start organizing your ideas.'}</p><button className="library-button primary" onClick={()=>query?setQuery(''):openDialog({kind:'new-map'})}>{query?'Clear search':'Create map'}<ArrowRight size={16}/></button>{!query&&<button className="library-example-button" disabled={busy} onClick={()=>void createExample()}>Create example map <ArrowUpRight size={14}/></button>}</div>}
      </section></main>
    </div>
    <dialog ref={dialogRef} className="library-dialog" aria-labelledby="library-dialog-title" onCancel={e=>{if(busy)e.preventDefault();else setDialog(null);}} onClick={e=>{if(e.target===e.currentTarget&&!busy)setDialog(null);}}><form onSubmit={submit}><button type="button" className="library-dialog-close library-icon-button" aria-label="Close dialog" disabled={busy} onClick={()=>setDialog(null)}><X size={19}/></button><span className="library-dialog-icon">{deleting?<Trash2 size={23}/>:dialog?.kind.includes('folder')?<Folder size={23}/>:<Network size={23}/>}</span><h2 id="library-dialog-title">{dialogTitle}</h2>{deleting?<p>{dialog?.kind==='delete-folder'?`“${dialog.name}” will be removed. Your maps will move to Unfiled.`:dialog?.kind==='delete-map'?`“${dialog.map.title}” will be permanently deleted. This cannot be undone.`:''}</p>:dialog?.kind==='move-map'?<label>Choose a folder<select autoFocus value={value} onChange={e=>setValue(e.target.value)}><option value="">Unfiled</option>{library?.folders.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>:<label>{dialog?.kind.includes('folder')?'Folder name':'Map name'}<input autoFocus required maxLength={dialog?.kind.includes('folder')?120:160} value={value} onChange={e=>setValue(e.target.value)} placeholder={dialog?.kind.includes('folder')?'Folder name':'Map name'}/></label>}{dialogError&&<p className="library-dialog-error" role="alert">{dialogError}</p>}<div className="library-dialog-actions"><button type="button" className="library-button secondary" disabled={busy} onClick={()=>setDialog(null)}>Cancel</button><button className={`library-button ${deleting?'destructive':'primary'}`} disabled={busy||(!deleting&&dialog?.kind!=='move-map'&&!value.trim())}>{busy?'Working…':deleting?'Delete':dialog?.kind==='new-map'?'Create map':dialog?.kind==='new-folder'?'Create folder':'Save changes'}{!busy&&!deleting&&<Check size={15}/>}</button></div></form></dialog>
  </div>;
}
