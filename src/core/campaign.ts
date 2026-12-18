// Short campaign (1 arc, 3–5 dungeon nối nhau) và Long campaign (fractal 5 arc).
import { cardId, rollCard } from './cards';
import { fillTemplate, generateDungeon } from './generate';
import { Rng } from './rng';
import type {
  Arc, Campaign, CampaignMode, Card, Clue, DataBundle, Dungeon, Params, Slot, SlotKind,
} from './types';
import { ROOM_ROLES } from './types';

function makeSlots(prefix: string, kinds: SlotKind[]): Slot[] {
  const count: Record<string, number> = {};
  return kinds.map((kind) => {
    count[kind] = (count[kind] ?? 0) + 1;
    return { id: `${prefix}-${kind}-${count[kind]}`, kind, card: null, locked: false };
  });
}

function roll(data: DataBundle, params: Params, kind: SlotKind, seed: string, used: Set<string>): Card | null {
  const c = rollCard(data, params, kind, undefined, new Rng(seed), used);
  if (c) used.add(c.id);
  return c;
}

export interface CampaignOptions {
  /** Short campaign: số dungeon (3–5). Long: bỏ qua. */
  dungeons?: number;
}

export function generateCampaign(data: DataBundle, params: Params, mode: CampaignMode, opts: CampaignOptions = {}): Campaign {
  const seed = params.seed || 'seed';
  const rng = new Rng(`${seed}|campaign`);
  const used = new Set<string>();
  const coreKinds: SlotKind[] = ['villain', 'villainGoal', 'lieutenant'];
  if (mode === 'long' || rng.next() < 0.5) coreKinds.push('lieutenant');
  const core = makeSlots('camp', coreKinds);
  const factionCount = mode === 'long' ? rng.int(2, 3) : 0;
  const factions = makeSlots('faction', Array(factionCount).fill('faction'));
  const agenda = makeSlots('agenda', mode === 'long' ? Array(5).fill('agenda') : []);
  const c: Campaign = {
    kind: 'campaign',
    version: 1,
    id: `cp-${seed}`,
    name: '',
    mode,
    seed,
    params: { ...params, seed },
    core,
    factions,
    agenda,
    clues: [],
    threatClock: { size: mode === 'short' ? rng.int(4, 6) : 8, value: 0 },
    arcs: [],
    currentArc: 0,
    npcs: [],
    log: [],
    rolls: 0,
    createdAt: new Date().toISOString(),
  };
  for (const s of [...core, ...factions, ...agenda]) s.card = roll(data, params, s.kind, `${seed}|${s.id}|0`, used);

  const clueCount = mode === 'short' ? 3 : 5;
  for (let i = 0; i < clueCount; i++) {
    const card = roll(data, params, 'clue', `${seed}|clue|${i}`, used);
    if (card) c.clues.push(newClue(card, i));
  }

  if (mode === 'short') {
    const n = Math.min(5, Math.max(3, opts.dungeons ?? rng.int(3, 5)));
    c.arcs.push({ id: 'arc-1', role: 'entrance', title: 'Arc chính', summary: '', plannedDungeons: n, dungeons: [] });
    c.name = `${villainName(c)}: chuỗi ${n} dungeon`;
    let next = c;
    for (let i = 0; i < n; i++) next = addNextDungeon(next, data);
    next.arcs[0].summary = shortSummary(next);
    return syncNpcs(next);
  }

  // Long: 5 arc theo đúng 5 vai trò (fractal). Chỉ arc hiện tại có chi tiết.
  ROOM_ROLES.forEach((role, i) => {
    const arc: Arc = {
      id: `arc-${i + 1}`,
      role,
      title: '',
      summary: arcSummary(c, data, role, i),
      plannedDungeons: rng.int(3, 5),
      dungeons: [],
    };
    c.arcs.push(arc);
  });
  c.name = `Chiến dịch: ${villainName(c)}`;
  return syncNpcs(addNextDungeon(c, data));
}

function newClue(card: Card, i: number): Clue {
  return { id: `clue-${i}-${card.id}`, card, found: false, roomRef: null };
}

function slotText(c: Campaign, kind: SlotKind, n = 0): string {
  const all = [...c.core, ...c.factions, ...c.agenda].filter((s) => s.kind === kind);
  return all[n]?.card?.text ?? '';
}

