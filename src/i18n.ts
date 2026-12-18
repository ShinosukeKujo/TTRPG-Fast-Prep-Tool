// Mọi chữ giao diện nằm trong locales/<lang>.json. Thêm ngôn ngữ: tạo file mới cùng khóa.
import vi from '../locales/vi.json';

const dictionaries: Record<string, Record<string, string>> = { vi };
let current = dictionaries.vi;

export function setLanguage(lang: string) {
  current = dictionaries[lang] ?? dictionaries.vi;
}

export type T = (key: string, vars?: Record<string, string | number>) => string;

export const t: T = (key, vars) => {
  const s = current[key] ?? key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));
};
