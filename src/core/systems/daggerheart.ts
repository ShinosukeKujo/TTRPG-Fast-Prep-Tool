// Adapter Daggerheart: Battle Points = 3 × số PC + 2, chỉnh theo mức độ; gợi ý thành phần theo loại adversary.
import { Rng } from '../rng';
import type { Difficulty, EncounterGroup, I18nNote, SystemAdapter } from '../types';

interface Rules {
  levelMax: number;
  tiers: { tier: number; min: number; max: number }[];
  base: { perPc: number; flat: number };
  adjust: Record<Difficulty, number>;
  costs: Record<string, number>;
  mix: Record<Difficulty, { anchor: string[]; fill: string[] }>;
  puzzleFill: string[];
}
export interface DaggerheartData { rules: Rules }

export const daggerheart: SystemAdapter = {
  id: 'daggerheart',
  name: 'Daggerheart',
  levelMax: 10,
  encounter({ params, difficulty, role, seed, data }) {
    const { rules } = data as DaggerheartData;
    const level = Math.max(1, Math.min(rules.levelMax, params.level));
    const tier = rules.tiers.find((t) => level >= t.min && level <= t.max)?.tier ?? 1;
    const budget = rules.base.perPc * params.players + rules.base.flat + (rules.adjust[difficulty] ?? 0);
    const rng = new Rng(seed);
    const mix = rules.mix[difficulty];
    const groups: EncounterGroup[] = [];
    let used = 0;
    const add = (type: string) => {
      const cost = rules.costs[type] ?? 2;
      if (used + cost > budget) return false;
      const g = groups.find((x) => x.name === type);
      if (g) g.count += 1; else groups.push({ count: 1, name: type, cost, detail: type === 'Minion' ? 'minion' : undefined });
      used += cost;
      return true;
    };
    if (mix.anchor.length) add(rng.pick(mix.anchor));
    const fill = role === 'puzzle' ? rules.puzzleFill : mix.fill;
    let guard = 0;
    while (guard++ < 40) {
      const options = fill.filter((f) => used + (rules.costs[f] ?? 2) <= budget);
      if (!options.length) break;
      add(rng.pick(options));
    }
    const notes: I18nNote[] = [{ key: 'enc.dh.tier', vars: { tier } }];
    if (groups.some((g) => g.name === 'Minion')) notes.push({ key: 'enc.dh.minion', vars: { players: params.players } });
    if (difficulty === 'deadly') notes.push({ key: 'enc.dh.deadly' });
    if (role === 'climax') notes.push({ key: 'enc.dh.environment' });
    return { unit: 'BP', budget, used, tier: `tier ${tier}`, groups, notes };
  },
};
