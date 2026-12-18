// Chế độ tĩnh (bản xem thử không có server, build với VITE_STATIC=1):
// dữ liệu trong data/ được đóng gói sẵn, mọi thay đổi lưu trong localStorage của trình duyệt.
import type { Card, DataBundle, Prefs, RandomTable, Templates, ThemePack } from '../core/types';

const tables = import.meta.glob('../../data/tables/vi/*.json', { eager: true, import: 'default' });
const themes = import.meta.glob('../../data/themes/*.json', { eager: true, import: 'default' });
const templates = import.meta.glob('../../data/templates/vi/*.json', { eager: true, import: 'default' });
const systems = import.meta.glob('../../data/systems/*/*.json', { eager: true, import: 'default' });

const DEFAULT_PREFS: Prefs = { favorites: [], hidden: [], weights: {}, themeMix: 0.7 };
const K = 'five-room-static:';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(K + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try { localStorage.setItem(K + key, JSON.stringify(value)); } catch { /* bộ nhớ trình duyệt không dùng được */ }
}

const base = (p: string) => p.split('/').pop()!.replace(/\.json$/, '');
const tpl = (name: string) => {
  const entry = Object.entries(templates).find(([p]) => base(p) === name)?.[1] as Record<string, unknown> | undefined;
  const c = { ...(entry ?? {}) };
  delete c._ghi_chu;
  return c;
};

export function staticBundle(): DataBundle {
  const tableOverrides = read<Record<string, RandomTable>>('tables', {});
  const themeOverrides = read<Record<string, ThemePack>>('themes', {});
  const tableList = Object.values(tables) as RandomTable[];
  const themeList = Object.values(themes) as ThemePack[];
  const mergedTables = [...tableList.map((t) => tableOverrides[t.id] ?? t), ...Object.values(tableOverrides).filter((t) => !tableList.some((x) => x.id === t.id))];
  const mergedThemes = [...themeList.map((t) => themeOverrides[t.id] ?? t), ...Object.values(themeOverrides).filter((t) => !themeList.some((x) => x.id === t.id))];
  const sys: Record<string, Record<string, unknown>> = {};
  for (const [p, v] of Object.entries(systems)) {
    const parts = p.split('/');
    const id = parts[parts.length - 2];
    (sys[id] ??= {})[base(p)] = v;
  }
  const names = tpl('names') as Partial<Templates['names']>;
  return {
    tables: mergedTables.sort((a, b) => a.id.localeCompare(b.id)),
    themes: mergedThemes.sort((a, b) => a.id.localeCompare(b.id)),
    myCards: read<Card[]>('my-cards', []),
    templates: {
      cardPatterns: tpl('card-patterns') as Templates['cardPatterns'],
      roomDescriptions: tpl('room-descriptions') as Templates['roomDescriptions'],
      names: { places: names.places ?? {}, epithets: names.epithets ?? [] },
      arcSummaries: tpl('arc-summaries') as Templates['arcSummaries'],
      chainHooks: (tpl('chain-hooks') as { hooks?: string[] }).hooks ?? [],
    },
    systems: sys,
    prefs: { ...DEFAULT_PREFS, ...read<Partial<Prefs>>('prefs', {}) },
    errors: [],
  };
}

export const staticStore = {
  putMyCards: (cards: Card[]) => write('my-cards', cards),
  putPrefs: (prefs: Prefs) => write('prefs', prefs),
  putTheme: (th: ThemePack) => write('themes', { ...read<Record<string, ThemePack>>('themes', {}), [th.id]: th }),
  putTable: (tb: RandomTable) => write('tables', { ...read<Record<string, RandomTable>>('tables', {}), [tb.id]: tb }),
  saves: () => read<Record<string, { doc: unknown; updatedAt: string }>>('saves', {}),
  putSave(name: string, doc: unknown) { write('saves', { ...this.saves(), [name]: { doc, updatedAt: new Date().toISOString() } }); },
  deleteSave(name: string) { const s = this.saves(); delete s[name]; write('saves', s); },
};
