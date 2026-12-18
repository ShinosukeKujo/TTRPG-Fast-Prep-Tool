// Hoàn tác / làm lại cho mọi thao tác roll, kéo thả, sửa.
import { useCallback, useState } from 'react';

interface State<T> { past: T[]; present: T; future: T[] }
const LIMIT = 100;

export function useHistory<T>(initial: T) {
  const [s, setS] = useState<State<T>>({ past: [], present: initial, future: [] });
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setS((cur) => {
      const value = typeof next === 'function' ? (next as (p: T) => T)(cur.present) : next;
      if (value === cur.present) return cur;
      return { past: [...cur.past, cur.present].slice(-LIMIT), present: value, future: [] };
    });
  }, []);
  /** Đặt giá trị mới và xóa lịch sử (mở tài liệu khác). */
  const reset = useCallback((value: T) => setS({ past: [], present: value, future: [] }), []);
  const undo = useCallback(() => setS((cur) => (cur.past.length
    ? { past: cur.past.slice(0, -1), present: cur.past[cur.past.length - 1], future: [cur.present, ...cur.future] }
    : cur)), []);
  const redo = useCallback(() => setS((cur) => (cur.future.length
    ? { past: [...cur.past, cur.present], present: cur.future[0], future: cur.future.slice(1) }
    : cur)), []);
  return { value: s.present, set, reset, undo, redo, canUndo: s.past.length > 0, canRedo: s.future.length > 0 };
}
