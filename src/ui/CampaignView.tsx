import { useMemo, useState } from 'react';
import {
  addClue, addNextDungeon, allDungeons, moveDungeon, rollWorldEvent, setClock, updateClue, updateDungeonIn,
} from '../core/campaign';
import { campaignSlots, rerollSlot, ROLE_NUMBER, setSlotCard, toggleLock } from '../core/generate';
import type { Campaign, Slot } from '../core/types';
import { t } from '../i18n';
import { useApp } from './ctx';
import { DungeonBoard } from './DungeonBoard';
import { Draw3Modal, EditCardModal } from './Modals';

interface Props {
  campaign: Campaign;
  onChange(c: Campaign): void;
  playMode: boolean;
  openDungeonId: string | null;
  setOpenDungeonId(id: string | null): void;
}

export function CampaignView({ campaign: c, onChange, playMode, openDungeonId, setOpenDungeonId }: Props) {
  const { data } = useApp();
  const [dragDungeon, setDragDungeon] = useState<string | null>(null);
  const open = allDungeons(c).find((d) => d.id === openDungeonId);

  if (open) {
    return (
      <div>
        <div className="row between campaign-crumb">
          <button onClick={() => setOpenDungeonId(null)}>{t('campaign.back')}</button>
          <ThreatClock c={c} onChange={onChange} />
        </div>
        <DungeonBoard dungeon={open} onChange={(d) => onChange(updateDungeonIn(c, d))} playMode={playMode} />
      </div>
    );
  }

  return (
    <div className="campaign">
      <section className="panel">
        <label>{t('campaign.name')}
          <input className="title-input" value={c.name} onChange={(e) => onChange({ ...c, name: e.target.value })} />
        </label>
        <p className="muted small">{t(`mode.${c.mode}`)} · {t('board.seed')}: <code>{c.seed}</code></p>
      </section>

      <div className="campaign-grid">
        <section className="panel">
          <h3>{t('campaign.core')}</h3>
          {c.core.map((s) => <CampaignSlot key={s.id} slot={s} c={c} onChange={onChange} />)}
          {c.factions.length > 0 && <h3>{t('campaign.factions')}</h3>}
          {c.factions.map((s) => <CampaignSlot key={s.id} slot={s} c={c} onChange={onChange} />)}
        </section>

        <section className="panel">
          <h3>{t('campaign.clock')}</h3>
          <ThreatClock c={c} onChange={onChange} />
          {c.agenda.length > 0 && (
            <>
              <h3>{t('campaign.agenda')}</h3>
              <ol className="agenda">
                {c.agenda.map((s, i) => (
                  <li key={s.id} className={i === c.currentArc ? 'current' : ''}><CampaignSlot slot={s} c={c} onChange={onChange} /></li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="row between">
          <h3>{t('campaign.arcs')}</h3>
          <button className="primary" onClick={() => onChange(addNextDungeon(c, data))} title={t('campaign.next.hint')}>＋ {t('campaign.next')}</button>
        </div>
        <p className="muted small">{t('campaign.next.hint')}</p>
        <div className="arcs">
          {c.arcs.map((arc, ai) => (
            <div
              key={arc.id}
              className={`arc role-${arc.role} ${ai === c.currentArc ? 'current' : ''}`}
              onDragOver={(e) => { if (dragDungeon) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (dragDungeon) onChange(moveDungeon(c, dragDungeon, ai)); setDragDungeon(null); }}
            >
              <div className="row between">
                <h4>{c.mode === 'short' ? t('campaign.arcMain') : `${t('campaign.arc', { n: ai + 1 })}: ${t(`roleShort.${arc.role}`)}`}</h4>
                <span className="muted small">
                  {ai === c.currentArc && `${t('campaign.arcCurrent')} · `}{t('campaign.arcPlanned', { have: arc.dungeons.length, planned: arc.plannedDungeons })}
                </span>
              </div>
              <label className="small">{t('campaign.summary')}
                <textarea rows={4} value={arc.summary} onChange={(e) => {
                  const next = structuredClone(c); next.arcs[ai].summary = e.target.value; onChange(next);
                }} />
              </label>
              {arc.dungeons.length === 0 && <p className="muted small">{t('campaign.arcFuture')}</p>}
              <ul className="dungeon-list">
                {arc.dungeons.map((d) => (
                  <li key={d.id} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', d.id); setDragDungeon(d.id); }}>
                    <span className="grow"><strong>{d.name}</strong> <span className="muted small">{t('campaign.dungeonDone', { done: d.rooms.filter((r) => r.done).length })}</span></span>
                    {c.mode === 'long' && (
                      <select aria-label={t('campaign.moveDungeon')} value={ai} onChange={(e) => onChange(moveDungeon(c, d.id, Number(e.target.value)))}>
                        {c.arcs.map((_, i) => <option key={i} value={i}>{t('campaign.arc', { n: i + 1 })}</option>)}
                      </select>
                    )}
                    <button onClick={() => setOpenDungeonId(d.id)}>{t('campaign.openDungeon')}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <div className="campaign-grid">
        <Clues c={c} onChange={onChange} />
        <Npcs c={c} onChange={onChange} />
      </div>

      <section className="panel">
        <div className="row between">
          <h3>{t('campaign.log')}</h3>
          <button onClick={() => onChange(rollWorldEvent(c, data))}>🎲 {t('campaign.event')}</button>
        </div>
        <ul className="log">
          {[...c.log].reverse().map((l, i) => <li key={i}><span className="muted small">{new Date(l.at).toLocaleString('vi-VN')}</span> {l.text}</li>)}
        </ul>
      </section>
    </div>
  );
}

function ThreatClock({ c, onChange }: { c: Campaign; onChange(c: Campaign): void }) {
  const { size, value } = c.threatClock;
  return (
    <div className="clock" role="group" aria-label={t('campaign.clock')}>
      <button className="icon" aria-label="−" onClick={() => onChange(setClock(c, value - 1))}>−</button>
      {Array.from({ length: size }, (_, i) => (
        <button key={i} className={`tick ${i < value ? 'on' : ''}`} aria-label={`${i + 1}/${size}`} onClick={() => onChange(setClock(c, i + 1 === value ? i : i + 1))} />
      ))}
      <button className="icon" aria-label="+" onClick={() => onChange(setClock(c, value + 1))}>+</button>
      <strong>{value}/{size}</strong>
    </div>
  );
}

function CampaignSlot({ slot, c, onChange }: { slot: Slot; c: Campaign; onChange(c: Campaign): void }) {
  const { data } = useApp();
  const [modal, setModal] = useState<'edit' | 'draw' | null>(null);
  const exclude = useMemo(() => new Set(campaignSlots(c).filter((s) => s.card).map((s) => s.card!.id)), [c]);
  return (
    <div className={`slot ${slot.locked ? 'locked' : ''}`}>
      <div className="slot-head">
        <span className="slot-label">{t(`slot.${slot.kind}`)}</span>
        <span className="slot-actions">
          <button className="icon" title={t('action.reroll')} aria-label={t('action.reroll')} onClick={() => onChange(rerollSlot(c, data, slot.id))}>🎲</button>
          <button className="icon" title={t('action.draw3')} aria-label={t('action.draw3')} onClick={() => setModal('draw')}>🃏</button>
          <button className="icon" title={t('action.lock')} aria-label={t('action.lock')} aria-pressed={slot.locked} onClick={() => onChange(toggleLock(c, slot.id))}>{slot.locked ? '🔒' : '🔓'}</button>
          <button className="icon" title={t('action.edit')} aria-label={t('action.edit')} onClick={() => setModal('edit')}>✏️</button>
        </span>
      </div>
      <div className="card">{slot.card?.text ?? t('slot.empty')}</div>
      {modal === 'edit' && <EditCardModal slot={slot} onClose={() => setModal(null)} onSave={(card) => { onChange(setSlotCard(c, slot.id, card)); setModal(null); }} />}
      {modal === 'draw' && (
        <Draw3Modal slot={slot} params={c.params} seed={`${c.seed}|${c.rolls}`} exclude={exclude} onClose={() => setModal(null)}
          onPick={(card) => { onChange({ ...setSlotCard(c, slot.id, card), rolls: c.rolls + 1 }); setModal(null); }} />
      )}
    </div>
  );
}

function Clues({ c, onChange }: { c: Campaign; onChange(c: Campaign): void }) {
  const { data } = useApp();
  const rooms = allDungeons(c).flatMap((d) => d.rooms.map((r) => ({ key: `${d.id}::${r.id}`, label: `${d.name} · ${t('cards.room', { n: ROLE_NUMBER[r.role] })}` })));
  return (
    <section className="panel">
      <div className="row between">
        <h3>{t('campaign.clues')}</h3>
        <button onClick={() => onChange(addClue(c, data))}>＋ {t('campaign.clue.add')}</button>
      </div>
      <ul className="clues">
        {c.clues.map((cl) => (
          <li key={cl.id} className={cl.found ? 'found' : ''}>
            <label className="check">
              <input type="checkbox" checked={cl.found} onChange={(e) => onChange(updateClue(c, cl.id, { found: e.target.checked }))} />
              <span>{cl.card.text}</span>
            </label>
            <select
              aria-label={t('campaign.clue.where')}
              value={cl.roomRef ? `${cl.roomRef.dungeonId}::${cl.roomRef.roomId}` : ''}
              onChange={(e) => {
                const [dungeonId, roomId] = e.target.value.split('::');
                onChange(updateClue(c, cl.id, { roomRef: e.target.value ? { dungeonId, roomId } : null }));
              }}
            >
              <option value="">{t('campaign.clue.nowhere')}</option>
              {rooms.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Npcs({ c, onChange }: { c: Campaign; onChange(c: Campaign): void }) {
  const edit = (i: number, patch: Partial<Campaign['npcs'][number]>) => {
    const next = structuredClone(c);
    Object.assign(next.npcs[i], patch);
    onChange(next);
  };
  return (
    <section className="panel">
      <h3>{t('campaign.npcs')}</h3>
      <table className="npcs">
        <thead><tr><th>NPC</th><th>{t('campaign.npc.status')}</th><th>{t('campaign.npc.notes')}</th></tr></thead>
        <tbody>
          {c.npcs.map((n, i) => (
            <tr key={n.id}>
              <td>{n.name}</td>
              <td><input aria-label={t('campaign.npc.status')} value={n.status} onChange={(e) => edit(i, { status: e.target.value })} /></td>
              <td><input aria-label={t('campaign.npc.notes')} value={n.notes} onChange={(e) => edit(i, { notes: e.target.value })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
