// "Gen thêm thẻ": ghép mẫu câu với danh sách từ của chủ đề. Không dùng AI.
import { allCards, cardId } from './cards';
import { Rng } from './rng';
import type { Card, DataBundle } from './types';

export function generateThemeCards(
  data: DataBundle,
  themeId: string,
  room: number,
  count: number,
  seed: string,
): Card[] {
  const theme = data.themes.find((t) => t.id === themeId);
  const patterns = data.templates.cardPatterns[String(room)] ?? [];
  if (!theme || patterns.length === 0) return [];
  const rng = new Rng(`${seed}|gen|${themeId}|${room}`);
  const existing = new Set(allCards(data).map((c) => normalize(c.text)));
  const out: Card[] = [];
  const seen = new Set<string>();
  // Mẫu câu chỉ dùng được khi chủ đề có đủ từ cho mọi biến.
  const usable = patterns.filter((p) => vars(p).every((v) => (theme.words[v]?.length ?? 0) > 0));
  if (usable.length === 0) return [];
  for (let attempt = 0; attempt < count * 30 && out.length < count; attempt++) {
    const pat = rng.pick(usable);
    const text = capitalize(pat.replace(/\{([a-z_]+)\}/g, (_, k: string) => rng.pick(theme.words[k])));
    const key = normalize(text);
    if (seen.has(key) || existing.has(key)) continue;
    seen.add(key);
    out.push({
      id: cardId('gen', `${themeId}|${text}`),
      text,
      slot: 'scene',
      room,
      tags: [],
      theme: themeId,
      source: 'gen',
      lang: theme.lang,
    });
  }
  return out;
}

export function vars(pattern: string): string[] {
  return [...pattern.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
