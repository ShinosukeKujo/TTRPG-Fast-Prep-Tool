import { createContext, useContext } from 'react';
import type { Card, DataBundle, Prefs } from '../core/types';
import type { Location } from '../core/ops';

export interface AppCtx {
  data: DataBundle;
  savePrefs(prefs: Prefs): void;
  addMyCards(cards: Card[]): void;
  toast(msg: string): void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('Thiếu AppCtx');
  return c;
}

/** Thẻ đang được kéo (HTML5 drag and drop). */
export const drag: { from: Location | null } = { from: null };

export function startDrag(e: React.DragEvent, from: Location) {
  drag.from = from;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', 'card');
}
