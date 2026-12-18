import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DataStore } from '../server/dataStore';
import { allCards, drawCards, poolFor } from '../src/core/cards';
import {
  addNextDungeon, allDungeons, generateCampaign, updateDungeonIn,
} from '../src/core/campaign';
import { parseImport, toJson, toMarkdown, fileName } from '../src/core/export';
import { generateThemeCards } from '../src/core/gen';
import {
  DEFAULT_PARAMS, describeRoom, dungeonSlots, generateDungeon, isValidOrder, rerollAll, rerollSlot, swapRooms, toggleLock, updateRoom,
} from '../src/core/generate';
import { moveCard } from '../src/core/ops';
import { Rng, slugify } from '../src/core/rng';
import { roomEncounter } from '../src/core/systems';
import type { Params } from '../src/core/types';

const data = new DataStore(path.resolve(__dirname, '../data')).load();
const params = (p: Partial<Params> = {}): Params => ({ ...DEFAULT_PARAMS, seed: 'test-1', ...p });
const t = (k: string, v?: Record<string, string | number>) => (v ? `${k}:${JSON.stringify(v)}` : k);

describe('dữ liệu', () => {
  it('tải không lỗi', () => {
    expect(data.errors).toEqual([]);
  });
  it('mỗi bảng phòng và bảng chung có 20 dòng', () => {
    for (const tb of data.tables.filter((x) => x.room !== 'campaign')) expect(tb.entries.length, tb.id).toBe(20);
  });
  it('8 chủ đề, 120 thẻ khởi đầu', () => {
    expect(data.themes).toHaveLength(8);
    expect(data.themes.reduce((n, th) => n + th.cards.length, 0)).toBe(120);
  });
  it('mỗi môi trường chính có thẻ riêng cho mọi khe', () => {
    for (const env of ['crypt', 'forest', 'city']) {
      for (const kind of ['hook', 'guardian', 'challenge', 'trick', 'confrontation', 'twist'] as const) {
        expect(poolFor(data, params({ environment: env }), kind).some((c) => c.tags.includes(`env:${env}`)), `${env}/${kind}`).toBe(true);
      }
    }
  });
});

describe('rng', () => {
  it('cùng seed ra cùng chuỗi', () => {
    const a = new Rng('x'); const b = new Rng('x');
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
  });
  it('slugify bỏ dấu tiếng Việt', () => {
    expect(slugify('Đền thờ ngập nước')).toBe('den-tho-ngap-nuoc');
  });
});

