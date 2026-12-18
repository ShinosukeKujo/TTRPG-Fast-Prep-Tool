// Gom thẻ từ bảng random, chủ đề và "Thẻ của tôi"; lọc theo tag; roll có trọng số.
import { hashString, Rng } from './rng';
import type { Card, DataBundle, Params, RandomTable, SlotKind, TableEntry, ThemePack } from './types';

export function cardId(source: string, text: string): string {
  return `${source}:${hashString(text).toString(36)}`;
}

export function cardFromEntry(table: RandomTable, entry: TableEntry): Card {
  return {
    id: cardId(table.id, entry.text),
    text: entry.text,
    label: entry.label,
    slot: table.slot,
    room: typeof table.room === 'number' ? table.room : undefined,
    tags: entry.tags ?? [],
    source: table.id,
    weight: entry.weight,
    lang: table.lang,
  };
}

export function themeCards(theme: ThemePack): Card[] {
  return theme.cards.map((c) => ({
    id: cardId(`theme-${theme.id}`, c.text),
    text: c.text,
    slot: c.slot ?? 'scene',
    room: c.room,
    tags: c.tags ?? [],
    theme: theme.id,
    source: `theme-${theme.id}`,
    lang: theme.lang,
  }));
}

/** Toàn bộ thẻ có trong dữ liệu (cho ngăn kéo thẻ). */
export function allCards(data: DataBundle): Card[] {
  const out: Card[] = [];
  // Bảng chung trước, rồi phòng 1–5, bảng campaign cuối cùng.
  const order = (r: RandomTable['room']) => (r === 'common' ? 0 : r === 'campaign' ? 9 : r);
  const tables = [...data.tables].sort((a, b) => order(a.room) - order(b.room));
  for (const t of tables) for (const e of t.entries) out.push(cardFromEntry(t, e));
  for (const th of data.themes) out.push(...themeCards(th));
  out.push(...data.myCards);
  return out;
}

/** Thẻ có hợp môi trường/tông đang chọn không. Thẻ không có tag env:/tone: thì hợp mọi nơi. */
export function matchesParams(card: Card, params: Pick<Params, 'environment' | 'tone' | 'level'>): boolean {
  const env = card.tags.filter((t) => t.startsWith('env:'));
  if (env.length && params.environment && !env.includes(`env:${params.environment}`)) return false;
  const tone = card.tags.filter((t) => t.startsWith('tone:'));
  if (tone.length && params.tone && !tone.includes(`tone:${params.tone}`)) return false;
  const lvl = card.tags.find((t) => t.startsWith('lvl:'));
  if (lvl) {
    const [a, b] = lvl.slice(4).split('-').map(Number);
    if (params.level < a || params.level > (b || a)) return false;
  }
  return true;
}

export function cardWeight(card: Card, data: DataBundle): number {
  const { prefs } = data;
  if (prefs.hidden.includes(card.id)) return 0;
  let w = prefs.weights[card.id] ?? card.weight ?? 1;
  if (prefs.favorites.includes(card.id)) w *= 3;
  return w;
}

/** Các thẻ có thể roll ra cho một khe (chưa xét chủ đề). */
export function poolFor(data: DataBundle, params: Params, kind: SlotKind, room?: number): Card[] {
  const out: Card[] = [];
  if (kind === 'scene') {
    const themes = data.themes.filter((t) => isThemeActive(t.id, params));
    for (const th of themes) out.push(...themeCards(th).filter((c) => room === undefined || c.room === room));
  } else {
    for (const t of data.tables) {
      if (t.slot !== kind) continue;
      for (const e of t.entries) out.push(cardFromEntry(t, e));
    }
  }
  for (const c of data.myCards) {
    if (c.slot !== kind) continue;
    if (kind === 'scene' && room !== undefined && c.room !== undefined && c.room !== room) continue;
    out.push(c);
  }
  return out.filter((c) => matchesParams(c, params) && cardWeight(c, data) > 0);
}

function isThemeActive(themeId: string, params: Params): boolean {
  if (!params.mainTheme) return true; // không chọn chủ đề: trộn tất cả
  return params.mainTheme === themeId || params.subThemes.includes(themeId);
}

/** Roll 1 thẻ. Với khe "scene": mainTheme chiếm prefs.themeMix (mặc định 70%), chủ đề phụ phần còn lại. */
export function rollCard(
  data: DataBundle,
  params: Params,
  kind: SlotKind,
  room: number | undefined,
  rng: Rng,
  exclude: Set<string> = new Set(),
): Card | null {
  let pool = poolFor(data, params, kind, room).filter((c) => !exclude.has(c.id));
  if (pool.length === 0) pool = poolFor(data, params, kind, room); // hết thẻ mới thì cho lặp
  if (pool.length === 0) return null;
  if (kind === 'scene' && params.mainTheme && params.subThemes.length > 0) {
    const useMain = rng.next() < (data.prefs.themeMix ?? 0.7);
    const group = pool.filter((c) => (useMain ? c.theme === params.mainTheme || !c.theme : c.theme !== params.mainTheme));
    if (group.length) pool = group;
  }
  return rng.weighted(pool, (c) => cardWeight(c, data)) ?? null;
}

/** Rút n thẻ khác nhau (rút 3 chọn 1). */
export function drawCards(
  data: DataBundle,
  params: Params,
  kind: SlotKind,
  room: number | undefined,
  rng: Rng,
  n: number,
  exclude: Set<string> = new Set(),
): Card[] {
  const picked: Card[] = [];
  const ex = new Set(exclude);
  for (let i = 0; i < n; i++) {
    const pool = poolFor(data, params, kind, room).filter((c) => !ex.has(c.id));
    const c = rng.weighted(pool, (x) => cardWeight(x, data));
    if (!c) break;
    picked.push(c);
    ex.add(c.id);
  }
  return picked;
}