export function villainName(c: Campaign): string {
  const t = slotText(c, 'villain');
  return t ? t.split(/[,.(–-]/)[0].trim() : 'Phản diện';
}

function arcSummary(c: Campaign, data: DataBundle, role: string, i: number): string {
  const list = data.templates.arcSummaries[role as keyof typeof data.templates.arcSummaries] ?? [];
  if (!list.length) return '';
  const rng = new Rng(`${c.seed}|arc|${i}`);
  return fillTemplate(rng.pick(list), {
    villain: villainName(c),
    villainGoal: slotText(c, 'villainGoal'),
    lieutenant: slotText(c, 'lieutenant', i % 2),
    faction: slotText(c, 'faction', i % Math.max(1, c.factions.length)),
    agenda: slotText(c, 'agenda', i),
  });
}

function shortSummary(c: Campaign): string {
  const goal = slotText(c, 'villainGoal');
  return `${villainName(c)} muốn ${lowerFirst(goal)}. Nhóm có ${c.threatClock.size} nấc trên đồng hồ mối đe dọa trước khi kế hoạch thành công.`;
}

function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1).replace(/[.!]+$/, '') : '…';
}

/** Arc đang nhận dungeon mới: arc hiện tại, hoặc arc sau nếu arc hiện tại đã đủ. */
function targetArcIndex(c: Campaign): number {
  let i = c.currentArc;
  while (i < c.arcs.length - 1 && c.arcs[i].dungeons.length >= c.arcs[i].plannedDungeons) i++;
  return i;
}

export function lastDungeon(c: Campaign): Dungeon | undefined {
  for (let i = c.arcs.length - 1; i >= 0; i--) {
    const ds = c.arcs[i].dungeons;
    if (ds.length) return ds[ds.length - 1];
  }
  return undefined;
}

/**
 * "Sinh dungeon kế tiếp": twist phòng 5 của dungeon trước thành hook mới;
 * giữ nguyên phản diện, mục tiêu, NPC còn sống và manh mối chưa giải.
 */
export function addNextDungeon(c: Campaign, data: DataBundle): Campaign {
  const next = structuredClone(c);
  const arcIdx = targetArcIndex(next);
  const arc = next.arcs[arcIdx];
  next.currentArc = arcIdx;
  const prev = lastDungeon(next);
  const index = next.arcs.reduce((n, a) => n + a.dungeons.length, 0);
  const seed = `${next.seed}-${index + 1}`;
  const common: Partial<Record<SlotKind, Card[]>> = {};
  const villain = next.core.find((s) => s.kind === 'villain')?.card;
  const lieutenants = next.core.filter((s) => s.kind === 'lieutenant' && s.card).map((s) => s.card!);
  const goal = next.core.find((s) => s.kind === 'villainGoal')?.card;
  // Dungeon cuối của arc cuối (hoặc của short campaign) đối đầu thẳng BBEG; còn lại là tay sai.
  const isFinal = arcIdx === next.arcs.length - 1 && arc.dungeons.length === arc.plannedDungeons - 1;
  const face = isFinal || lieutenants.length === 0 ? villain : lieutenants[index % lieutenants.length];
  if (face) common.villain = [face];
  if (goal) common.villainGoal = [goal];
  if (prev) {
    const twist = prev.rooms.find((r) => r.role === 'reward')?.slots.find((s) => s.kind === 'twist')?.card;
    if (twist) {
      const rng = new Rng(`${seed}|chain`);
      const tpl = data.templates.chainHooks.length ? rng.pick(data.templates.chainHooks) : 'Tiếp nối: {twist}';
      const text = fillTemplate(tpl, { twist: twist.text });
      common.hook = [{ id: cardId('chain', text), text, slot: 'hook', tags: ['chain'], source: 'chain' }];
    }
    const carried = prev.common.filter((s) => s.kind === 'npc' && s.card).map((s) => s.card!);
    const alive = carried.filter((card) => !next.npcs.some((n) => n.id === card.id && /chết|mất tích/i.test(n.status)));
    if (alive.length) common.npc = alive.slice(0, 2);
  }
  const d = generateDungeon(data, { ...next.params, seed }, { common });
  d.id = `dg-${seed}`;
  arc.dungeons.push(d);
  // Gắn manh mối chưa giải chưa có chỗ vào phòng 2 của dungeon mới (DM kéo đi chỗ khác được).
  const free = next.clues.find((cl) => !cl.found && !cl.roomRef);
  if (free) free.roomRef = { dungeonId: d.id, roomId: 'puzzle' };
  next.log.push({ at: new Date().toISOString(), text: `Sinh dungeon mới "${d.name}" trong ${arcLabel(arcIdx, next)}.` });
  return syncNpcs(next);
}

