// Tải file về máy và vẽ thẻ phòng PNG (1080×1350).
import { describeRoom } from '../core/generate';
import type { DataBundle, Dungeon, Room } from '../core/types';
import { t } from '../i18n';

export function downloadText(name: string, text: string, type = 'text/plain') {
  downloadBlob(name, new Blob([text], { type: `${type};charset=utf-8` }));
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ROLE_COLOR: Record<string, string> = {
  entrance: '#4f6d8f', puzzle: '#6a5a8c', setback: '#9a5a2e', climax: '#9b2f2f', reward: '#3f7d4f',
};

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function roomPng(d: Dungeon, room: Room, data: DataBundle): Promise<Blob> {
  const W = 1080; const H = 1350; const P = 80;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6f1e7'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ROLE_COLOR[room.role] ?? '#444'; ctx.fillRect(0, 0, W, 230);
  ctx.fillStyle = '#fff';
  ctx.font = '600 40px system-ui, sans-serif';
  ctx.fillText(d.name, P, 95);
  ctx.font = '700 64px system-ui, sans-serif';
  ctx.fillText(t(`roleShort.${room.role}`), P, 180);
  let y = 320;
  const write = (label: string, text: string) => {
    ctx.fillStyle = '#7a6a55'; ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), P, y); y += 50;
    ctx.fillStyle = '#222'; ctx.font = '400 40px Georgia, serif';
    for (const l of wrap(ctx, text, W - 2 * P)) { ctx.fillText(l, P, y); y += 52; }
    y += 30;
  };
  for (const s of room.slots) if (s.card) write(t(`slot.${s.kind}`), `${s.card.label ? `${s.card.label}: ` : ''}${s.card.text}`);
  const desc = describeRoom(d, room, data);
  if (desc && y < H - 300) {
    ctx.fillStyle = '#555'; ctx.font = 'italic 34px Georgia, serif';
    for (const l of wrap(ctx, desc, W - 2 * P)) { if (y > H - 80) break; ctx.fillText(l, P, y); y += 46; }
  }
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
}
