// Xuất Markdown / JSON. Mọi định dạng sinh từ cùng một tài liệu JSON gốc.
import { describeRoom, ROLE_NUMBER } from './generate';
import { slugify } from './rng';
import { getAdapter, roomEncounter } from './systems';
import type { Campaign, DataBundle, Dungeon, EncounterResult, Slot } from './types';

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

export function fileName(doc: Dungeon | Campaign, ext: string, date = new Date()): string {
  const mode = doc.kind === 'dungeon' ? 'oneshot' : doc.mode === 'short' ? 'shortcamp' : 'longcamp';
  const d = date.toISOString().slice(0, 10);
  return `${mode}_${slugify(doc.name)}_${d}.${ext}`;
}

export function toJson(doc: Dungeon | Campaign): string {
  return JSON.stringify(doc, null, 2);
}

/** Kiểm tra file nhập có phải bản prep hợp lệ không. */
export function parseImport(text: string): Dungeon | Campaign | null {
  try {
    const doc = JSON.parse(text);
    if (doc?.kind === 'dungeon' && Array.isArray(doc.rooms) && doc.rooms.length === 5 && Array.isArray(doc.common)) {
      doc.bench ??= [];
      return doc as Dungeon;
    }
    if (doc?.kind === 'campaign' && Array.isArray(doc.arcs) && Array.isArray(doc.core)) return doc as Campaign;
  } catch { /* không phải JSON */ }
  return null;
}

function slotLine(s: Slot, t: Translate): string {
  const label = t(`slot.${s.kind}`);
  const text = s.card ? `${s.card.label ? `${s.card.label}: ` : ''}${s.card.text}` : '—';
  return `- **${label}:** ${text}`;
}

export function encounterLines(enc: EncounterResult, t: Translate): string[] {
  const out = [t('enc.budget', { budget: enc.budget, used: enc.used, unit: enc.unit })];
  for (const g of enc.groups) {
    out.push(`${t('enc.group', { count: g.count, name: g.name })}${g.detail ? ` (${g.detail})` : ''}: ${t('enc.cost', { cost: g.cost, unit: enc.unit })}`);
  }
  for (const n of enc.notes) out.push(t(n.key, n.vars));
  return out;
}

export function dungeonMarkdown(d: Dungeon, data: DataBundle, t: Translate, level = 1): string {
  const h = (n: number) => '#'.repeat(Math.min(6, level + n - 1));
  const lines: string[] = [];
  const sys = getAdapter(d.params.system)?.name ?? d.params.system;
  lines.push(`${h(1)} ${d.name}`, '');
  lines.push(`*${sys} · ${t('setup.level')} ${d.params.level} · ${d.params.players} PC · ${t(`tone.${d.params.tone}`)} · ${t(`env.${d.params.environment}`)} · ${t('board.seed')}: \`${d.seed}\`*`, '');
  if (d.params.freeTheme) lines.push(`> ${d.params.freeTheme}`, '');
  lines.push(`${h(2)} ${t('board.common')}`, '');
  for (const s of d.common) lines.push(slotLine(s, t));
  lines.push('');
  for (const room of d.rooms) {
    lines.push(`${h(2)} ${t(`role.${room.role}`)} (${t(`role.time.${room.role}`)})`, '');
    lines.push(`- [${room.done ? 'x' : ' '}] ${t('board.done')}`);
    for (const s of room.slots) lines.push(slotLine(s, t));
    const desc = describeRoom(d, room, data);
    if (desc) lines.push('', `> ${desc}`);
    if (room.difficulty) {
      lines.push('', `**${t('board.difficulty')}:** ${t(`diff.${room.difficulty}`)}`);
      const enc = roomEncounter(d, room, data);
      if (enc) {
        lines.push('', `| ${t('enc.title', { system: sys })} | |`, '|---|---|');
        for (const l of encounterLines(enc, t)) lines.push(`| ${l.replace(/\|/g, '/')} | |`);
      }
    }
    if (room.notes) lines.push('', `*${t('board.notes')}:* ${room.notes}`);
    lines.push('');
  }
  if (d.bench.length) {
    lines.push(`${h(2)} ${t('board.bench')}`, '');
    for (const c of d.bench) lines.push(`- ${c.text}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function campaignMarkdown(c: Campaign, data: DataBundle, t: Translate): string {
  const lines: string[] = [`# ${c.name}`, ''];
  lines.push(`*${t(`mode.${c.mode}`)} · ${t('board.seed')}: \`${c.seed}\`*`, '');
  lines.push(`## ${t('campaign.core')}`, '');
  for (const s of c.core) lines.push(slotLine(s, t));
  if (c.factions.length) {
    lines.push('', `## ${t('campaign.factions')}`, '');
    for (const s of c.factions) lines.push(slotLine(s, t));
  }
  if (c.agenda.length) {
    lines.push('', `## ${t('campaign.agenda')}`, '');
    c.agenda.forEach((s, i) => lines.push(`${i + 1}. ${s.card?.text ?? '—'}`));
  }
  lines.push('', `## ${t('campaign.clock')}: ${c.threatClock.value}/${c.threatClock.size}`, '');
  lines.push(`${'●'.repeat(c.threatClock.value)}${'○'.repeat(c.threatClock.size - c.threatClock.value)}`, '');
  lines.push(`## ${t('campaign.clues')}`, '');
  for (const cl of c.clues) {
    const where = cl.roomRef ? roomRefLabel(c, cl.roomRef, t) : t('campaign.clue.nowhere');
    lines.push(`- [${cl.found ? 'x' : ' '}] ${cl.card.text} (${where})`);
  }
  if (c.npcs.length) {
    lines.push('', `## ${t('campaign.npcs')}`, '', `| NPC | ${t('campaign.npc.status')} | ${t('campaign.npc.notes')} |`, '|---|---|---|');
    for (const n of c.npcs) lines.push(`| ${n.name} | ${n.status} | ${n.notes} |`);
  }
  c.arcs.forEach((arc, i) => {
    lines.push('', `## ${c.mode === 'short' ? t('campaign.arcMain') : `${t('campaign.arc', { n: i + 1 })}: ${t(`roleShort.${arc.role}`)}`}`, '');
    if (arc.summary) lines.push(arc.summary, '');
    for (const d of arc.dungeons) lines.push(dungeonMarkdown(d, data, t, 3));
  });
  if (c.log.length) {
    lines.push('', `## ${t('campaign.log')}`, '');
    for (const l of c.log) lines.push(`- ${l.at.slice(0, 16).replace('T', ' ')}: ${l.text}`);
  }
  return lines.join('\n') + '\n';
}

export function roomRefLabel(c: Campaign, ref: { dungeonId: string; roomId: string }, t: Translate): string {
  for (const arc of c.arcs) {
    const d = arc.dungeons.find((x) => x.id === ref.dungeonId);
    if (d) return `${d.name}, ${t('cards.room', { n: ROLE_NUMBER[ref.roomId as keyof typeof ROLE_NUMBER] })}`;
  }
  return '?';
}

export function toMarkdown(doc: Dungeon | Campaign, data: DataBundle, t: Translate): string {
  return doc.kind === 'dungeon' ? dungeonMarkdown(doc, data, t) + '\n' : campaignMarkdown(doc, data, t);
}
