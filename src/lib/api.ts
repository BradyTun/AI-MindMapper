import type { Folder, Library, MapDocument, MindMap } from './types';

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); this.name = 'ApiError'; }
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, { method, cache: 'no-store', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({ error: 'The request failed. Please try again.' }));
    if (response.status === 401 && typeof window !== 'undefined') window.location.href = '/login';
    throw new ApiError(problem.error ?? 'The request failed.', response.status, problem.code);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type MapInput = { title: string; folderId: string | null; document: MapDocument };
export const api = {
  library: () => request<Library>('/api/library'),
  getMap: (id: string) => request<MindMap>(`/api/maps/${id}`),
  createMap: (input: MapInput) => request<MindMap>('/api/maps', 'POST', input),
  saveMap: (id: string, input: MapInput & { revision: number }) => request<MindMap>(`/api/maps/${id}`, 'PUT', input),
  deleteMap: (id: string) => request<void>(`/api/maps/${id}`, 'DELETE'),
  createFolder: (name: string) => request<Folder>('/api/folders', 'POST', { name }),
  renameFolder: (id: string, name: string) => request<Folder>(`/api/folders/${id}`, 'PATCH', { name }),
  deleteFolder: (id: string) => request<void>(`/api/folders/${id}`, 'DELETE'),
};
