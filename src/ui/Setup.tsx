import { useState } from 'react';
import { generateCampaign } from '../core/campaign';
import { DEFAULT_PARAMS, generateDungeon } from '../core/generate';
import { randomSeed, slugify } from '../core/rng';
import { ADAPTERS } from '../core/systems';
import type { Campaign, Dungeon, Params } from '../core/types';
import { t } from '../i18n';
import { api } from './api';
import { useApp } from './ctx';

export type Mode = 'oneshot' | 'short' | 'long';
const TONES = ['heroic', 'dark', 'comedy', 'horror'];
const ENVS = ['crypt', 'forest', 'city', 'sea', 'underdark', 'planar'];

export function Setup({ onGenerate }: { onGenerate(doc: Dungeon | Campaign): void }) {
  const { data, toast } = useApp();
  const [mode, setMode] = useState<Mode>('oneshot');
  const [p, setP] = useState<Params>({ ...DEFAULT_PARAMS });
  const [dungeons, setDungeons] = useState(4);
  const [batch, setBatch] = useState(5);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Params>) => setP({ ...p, ...patch });
  const levelMax = ADAPTERS.find((a) => a.id === p.system)?.levelMax ?? 20;

  const build = (params: Params, m: Mode): Dungeon | Campaign => {
    const withSeed = { ...params, seed: params.seed.trim() || randomSeed() };
    if (m === 'oneshot') {
      const d = generateDungeon(data, withSeed);
      if (withSeed.freeTheme) d.name = withSeed.freeTheme.charAt(0).toUpperCase() + withSeed.freeTheme.slice(1);
      return d;
    }
    return generateCampaign(data, withSeed, m, { dungeons });
  };

  const toggleSub = (id: string) => {
    const has = p.subThemes.includes(id);
    if (has) set({ subThemes: p.subThemes.filter((x) => x !== id) });
    else if (p.subThemes.length < 2 && id !== p.mainTheme) set({ subThemes: [...p.subThemes, id] });
  };

  const runBatch = async () => {
    setBusy(true);
    try {
      const folder = `batch-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
      const base = p.seed.trim() || randomSeed();
      for (let i = 1; i <= batch; i++) {
        const d = generateDungeon(data, { ...p, seed: `${base}-${i}` });
        await api.putSave(`${folder}/${String(i).padStart(2, '0')}-${slugify(d.name)}`, d);
      }
      toast(t('setup.batch.done', { n: batch, folder }));
    } catch (e) {
      toast(t('common.saveFail', { error: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="setup">
      <section>
        <h2>{t('setup.step1')}</h2>
        <div className="mode-cards">
          {(['oneshot', 'short', 'long'] as Mode[]).map((m) => (
            <button key={m} className={`mode-card ${mode === m ? 'active' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
              <strong>{t(`mode.${m}`)}</strong>
              <span>{t(`mode.${m}.desc`)}</span>
              <span className="muted small">{t(`mode.${m}.time`)}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button className="primary big" onClick={() => onGenerate(build({ ...DEFAULT_PARAMS }, mode))}>⚡ {t('setup.quick')}</button>
          <span className="muted small">{t('setup.quick.hint')}</span>
        </div>
      </section>

      <section>
        <h2>{t('setup.step2')}</h2>
        <div className="form-grid">
          <label>{t('setup.system')}
            <select value={p.system} onChange={(e) => set({ system: e.target.value })}>
              {ADAPTERS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="none">{t('system.none')}</option>
            </select>
          </label>
          <label>{t('setup.level')} ({p.level})
            <input type="range" min={1} max={levelMax} value={Math.min(p.level, levelMax)} onChange={(e) => set({ level: Number(e.target.value) })} />
          </label>
          <label>{t('setup.players')} ({p.players})
            <input type="range" min={2} max={7} value={p.players} onChange={(e) => set({ players: Number(e.target.value) })} />
          </label>
          <label>{t('setup.tone')}
            <select value={p.tone} onChange={(e) => set({ tone: e.target.value })}>
              {TONES.map((x) => <option key={x} value={x}>{t(`tone.${x}`)}</option>)}
            </select>
          </label>
          <label>{t('setup.environment')}
            <select value={p.environment} onChange={(e) => set({ environment: e.target.value })}>
              {ENVS.map((x) => <option key={x} value={x}>{t(`env.${x}`)}</option>)}
            </select>
          </label>
          <label>{t('setup.mainTheme')}
            <select value={p.mainTheme} onChange={(e) => set({ mainTheme: e.target.value, subThemes: p.subThemes.filter((x) => x !== e.target.value) })}>
              <option value="">{t('setup.allThemes')}</option>
              {data.themes.map((th) => <option key={th.id} value={th.id}>{th.icon} {th.name}</option>)}
            </select>
          </label>
          {mode === 'short' && (
            <label>{t('setup.dungeons')} ({dungeons})
              <input type="range" min={3} max={5} value={dungeons} onChange={(e) => setDungeons(Number(e.target.value))} />
            </label>
          )}
          <label>{t('setup.seed')}
            <input value={p.seed} onChange={(e) => set({ seed: e.target.value })} />
          </label>
        </div>
        {p.mainTheme && (
          <fieldset className="chips">
            <legend>{t('setup.subThemes')}</legend>
            {data.themes.filter((th) => th.id !== p.mainTheme).map((th) => (
              <label key={th.id} className={`chip ${p.subThemes.includes(th.id) ? 'on' : ''}`}>
                <input type="checkbox" checked={p.subThemes.includes(th.id)} onChange={() => toggleSub(th.id)} /> {th.icon} {th.name}
              </label>
            ))}
          </fieldset>
        )}
        <label>{t('setup.freeTheme')}
          <input placeholder={t('setup.freeTheme.ph')} value={p.freeTheme} onChange={(e) => set({ freeTheme: e.target.value })} />
        </label>
        <div className="row">
          <button className="primary big" onClick={() => onGenerate(build(p, mode))}>🎲 {t('setup.generate')}</button>
        </div>
      </section>

      <section>
        <h2>{t('setup.batch')}</h2>
        <div className="row">
          <label>{t('setup.batch.count')} ({batch})
            <input type="range" min={5} max={20} value={batch} onChange={(e) => setBatch(Number(e.target.value))} />
          </label>
          <button disabled={busy} onClick={runBatch}>📦 {t('setup.batch.run')}</button>
        </div>
      </section>
    </div>
  );
}