describe('sinh dungeon', () => {
  it('đủ 5 phòng đúng vai trò và mọi khe có thẻ', () => {
    const d = generateDungeon(data, params());
    expect(d.rooms.map((r) => r.role)).toEqual(['entrance', 'puzzle', 'setback', 'climax', 'reward']);
    expect(dungeonSlots(d).every((s) => s.card)).toBe(true);
  });
  it('cùng seed và tham số ra cùng kết quả', () => {
    const a = generateDungeon(data, params());
    const b = generateDungeon(data, params());
    expect(dungeonSlots(a).map((s) => s.card?.id)).toEqual(dungeonSlots(b).map((s) => s.card?.id));
    const c = generateDungeon(data, params({ seed: 'khac' }));
    expect(dungeonSlots(c).map((s) => s.card?.id)).not.toEqual(dungeonSlots(a).map((s) => s.card?.id));
  });
  it('3 NPC khác nhau', () => {
    const d = generateDungeon(data, params());
    const npcs = d.common.filter((s) => s.kind === 'npc').map((s) => s.card!.id);
    expect(new Set(npcs).size).toBe(3);
  });
  it('lọc theo môi trường', () => {
    const d = generateDungeon(data, params({ environment: 'city' }));
    for (const s of dungeonSlots(d)) {
      const env = s.card!.tags.filter((x) => x.startsWith('env:'));
      if (env.length) expect(env).toContain('env:city');
    }
  });
  it('thẻ chủ đề lấy từ chủ đề đã chọn', () => {
    const d = generateDungeon(data, params({ mainTheme: 'gothic' }));
    const scenes = dungeonSlots(d).filter((s) => s.kind === 'scene');
    expect(scenes.every((s) => s.card?.theme === 'gothic')).toBe(true);
  });
  it('trộn chủ đề 70/30', () => {
    let main = 0; let sub = 0;
    for (let i = 0; i < 60; i++) {
      const d = generateDungeon(data, params({ seed: `mix-${i}`, mainTheme: 'gothic', subThemes: ['truyen-thuyet-viet'] }));
      for (const s of dungeonSlots(d).filter((x) => x.kind === 'scene')) {
        if (s.card?.theme === 'gothic') main++; else if (s.card?.theme === 'truyen-thuyet-viet') sub++;
      }
    }
    expect(main).toBeGreaterThan(sub);
    expect(sub).toBeGreaterThan(0);
  });
  it('re-roll đổi thẻ, khóa giữ nguyên khi quay tất cả', () => {
    const d = generateDungeon(data, params());
    const id = d.rooms[0].slots[0].id;
    const before = d.rooms[0].slots[0].card!.id;
    expect(rerollSlot(d, data, id).rooms[0].slots[0].card!.id).not.toBe(before);
    const locked = toggleLock(d, id);
    const all = rerollAll(locked, data);
    expect(all.rooms[0].slots[0].card!.id).toBe(before);
    expect(dungeonSlots(all).filter((s) => !s.locked).some((s, i) => s.card!.id !== dungeonSlots(locked).filter((x) => !x.locked)[i].card!.id)).toBe(true);
  });
  it('chỉ cho đổi chỗ phòng 2 và 3', () => {
    const d = generateDungeon(data, params());
    expect(swapRooms(d, 1, 2).rooms.map((r) => r.role)).toEqual(['entrance', 'setback', 'puzzle', 'climax', 'reward']);
    expect(swapRooms(d, 0, 1)).toBe(d);
    expect(swapRooms(d, 3, 4)).toBe(d);
    expect(isValidOrder(['entrance', 'puzzle', 'setback', 'climax', 'reward'])).toBe(true);
    expect(isValidOrder(['entrance', 'puzzle', 'puzzle', 'climax', 'reward'])).toBe(false);
  });
  it('mô tả phòng ghép từ mẫu', () => {
    const d = generateDungeon(data, params());
    const text = describeRoom(d, d.rooms[0], data);
    expect(text).toContain(d.rooms[0].slots[0].card!.text.replace(/[.!?]$/, ''));
  });
});

describe('kéo thả', () => {
  const d = generateDungeon(data, params());
  const [a, b] = [d.rooms[0].slots[0], d.rooms[3].slots[0]];
  it('thả lên khe đã có thẻ thì đổi chỗ', () => {
    const n = moveCard(d, { type: 'slot', slotId: a.id }, { type: 'slot', slotId: b.id });
    expect(n.rooms[3].slots[0].card!.id).toBe(a.card!.id);
    expect(n.rooms[0].slots[0].card!.id).toBe(b.card!.id);
  });
  it('từ ngăn kéo vào khe: thẻ cũ xuống bàn tạm', () => {
    const card = allCards(data)[5];
    const n = moveCard(d, { type: 'drawer', card }, { type: 'slot', slotId: a.id });
    expect(n.rooms[0].slots[0].card!.id).toBe(card.id);
    expect(n.bench.map((c) => c.id)).toContain(a.card!.id);
  });
  it('khe ra bàn tạm rồi về khe', () => {
    const n = moveCard(d, { type: 'slot', slotId: a.id }, { type: 'bench', index: 0 });
    expect(n.rooms[0].slots[0].card).toBeNull();
    const back = moveCard(n, { type: 'bench', index: 0 }, { type: 'slot', slotId: a.id });
    expect(back.rooms[0].slots[0].card!.id).toBe(a.card!.id);
    expect(back.bench).toHaveLength(0);
  });
  it('khe khóa không nhận thẻ', () => {
    const locked = toggleLock(d, b.id);
    expect(moveCard(locked, { type: 'slot', slotId: a.id }, { type: 'slot', slotId: b.id })).toBe(locked);
  });
});

describe('rút 3 chọn 1 và gen thẻ', () => {
  it('rút 3 thẻ khác nhau', () => {
    const cards = drawCards(data, params(), 'guardian', 1, new Rng('d'), 3);
    expect(new Set(cards.map((c) => c.id)).size).toBe(3);
  });
  it('gen 10 thẻ mới không trùng cho mọi chủ đề', () => {
    for (const th of data.themes) {
      const cards = generateThemeCards(data, th.id, 1, 10, 's');
      expect(cards.length, th.id).toBe(10);
      expect(cards.every((c) => !c.text.includes('{'))).toBe(true);
    }
  });
});

