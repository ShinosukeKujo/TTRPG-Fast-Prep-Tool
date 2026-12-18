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

/** Bản xem thử tĩnh: không có server, dữ liệu lưu trong trình duyệt. */
export const STATIC = import.meta.env.VITE_STATIC === '1';

const staticApi = async () => {
  const { staticBundle, staticStore: st } = await import('./staticData');
  const ok = Promise.resolve({ ok: true });
  return {
    data: async () => staticBundle(),
    putMyCards: (cards: Card[]) => { st.putMyCards(cards); return ok; },
    putPrefs: (prefs: Prefs) => { st.putPrefs(prefs); return ok; },
    putTheme: (theme: ThemePack) => { st.putTheme(theme); return ok; },
    putTable: (table: RandomTable) => { st.putTable(table); return ok; },
    listSaves: async (): Promise<SaveInfo[]> => Object.entries(st.saves()).map(([name, v]) => {
      const doc = v.doc as { name?: string; kind?: string; mode?: string };
      return { name, title: doc.name ?? name, kind: doc.kind ?? '?', mode: doc.mode, updatedAt: v.updatedAt };
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    getSave: async (name: string) => st.saves()[name]?.doc,
    putSave: (name: string, doc: unknown) => { st.putSave(name, doc); return ok; },
    deleteSave: (name: string) => { st.deleteSave(name); return ok; },
  };
};

const serverApi = {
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

type Api = typeof serverApi;
const pick = <K extends keyof Api>(k: K) => (async (...args: unknown[]) => {
  const impl = STATIC ? await staticApi() : serverApi;
  return (impl[k] as (...a: unknown[]) => unknown)(...args);
}) as unknown as Api[K];

export const api: Api = {
  data: pick('data'),
  putMyCards: pick('putMyCards'),
  putPrefs: pick('putPrefs'),
  putTheme: pick('putTheme'),
  putTable: pick('putTable'),
  listSaves: pick('listSaves'),
  getSave: pick('getSave'),
  putSave: pick('putSave'),
  deleteSave: pick('deleteSave'),
};
