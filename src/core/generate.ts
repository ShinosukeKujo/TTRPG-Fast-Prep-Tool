// Bộ máy sinh 5 phòng, dùng chung cho cả ba chế độ.
import { rollCard } from './cards';
import { Rng } from './rng';
import type {
  Campaign, Card, DataBundle, Difficulty, Dungeon, Params, Room, RoomRole, Slot, SlotKind,
} from './types';
import { ROOM_ROLES } from './types';

export const ROLE_NUMBER: Record<RoomRole, number> = {
  entrance: 1, puzzle: 2, setback: 3, climax: 4, reward: 5,
};

export const ROOM_LAYOUT: Record<RoomRole, SlotKind[]> = {
  entrance: ['guardian', 'obstacle', 'scene'],
  puzzle: ['challenge', 'scene'],
  setback: ['trick', 'cost', 'scene'],
  climax: ['confrontation', 'terrain', 'scene'],
  reward: ['reward', 'twist', 'scene'],
};

export const COMMON_LAYOUT: SlotKind[] = ['hook', 'villain', 'villainGoal', 'look', 'npc', 'npc', 'npc'];

export const DEFAULT_PARAMS: Params = {
  system: 'dnd5e',
  level: 3,
  players: 4,
  tone: 'heroic',
  environment: 'crypt',
  mainTheme: '',
  subThemes: [],
  freeTheme: '',
  seed: '',
};

/** Mọi tài liệu có khe roll được (dungeon hoặc campaign). */
type Rollable = { seed: string; rolls: number; params: Params };

export function slotRng(seed: string, slotId: string, rolls: number): Rng {
  return new Rng(`${seed}|${slotId}|${rolls}`);
}

function makeSlots(prefix: string, kinds: SlotKind[]): Slot[] {
  const count: Record<string, number> = {};
  return kinds.map((kind) => {
    count[kind] = (count[kind] ?? 0) + 1;
    return { id: `${prefix}-${kind}-${count[kind]}`, kind, card: null, locked: false };
  });
}

function defaultDifficulty(role: RoomRole, rng: Rng): Difficulty | null {
  switch (role) {
    case 'entrance': return rng.next() < 0.6 ? 'easy' : 'medium';
    case 'setback': return 'medium';
    case 'climax': return rng.next() < 0.75 ? 'hard' : 'deadly';
    default: return null;
  }
}

export function makeRoom(role: RoomRole, seed: string): Room {
  return {
    id: role,
    role,
    slots: makeSlots(role, ROOM_LAYOUT[role]),
    difficulty: defaultDifficulty(role, new Rng(`${seed}|diff|${role}`)),
    encounterRoll: 0,
    notes: '',
    done: false,
    outcome: null,
  };
}

/** Phòng (1–5) của khe, theo vai trò phòng chứa nó; khe chung trả về undefined. */
export function roomNumberOfSlot(slotId: string): number | undefined {
  const role = slotId.split('-')[0] as RoomRole;
  return ROLE_NUMBER[role];
}

export function dungeonSlots(d: Dungeon): Slot[] {
  return [...d.common, ...d.rooms.flatMap((r) => r.slots)];
}

export function campaignSlots(c: Campaign): Slot[] {
  return [...c.core, ...c.factions, ...c.agenda];
}

function slotsOf(doc: Dungeon | Campaign): Slot[] {
  return doc.kind === 'dungeon' ? dungeonSlots(doc) : campaignSlots(doc);
}

function fillSlot(doc: Rollable & { kind: string }, data: DataBundle, slot: Slot, used: Set<string>) {
  const rng = slotRng(doc.seed, slot.id, doc.rolls);
  const card = rollCard(data, doc.params, slot.kind, roomNumberOfSlot(slot.id), rng, used);
  slot.card = card;
  if (card) used.add(card.id);
}

export function dungeonName(data: DataBundle, params: Params, seed: string): string {
  const rng = new Rng(`${seed}|name`);
  const places = data.templates.names.places[params.environment] ?? data.templates.names.places.any ?? ['Hầm ngục'];
  const epithets = data.templates.names.epithets.length ? data.templates.names.epithets : ['Bị Lãng Quên'];
  return `${rng.pick(places)} ${rng.pick(epithets)}`;
}

export interface DungeonOverrides {
  /** Thẻ đặt sẵn và khóa vào khe chung (ví dụ hook nối từ twist, phản diện của campaign). */
  common?: Partial<Record<SlotKind, Card[]>>;
  name?: string;
}

