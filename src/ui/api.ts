// Gọi server local (server/apiPlugin.ts).
import type { Card, DataBundle, Prefs, RandomTable, ThemePack } from '../core/types';

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? res.statusText);
  return json as T;
}

export interface SaveInfo { name: string; title: string; kind: string; mode?: string; updatedAt: string }

export const api = {
  data: () => req<DataBundle>('GET', '/api/data'),
  putMyCards: (cards: Card[]) => req('PUT', '/api/my-cards', cards),
  putPrefs: (prefs: Prefs) => req('PUT', '/api/prefs', prefs),
  putTheme: (theme: ThemePack) => req('PUT', '/api/themes', theme),
  putTable: (table: RandomTable) => req('PUT', '/api/tables', table),
  listSaves: () => req<SaveInfo[]>('GET', '/api/saves'),
  getSave: (name: string) => req<unknown>('GET', `/api/saves/${name.split('/').map(encodeURIComponent).join('/')}`),
  putSave: (name: string, doc: unknown) => req('PUT', `/api/saves/${name.split('/').map(encodeURIComponent).join('/')}`, doc),
  deleteSave: (name: string) => req('DELETE', `/api/saves/${name.split('/').map(encodeURIComponent).join('/')}`),
};
