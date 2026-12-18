// Kéo thả và "Chuyển tới…": di chuyển thẻ giữa ngăn kéo, khe, bàn tạm.
import { findSlot } from './generate';
import type { Card, Dungeon } from './types';

export type Location =
  | { type: 'slot'; slotId: string }
  | { type: 'bench'; index: number }
  | { type: 'drawer'; card: Card };

function cardAt(d: Dungeon, loc: Location): Card | null {
  if (loc.type === 'drawer') return loc.card;
  if (loc.type === 'bench') return d.bench[loc.index] ?? null;
  return findSlot(d, loc.slotId)?.card ?? null;
}

/**
 * Chuyển thẻ từ `from` tới `to`.
 * - Thả lên khe đã có thẻ: hai thẻ đổi chỗ (thẻ từ ngăn kéo thì thẻ cũ xuống bàn tạm).
 * - Thả lên bàn tạm: thẻ thêm vào cuối bàn tạm, khe nguồn để trống.
 * - Khe đích đang khóa thì không làm gì.
 */
export function moveCard(d: Dungeon, from: Location, to: Location): Dungeon {
  const card = cardAt(d, from);
  if (!card) return d;
  if (from.type === 'slot' && to.type === 'slot' && from.slotId === to.slotId) return d;
  if (from.type === 'bench' && to.type === 'bench') return d;

  const next = structuredClone(d);
  if (to.type === 'slot') {
    const target = findSlot(next, to.slotId);
    if (!target || target.locked) return d;
    const old = target.card;
    target.card = structuredClone(card);
    if (from.type === 'slot') {
      const src = findSlot(next, from.slotId)!;
      if (src.locked) return d;
      src.card = old; // đổi chỗ
    } else if (from.type === 'bench') {
      if (old) next.bench[from.index] = old;
      else next.bench.splice(from.index, 1);
    } else if (old) {
      next.bench.push(old);
    }
    return next;
  }
  if (to.type === 'bench') {
    if (from.type === 'slot') {
      const src = findSlot(next, from.slotId)!;
      if (src.locked) return d;
      src.card = null;
    }
    next.bench.push(structuredClone(card));
    return next;
  }
  return d;
}

export function removeFromBench(d: Dungeon, index: number): Dungeon {
  const next = structuredClone(d);
  next.bench.splice(index, 1);
  return next;
}

export function addToBench(d: Dungeon, cards: Card[]): Dungeon {
  const next = structuredClone(d);
  next.bench.push(...structuredClone(cards));
  return next;
}