export function generateDungeon(data: DataBundle, params: Params, overrides: DungeonOverrides = {}): Dungeon {
  const seed = params.seed || 'seed';
  const d: Dungeon = {
    kind: 'dungeon',
    version: 1,
    id: `dg-${seed}`,
    name: overrides.name ?? dungeonName(data, params, seed),
    seed,
    params: { ...params, seed },
    common: makeSlots('common', COMMON_LAYOUT),
    rooms: ROOM_ROLES.map((r) => makeRoom(r, seed)),
    bench: [],
    rolls: 0,
    createdAt: new Date().toISOString(),
  };
  const used = new Set<string>();
  // Thẻ đặt sẵn
  const pre = overrides.common ?? {};
  const preCount: Record<string, number> = {};
  for (const slot of d.common) {
    const list = pre[slot.kind];
    const i = preCount[slot.kind] ?? 0;
    if (list && list[i]) {
      slot.card = list[i];
      slot.locked = true;
      used.add(list[i].id);
      preCount[slot.kind] = i + 1;
    }
  }
  for (const slot of dungeonSlots(d)) if (!slot.card) fillSlot(d, data, slot, used);
  return d;
}

export function findSlot<T extends Dungeon | Campaign>(doc: T, slotId: string): Slot | undefined {
  return slotsOf(doc).find((s) => s.id === slotId);
}

function usedIds(doc: Dungeon | Campaign, except?: string): Set<string> {
  return new Set(slotsOf(doc).filter((s) => s.id !== except && s.card).map((s) => s.card!.id));
}

/** Roll lại một khe (kể cả khe đang khóa, vì DM bấm trực tiếp). */
export function rerollSlot<T extends Dungeon | Campaign>(doc: T, data: DataBundle, slotId: string): T {
  const next = structuredClone(doc);
  next.rolls += 1;
  const slot = findSlot(next, slotId);
  if (!slot) return doc;
  const used = usedIds(next, slotId);
  if (slot.card) used.add(slot.card.id); // ra thẻ khác thẻ cũ
  fillSlot(next, data, slot, used);
  return next;
}

/** "Quay tất cả ô chưa khóa". */
export function rerollAll<T extends Dungeon | Campaign>(doc: T, data: DataBundle): T {
  const next = structuredClone(doc);
  next.rolls += 1;
  const used = new Set(slotsOf(next).filter((s) => s.locked && s.card).map((s) => s.card!.id));
  for (const slot of slotsOf(next)) if (!slot.locked) fillSlot(next, data, slot, used);
  return next;
}

export function setSlotCard<T extends Dungeon | Campaign>(doc: T, slotId: string, card: Card | null): T {
  const next = structuredClone(doc);
  const slot = findSlot(next, slotId);
  if (slot) slot.card = card;
  return next;
}

export function toggleLock<T extends Dungeon | Campaign>(doc: T, slotId: string): T {
  const next = structuredClone(doc);
  const slot = findSlot(next, slotId);
  if (slot) slot.locked = !slot.locked;
  return next;
}

/** Thứ tự phòng hợp lệ: phòng 1 mở đầu, 4 rồi 5 ở cuối; chỉ 2 và 3 đổi chỗ được. */
export function isValidOrder(roles: RoomRole[]): boolean {
  return roles.length === 5 && roles[0] === 'entrance' && roles[3] === 'climax' && roles[4] === 'reward'
    && new Set(roles.slice(1, 3)).size === 2 && roles.slice(1, 3).every((r) => r === 'puzzle' || r === 'setback');
}

export function swapRooms(d: Dungeon, i: number, j: number): Dungeon {
  const roles = d.rooms.map((r) => r.role);
  [roles[i], roles[j]] = [roles[j], roles[i]];
  if (i === j || !isValidOrder(roles)) return d;
  const next = structuredClone(d);
  [next.rooms[i], next.rooms[j]] = [next.rooms[j], next.rooms[i]];
  return next;
}

export function updateRoom(d: Dungeon, roomId: string, patch: Partial<Room>): Dungeon {
  const next = structuredClone(d);
  const room = next.rooms.find((r) => r.id === roomId);
  if (room) Object.assign(room, patch);
  return next;
}

/** Ghép thẻ trong phòng vào đoạn văn mẫu theo vai trò. */
export function describeRoom(d: Dungeon, room: Room, data: DataBundle): string {
  const list = data.templates.roomDescriptions[room.role] ?? [];
  if (list.length === 0) return '';
  const rng = new Rng(`${d.seed}|desc|${room.id}`);
  const tpl = rng.pick(list);
  const vars: Record<string, string> = {};
  for (const s of [...d.common, ...room.slots]) {
    if (s.card && vars[s.kind] === undefined) vars[s.kind] = s.card.text;
  }
  return fillTemplate(tpl, vars).replace(/\s+/g, ' ').trim();
}

/** Thay {biến}; biến thiếu thì để "…". */
export function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{([a-zA-Z_]+)\}/g, (_, k: string) => {
    const v = vars[k];
    if (v === undefined || v === '') return '…';
    return stripEndPunct(v);
  });
}

function stripEndPunct(s: string): string {
  return s.replace(/[.!?。]+$/u, '');
}