export function arcLabel(i: number, c: Campaign): string {
  return c.mode === 'short' ? 'arc chính' : `Arc ${i + 1}`;
}

/** Thêm NPC mới xuất hiện trong các dungeon vào sổ theo dõi. */
export function syncNpcs(c: Campaign): Campaign {
  const next = c;
  for (const arc of next.arcs) for (const d of arc.dungeons) {
    for (const s of d.common) {
      if ((s.kind === 'npc' || s.kind === 'villain') && s.card && !next.npcs.some((n) => n.id === s.card!.id)) {
        next.npcs.push({ id: s.card.id, name: s.card.text, status: s.kind === 'villain' ? 'Đối thủ' : 'Chưa gặp', notes: '' });
      }
    }
  }
  return next;
}

export function updateDungeonIn(c: Campaign, d: Dungeon): Campaign {
  const next = structuredClone(c);
  for (const arc of next.arcs) {
    const i = arc.dungeons.findIndex((x) => x.id === d.id);
    if (i >= 0) {
      const before = arc.dungeons[i];
      arc.dungeons[i] = structuredClone(d);
      // Thất bại ở phòng 3 làm đồng hồ mối đe dọa tiến 1 nấc (tự động).
      const failedNow = d.rooms.find((r) => r.role === 'setback' && r.outcome === 'fail');
      const failedBefore = before.rooms.find((r) => r.role === 'setback' && r.outcome === 'fail');
      if (failedNow && !failedBefore) {
        next.threatClock.value = Math.min(next.threatClock.size, next.threatClock.value + 1);
        next.log.push({ at: new Date().toISOString(), text: `Nhóm thất bại ở phòng 3 của "${d.name}": đồng hồ mối đe dọa tiến lên ${next.threatClock.value}/${next.threatClock.size}.` });
      }
    }
  }
  return syncNpcs(next);
}

export function moveDungeon(c: Campaign, dungeonId: string, toArc: number): Campaign {
  const next = structuredClone(c);
  let moving: Dungeon | undefined;
  for (const arc of next.arcs) {
    const i = arc.dungeons.findIndex((d) => d.id === dungeonId);
    if (i >= 0) moving = arc.dungeons.splice(i, 1)[0];
  }
  if (!moving || !next.arcs[toArc]) return c;
  next.arcs[toArc].dungeons.push(moving);
  return next;
}

export function setClock(c: Campaign, value: number): Campaign {
  const next = structuredClone(c);
  next.threatClock.value = Math.max(0, Math.min(next.threatClock.size, value));
  next.log.push({ at: new Date().toISOString(), text: `Đồng hồ mối đe dọa: ${next.threatClock.value}/${next.threatClock.size}.` });
  return next;
}

export function rollWorldEvent(c: Campaign, data: DataBundle): Campaign {
  const next = structuredClone(c);
  const card = rollCard(data, next.params, 'worldEvent', undefined, new Rng(`${next.seed}|event|${next.log.length}`));
  if (card) next.log.push({ at: new Date().toISOString(), text: `Sự kiện thế giới: ${card.text}` });
  return next;
}

export function addClue(c: Campaign, data: DataBundle): Campaign {
  const next = structuredClone(c);
  const used = new Set(next.clues.map((cl) => cl.card.id));
  const card = rollCard(data, next.params, 'clue', undefined, new Rng(`${next.seed}|clue|${next.clues.length}|${next.rolls}`), used);
  if (card) next.clues.push(newClue(card, next.clues.length));
  return next;
}

export function updateClue(c: Campaign, clueId: string, patch: Partial<Clue>): Campaign {
  const next = structuredClone(c);
  const cl = next.clues.find((x) => x.id === clueId);
  if (cl) Object.assign(cl, patch);
  return next;
}

export function allDungeons(c: Campaign): Dungeon[] {
  return c.arcs.flatMap((a) => a.dungeons);
}
