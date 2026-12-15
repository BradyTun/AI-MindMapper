'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { EditorStore, Snapshot } from '@/lib/editor-store';
import { MindMap } from '@/lib/types';
import { createMapSchema } from '@/lib/validation';

type Recovery = { snapshot: Snapshot; revision: number; savedAt: string; owner?: string; sourceKey?: string };
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict' | 'demo';
export function useAutosave(store: EditorStore, map: MindMap, demo: boolean) {
  const router = useRouter();
  const [status, setStatus] = useState<SaveStatus>(demo ? 'demo' : 'saved');
  const [error, setError] = useState('');
  const key = `kyawko-recovery:${map.id}`;
  const [owner] = useState(() => crypto.randomUUID());
  const [recovery, setRecovery] = useState<Recovery | null>(() => {
    if (demo || typeof window === 'undefined') return null;
    try {
      const drafts: Recovery[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const sourceKey = localStorage.key(i);
        if (!sourceKey || (sourceKey !== key && !sourceKey.startsWith(`${key}:`))) continue;
        try {
          const value = JSON.parse(localStorage.getItem(sourceKey) ?? 'null') as Recovery | null;
          if (!value || !Number.isInteger(value.revision) || value.revision < 1 || !createMapSchema.safeParse(value.snapshot).success) continue;
          // A request may have reached the server just before the tab closed.
          if (JSON.stringify(value.snapshot) === JSON.stringify({ title: map.title, folderId: map.folderId, document: map.document })) continue;
          drafts.push({ ...value, sourceKey });
        } catch { /* Ignore an incomplete or invalid stored draft. */ }
      }
      return drafts.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)))[0] ?? null;
    } catch { return null; }
  });
  const recoveryRef = useRef(recovery);
  const restoredDraft = useRef<Recovery | null>(null);
  const revision = useRef(map.revision);
  const savedSerial = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const copying = useRef(false);
  const blocked = useRef(!!recovery);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const gestureWaiters = useRef(new Set<() => void>());
  const flushRef = useRef<() => Promise<boolean>>(async () => false);
  const clearTimer = useCallback(() => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } }, []);
  const waitForGestures = useCallback((): Promise<boolean> => {
    if (!alive.current) return Promise.resolve(false);
    const state = store.getState();
    if (!state.dragOrigin && !state.resizeOrigin) return Promise.resolve(true);
    return new Promise(resolve => {
      const finish = (ready: boolean) => {
        unsubscribe(); gestureWaiters.current.delete(cancel); resolve(ready);
      };
      const cancel = () => finish(false);
      const unsubscribe = store.subscribe(s => {
        if (!s.dragOrigin && !s.resizeOrigin) finish(alive.current);
      });
      gestureWaiters.current.add(cancel);
    });
  }, [store]);
  const writeRecovery = useCallback(() => {
    // Never replace an unresolved draft with the server version currently on screen.
    if (demo || recoveryRef.current) return;
    const state = store.getState();
    try { localStorage.setItem(`${key}:${owner}`, JSON.stringify({ snapshot: state.resizeOrigin ?? state.dragOrigin ?? state.snapshot, revision: revision.current, savedAt: new Date().toISOString(), owner })); }
    catch { /* A failed network save still leaves the editor open if storage is unavailable. */ }
  }, [demo, key, owner, store]);
  const clearRecovery = useCallback((draft: Recovery | null = restoredDraft.current) => {
    try {
      // Per-session keys preserve drafts from two tabs that edit concurrently.
      localStorage.removeItem(`${key}:${owner}`);
      if (draft?.sourceKey) {
        const value = JSON.parse(localStorage.getItem(draft.sourceKey) ?? 'null') as Recovery | null;
        if (value?.savedAt === draft.savedAt && JSON.stringify(value.snapshot) === JSON.stringify(draft.snapshot)) localStorage.removeItem(draft.sourceKey);
      }
    } catch {}
  }, [key, owner]);
  const flush = useCallback((): Promise<boolean> => {
    clearTimer();
    if (demo || copying.current || blocked.current) return Promise.resolve(false);
    if (inFlight.current) return inFlight.current;
    if (store.getState().dragOrigin || store.getState().resizeOrigin) return Promise.resolve(false);
    if (store.getState().serial === savedSerial.current) return Promise.resolve(true);
    const operation = async () => {
      // Drain changes made during requests in order, using each returned revision.
      while (!blocked.current && store.getState().serial !== savedSerial.current) {
        if (store.getState().dragOrigin || store.getState().resizeOrigin) return false;
        const { snapshot, serial } = store.getState();
        if (alive.current) { setStatus('saving'); setError(''); }
        writeRecovery();
        try {
          const saved = await api.saveMap(map.id, { ...snapshot, revision: revision.current });
          revision.current = saved.revision;
          savedSerial.current = serial;
          if (store.getState().serial === serial) clearRecovery(); else writeRecovery();
          if (!alive.current) return store.getState().serial === savedSerial.current;
        } catch (e) {
          blocked.current = true;
          writeRecovery();
          if (alive.current) { setStatus(e instanceof ApiError && e.status === 409 ? 'conflict' : 'error'); setError(e instanceof Error ? e.message : 'Could not save. Please retry.'); }
          return false;
        }
      }
      const saved = !blocked.current && store.getState().serial === savedSerial.current;
      if (alive.current && saved) setStatus('saved');
      return saved;
    };
    inFlight.current = operation().finally(() => { inFlight.current = null; });
    return inFlight.current;
  }, [clearRecovery, clearTimer, demo, map.id, store, writeRecovery]);
  useEffect(() => { flushRef.current = flush; }, [flush]);
  useEffect(() => {
    alive.current = true;
    const waiters = gestureWaiters.current;
    const unsubscribe = store.subscribe((s, previous) => {
      if (s.serial === previous.serial || demo) return;
      writeRecovery();
      if (!blocked.current && !copying.current) setStatus('unsaved');
      clearTimer();
      timer.current = setTimeout(() => void flushRef.current(), 800);
    });
    const leave = (event: BeforeUnloadEvent) => {
      if (store.getState().serial !== savedSerial.current) { writeRecovery(); event.preventDefault(); event.returnValue = ''; }
    };
    const hide = () => { if (document.visibilityState === 'hidden' && store.getState().serial !== savedSerial.current) { writeRecovery(); void flushRef.current(); } };
    window.addEventListener('beforeunload', leave); document.addEventListener('visibilitychange', hide);
    return () => {
      alive.current = false; unsubscribe(); clearTimer();
      for (const cancel of waiters) cancel();
      window.removeEventListener('beforeunload', leave); document.removeEventListener('visibilitychange', hide);
    };
  }, [clearTimer, demo, store, writeRecovery]);
  return {
    status, error, recovery,
    retry: () => { if (recoveryRef.current || copying.current) return; blocked.current = false; setError(''); void flushRef.current(); },
    restore: () => {
      const draft = recoveryRef.current;
      if (!draft) return;
      // Preserve the base revision: restoring an older draft must produce a conflict.
      revision.current = draft.revision;
      restoredDraft.current = draft;
      recoveryRef.current = null; setRecovery(null); blocked.current = false;
      store.getState().restore(draft.snapshot);
    },
    discard: () => {
      clearRecovery(recoveryRef.current); recoveryRef.current = null; setRecovery(null); blocked.current = false;
      if (store.getState().serial !== savedSerial.current) { writeRecovery(); void flushRef.current(); }
    },
    reload: async () => {
      blocked.current = true; clearTimer();
      await inFlight.current;
      clearRecovery(recoveryRef.current ?? restoredDraft.current);
      window.location.reload();
    },
    saveCopy: async () => {
      if (copying.current || recoveryRef.current) return;
      copying.current = true; clearTimer();
      await inFlight.current;
      try {
        if (!await waitForGestures()) return;
        let { snapshot, serial } = store.getState();
        const input = () => ({ ...snapshot, folderId: null, title: `${snapshot.title.slice(0, 150)} (copy)` });
        if (!demo) setStatus('saving');
        let copy = await api.createMap(input());
        // Editing remains available while saving; include all edits before navigation.
        while (true) {
          // Live gestures do not advance serial until release. Wait before
          // comparing revisions so navigation cannot discard a pending resize.
          if (!await waitForGestures()) return;
          const state = store.getState();
          if (state.serial === serial) break;
          ({ snapshot, serial } = state);
          copy = await api.saveMap(copy.id, { ...input(), revision: copy.revision });
        }
        clearRecovery(); savedSerial.current = serial; blocked.current = true;
        router.push(`/maps/${copy.id}`);
      } catch (e) {
        writeRecovery();
        if (!demo) setStatus('error');
        setError(e instanceof Error ? e.message : 'Could not save a copy.');
      } finally { copying.current = false; }
    },
    saveNow: flush,
    ensureSaved: flush,
  };
}
