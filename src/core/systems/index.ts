// Danh sách adapter hệ luật. Thêm hệ mới: viết adapter + thư mục data/systems/<id>/.
import type { DataBundle, Dungeon, EncounterResult, Room, SystemAdapter } from '../types';
import { daggerheart } from './daggerheart';
import { dnd5e } from './dnd5e';

export const ADAPTERS: SystemAdapter[] = [dnd5e, daggerheart];

export function getAdapter(id: string): SystemAdapter | undefined {
  return ADAPTERS.find((a) => a.id === id);
}

/** Đội hình đối thủ của một phòng; null nếu phòng không có giao tranh hoặc hệ không có adapter. */
export function roomEncounter(d: Dungeon, room: Room, data: DataBundle): EncounterResult | null {
  if (!room.difficulty) return null;
  const adapter = getAdapter(d.params.system);
  const sysData = data.systems[d.params.system];
  if (!adapter || !sysData) return null;
  return adapter.encounter({
    params: d.params,
    difficulty: room.difficulty,
    role: room.role,
    seed: `${d.seed}|enc|${room.id}|${room.encounterRoll}`,
    data: sysData,
  });
}
