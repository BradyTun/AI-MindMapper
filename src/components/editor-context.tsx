'use client';
import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import { EditorState, EditorStore } from '@/lib/editor-store';
export const EditorContext = createContext<EditorStore | null>(null);
export function useEditor<T>(selector: (s: EditorState) => T): T {
  const store = useContext(EditorContext);
  if (!store) throw new Error('Editor must be inside its provider.');
  return useStore(store, selector);
}