describe('adapter hệ luật', () => {
  it('D&D 5e: không vượt ngân sách XP', () => {
    for (const level of [1, 3, 5, 10, 17]) {
      const d = generateDungeon(data, params({ level, players: 4 }));
      for (const room of d.rooms) {
        const enc = roomEncounter(d, room, data);
        if (!room.difficulty) { expect(enc).toBeNull(); continue; }
        expect(enc!.used).toBeLessThanOrEqual(enc!.budget);
        expect(enc!.groups.length).toBeGreaterThan(0);
      }
    }
  });
  it('Daggerheart: ngân sách 3 × PC + 2 cộng chỉnh', () => {
    const d = generateDungeon(data, params({ system: 'daggerheart', players: 4, level: 3 }));
    const climax = updateRoom(d, 'climax', { difficulty: 'hard' });
    const enc = roomEncounter(climax, climax.rooms[3], data)!;
    expect(enc.budget).toBe(16);
    expect(enc.used).toBeLessThanOrEqual(16);
    expect(enc.tier).toBe('tier 2');
    const easy = updateRoom(d, 'entrance', { difficulty: 'easy' });
    expect(roomEncounter(easy, easy.rooms[0], data)!.budget).toBe(13);
  });
  it('hệ không có adapter thì không có đội hình', () => {
    const d = generateDungeon(data, params({ system: 'none' }));
    expect(roomEncounter(d, d.rooms[3], data)).toBeNull();
  });
});

describe('campaign', () => {
  it('short campaign: 3–5 dungeon nối nhau, twist thành hook', () => {
    const c = generateCampaign(data, params(), 'short', { dungeons: 4 });
    const ds = allDungeons(c);
    expect(ds).toHaveLength(4);
    expect(c.clues).toHaveLength(3);
    expect(c.threatClock.size).toBeGreaterThanOrEqual(4);
    expect(c.threatClock.size).toBeLessThanOrEqual(6);
    for (let i = 1; i < ds.length; i++) {
      const twist = ds[i - 1].rooms[4].slots.find((s) => s.kind === 'twist')!.card!.text;
      expect(ds[i].common.find((s) => s.kind === 'hook')!.card!.text).toContain(twist.replace(/[.!?]$/, ''));
    }
    // Dungeon cuối đối đầu BBEG
    expect(ds[3].common.find((s) => s.kind === 'villain')!.card!.id).toBe(c.core[0].card!.id);
  });
  it('long campaign: 5 arc fractal, chỉ arc đầu có dungeon', () => {
    const c = generateCampaign(data, params(), 'long');
    expect(c.arcs.map((a) => a.role)).toEqual(['entrance', 'puzzle', 'setback', 'climax', 'reward']);
    expect(c.arcs[0].dungeons).toHaveLength(1);
    expect(c.arcs.slice(1).every((a) => a.dungeons.length === 0 && a.summary.length > 0)).toBe(true);
    expect(c.factions.length).toBeGreaterThanOrEqual(2);
    expect(c.agenda).toHaveLength(5);
    let n = c;
    for (let i = 0; i < 6; i++) n = addNextDungeon(n, data);
    expect(n.currentArc).toBeGreaterThan(0);
  });
  it('thất bại ở phòng 3 làm đồng hồ tiến', () => {
    const c = generateCampaign(data, params(), 'short', { dungeons: 3 });
    const d = allDungeons(c)[0];
    const failed = updateRoom(d, 'setback', { done: true, outcome: 'fail' });
    const n = updateDungeonIn(c, failed);
    expect(n.threatClock.value).toBe(1);
  });
});

describe('xuất file', () => {
  it('Markdown, JSON và nhập lại', () => {
    const d = generateDungeon(data, params());
    const md = toMarkdown(d, data, t);
    expect(md).toContain(`# ${d.name}`);
    const back = parseImport(toJson(d));
    expect(back).toEqual(d);
    expect(parseImport('{"x":1}')).toBeNull();
    const c = generateCampaign(data, params(), 'long');
    expect(toMarkdown(c, data, t)).toContain(c.name);
    expect(fileName(d, 'pdf', new Date('2026-12-18'))).toMatch(/^oneshot_.+_2026-12-18\.pdf$/);
  });
});
