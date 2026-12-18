// Đọc / ghi thư mục data/ (file JSON thuần). Chạy trong server Node của Vite.
import fs from 'node:fs';
import path from 'node:path';
import type { Card, DataBundle, DataError, Prefs, RandomTable, Templates, ThemePack } from '../src/core/types';

export const DEFAULT_PREFS: Prefs = { favorites: [], hidden: [], weights: {}, themeMix: 0.7 };

export class DataStore {
  root: string;
  lang: string;

  constructor(root: string, lang = 'vi') {
    this.root = root;
    this.lang = lang;
  }

  private p(...parts: string[]) {
    return path.join(this.root, ...parts);
  }

  /** Đọc JSON; lỗi cú pháp được ghi kèm số dòng. */
  private readJson<T>(file: string, errors: DataError[]): T | undefined {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      return undefined;
    }
    try {
      return JSON.parse(text) as T;
    } catch (e) {
      const msg = (e as Error).message;
      const m = /position (\d+)/.exec(msg);
      const lineCol = /line (\d+)/.exec(msg);
      let line: number | undefined;
      if (lineCol) line = Number(lineCol[1]);
      else if (m) line = text.slice(0, Number(m[1])).split('\n').length;
      errors.push({ file: path.relative(this.root, file), line, message: msg });
      return undefined;
    }
  }

  private listJson(dir: string): string[] {
    try {
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(dir, f));
    } catch {
      return [];
    }
  }

  load(): DataBundle {
    const errors: DataError[] = [];
    const rel = (f: string) => path.relative(this.root, f);

    const tables: RandomTable[] = [];
    for (const f of this.listJson(this.p('tables', this.lang))) {
      const t = this.readJson<RandomTable>(f, errors);
      if (!t) continue;
      if (!t.id || !t.slot || !Array.isArray(t.entries)) {
        errors.push({ file: rel(f), message: 'Bảng cần có "id", "slot" và mảng "entries".' });
        continue;
      }
      const bad = t.entries.findIndex((e) => !e || typeof e.text !== 'string' || !e.text.trim());
      if (bad >= 0) {
        errors.push({ file: rel(f), message: `Dòng số ${bad + 1} trong "entries" thiếu "text".` });
        t.entries = t.entries.filter((e) => e && typeof e.text === 'string' && e.text.trim());
      }
      tables.push(t);
    }

    const themes: ThemePack[] = [];
    for (const f of this.listJson(this.p('themes'))) {
      const th = this.readJson<ThemePack>(f, errors);
      if (!th) continue;
      if (!th.id || !th.name || !Array.isArray(th.cards)) {
        errors.push({ file: rel(f), message: 'Chủ đề cần có "id", "name" và mảng "cards".' });
        continue;
      }
      th.words ??= {};
      th.lang ??= this.lang;
      th.cards = th.cards.filter((c, i) => {
        const ok = c && typeof c.text === 'string' && Number.isInteger(c.room) && c.room >= 1 && c.room <= 5;
        if (!ok) errors.push({ file: rel(f), message: `Thẻ số ${i + 1} cần "text" và "room" từ 1 đến 5.` });
        return ok;
      });
      themes.push(th);
    }

    const myCards = this.readJson<Card[]>(this.p('my-cards.json'), errors) ?? [];
    const prefs = { ...DEFAULT_PREFS, ...(this.readJson<Partial<Prefs>>(this.p('prefs.json'), errors) ?? {}) };

    const tdir = this.p('templates', this.lang);
    const strip = <T extends object>(o: T | undefined): T => {
      if (!o) return {} as T;
      const c = { ...o } as Record<string, unknown>;
      delete c._ghi_chu;
      return c as T;
    };
    const templates: Templates = {
      cardPatterns: strip(this.readJson(path.join(tdir, 'card-patterns.json'), errors)),
      roomDescriptions: strip(this.readJson(path.join(tdir, 'room-descriptions.json'), errors)),
      names: withDefaults(strip<Partial<Templates['names']>>(this.readJson(path.join(tdir, 'names.json'), errors))),
      arcSummaries: strip(this.readJson(path.join(tdir, 'arc-summaries.json'), errors)),
      chainHooks: this.readJson<{ hooks: string[] }>(path.join(tdir, 'chain-hooks.json'), errors)?.hooks ?? [],
    };

    const systems: Record<string, unknown> = {};
    let sysDirs: string[] = [];
    try {
      sysDirs = fs.readdirSync(this.p('systems'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    } catch { /* không có thư mục systems */ }
    for (const id of sysDirs) {
      const obj: Record<string, unknown> = {};
      for (const f of this.listJson(this.p('systems', id))) {
        const v = this.readJson(f, errors);
        if (v !== undefined) obj[path.basename(f, '.json')] = v;
      }
      systems[id] = obj;
    }

    return { tables, themes, myCards, templates, systems, prefs, errors };
  }

  private writeJson(file: string, value: unknown) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 1) + '\n', 'utf8');
  }

  writeMyCards(cards: Card[]) {
    this.writeJson(this.p('my-cards.json'), cards);
  }

  writePrefs(prefs: Prefs) {
    this.writeJson(this.p('prefs.json'), prefs);
  }

  writeTheme(theme: ThemePack) {
    this.writeJson(this.p('themes', `${safeName(theme.id)}.json`), theme);
  }

  writeTable(table: RandomTable) {
    this.writeJson(this.p('tables', this.lang, `${safeName(table.id)}.json`), table);
  }

  // ---- Thư viện bản đã lưu (data/saves), cho phép một cấp thư mục con (sinh hàng loạt)
  savePath(name: string): string {
    const parts = name.split('/').map(safeName).filter(Boolean).slice(-2);
    if (!parts.length) throw new Error('Tên file không hợp lệ');
    return this.p('saves', ...parts) + '.json';
  }

  listSaves(): { name: string; title: string; kind: string; mode?: string; updatedAt: string }[] {
    const out: { name: string; title: string; kind: string; mode?: string; updatedAt: string }[] = [];
    const walk = (dir: string, prefix: string, depth: number) => {
      let entries: fs.Dirent[] = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.isDirectory() && depth < 1) walk(path.join(dir, e.name), `${prefix}${e.name}/`, depth + 1);
        else if (e.isFile() && e.name.endsWith('.json')) {
          const file = path.join(dir, e.name);
          try {
            const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
            out.push({
              name: prefix + e.name.replace(/\.json$/, ''),
              title: doc.name ?? e.name,
              kind: doc.kind ?? '?',
              mode: doc.mode,
              updatedAt: fs.statSync(file).mtime.toISOString(),
            });
          } catch { /* bỏ qua file hỏng */ }
        }
      }
    };
    walk(this.p('saves'), '', 0);
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  readSave(name: string): unknown {
    return JSON.parse(fs.readFileSync(this.savePath(name), 'utf8'));
  }

  writeSave(name: string, doc: unknown) {
    this.writeJson(this.savePath(name), doc);
  }

  deleteSave(name: string) {
    fs.rmSync(this.savePath(name), { force: true });
  }
}

export function safeName(s: string): string {
  return String(s).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
}

function withDefaults(n: Partial<Templates['names']>): Templates['names'] {
  return { places: n.places ?? {}, epithets: n.epithets ?? [] };
}
