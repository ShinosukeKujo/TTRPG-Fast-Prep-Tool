// Adapter D&D 5e: dịch mức độ trung lập ra ngân sách XP (SRD 5.2) và chọn quái SRD theo môi trường.
import { Rng } from '../rng';
import type { EncounterGroup, EncounterResult, SystemAdapter } from '../types';

interface Monster { name: string; vi: string; cr: string; env: string[] }
interface Rules {
  levelMax: number;
  difficultyMap: Record<string, 'low' | 'moderate' | 'high'>;
  deadlyMultiplier: number;
  maxCreatures: number;
  budgetPerCharacter: Record<string, Record<'low' | 'moderate' | 'high', number>>;
  crXp: Record<string, number>;
}
export interface Dnd5eData { rules: Rules; monsters: { monsters: Monster[] } }

export const dnd5e: SystemAdapter = {
  id: 'dnd5e',
  name: 'D&D 5e',
  levelMax: 20,
  encounter({ params, difficulty, role, seed, data }) {
    const { rules, monsters } = data as Dnd5eData;
    const level = Math.max(1, Math.min(rules.levelMax, params.level));
    const per = rules.budgetPerCharacter[String(level)];
    let budget = per[rules.difficultyMap[difficulty]] * params.players;
    if (difficulty === 'deadly') budget = Math.round(budget * rules.deadlyMultiplier);
    const rng = new Rng(seed);
    const xpOf = (m: Monster) => rules.crXp[m.cr] ?? 0;
    const env = params.environment;
    let pool = monsters.monsters.filter((m) => m.env.includes(env));
    if (pool.length < 4) pool = monsters.monsters;
    // Quái quá mạnh so với cấp nhóm thì bỏ (CR tối đa ≈ cấp + 3).
    pool = pool.filter((m) => crNum(m.cr) <= level + 3);

    const groups: EncounterGroup[] = [];
    let used = 0;
    let count = 0;
    const add = (m: Monster, n: number) => {
      const g = groups.find((x) => x.name === label(m));
      if (g) g.count += n; else groups.push({ count: n, name: label(m), cost: xpOf(m), detail: `CR ${m.cr}` });
      used += xpOf(m) * n;
      count += n;
    };

    // Trùm của phòng (khó / chết người, hoặc phòng cao trào).
    if (difficulty === 'hard' || difficulty === 'deadly' || role === 'climax') {
      const boss = pool.filter((m) => xpOf(m) <= budget * 0.65 && xpOf(m) >= budget * 0.3);
      const pick = boss.length ? rng.pick(boss) : largestUnder(pool, budget, xpOf);
      if (pick) add(pick, 1);
    }
    // Tay sai: chọn 1–2 loại rồi lấp đầy ngân sách.
    const minionTypes = rng.shuffle(pool.filter((m) => xpOf(m) <= Math.max(budget * 0.35, minXp(pool, xpOf)))).slice(0, 2);
    let guard = 0;
    while (minionTypes.length && count < rules.maxCreatures && guard++ < 50) {
      const fits = minionTypes.filter((m) => used + xpOf(m) <= budget);
      if (!fits.length) break;
      add(rng.pick(fits), 1);
    }
    if (groups.length === 0) {
      const pick = largestUnder(pool, budget, xpOf);
      if (pick) add(pick, 1);
    }
    const notes: EncounterResult['notes'] = [];
    if (difficulty === 'deadly') notes.push({ key: 'enc.dnd5e.deadly' });
    if (role === 'puzzle') notes.push({ key: 'enc.puzzleSocial' });
    return { unit: 'XP', budget, used, groups, notes };
  },
};

function label(m: Monster): string {
  return m.vi && m.vi !== m.name ? `${m.vi} (${m.name})` : m.name;
}

function crNum(cr: string): number {
  if (cr.includes('/')) {
    const [a, b] = cr.split('/').map(Number);
    return a / b;
  }
  return Number(cr);
}

function largestUnder(pool: Monster[], budget: number, xp: (m: Monster) => number): Monster | undefined {
  return pool.filter((m) => xp(m) <= budget).sort((a, b) => xp(b) - xp(a))[0];
}

function minXp(pool: Monster[], xp: (m: Monster) => number): number {
  return Math.min(...pool.map(xp));
}
