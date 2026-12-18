import { useMemo, useState } from 'react';
import { cardId } from '../core/cards';
import { describeRoom, dungeonSlots, rerollAll, rerollSlot, setSlotCard, swapRooms, toggleLock, updateRoom } from '../core/generate';
import { encounterLines } from '../core/export';
import { moveCard, removeFromBench, type Location } from '../core/ops';
import { getAdapter, roomEncounter } from '../core/systems';
import type { Card, Difficulty, Dungeon, Room, Slot } from '../core/types';
import { DIFFICULTIES } from '../core/types';
import { t } from '../i18n';
import { CardDrawer } from './CardDrawer';
import { drag, startDrag, useApp } from './ctx';
import { Draw3Modal, EditCardModal, MoveToModal, type MoveTarget } from './Modals';

interface BoardProps {
  dungeon: Dungeon;
  onChange(d: Dungeon): void;
  playMode: boolean;
}

export function moveTargets(d: Dungeon): MoveTarget[] {
  const out: MoveTarget[] = d.common.map((s, i) => ({ key: `slot:${s.id}`, label: `${t(`slot.${s.kind}`)}${s.kind === 'npc' ? ` ${i - 3}` : ''}`, group: t('move.common') }));
  for (const r of d.rooms) for (const s of r.slots) out.push({ key: `slot:${s.id}`, label: t(`slot.${s.kind}`), group: t(`role.${r.role}`) });
  out.push({ key: 'bench', label: t('board.moveTarget.bench'), group: t('board.bench') });
  return out;
}

function targetToLocation(key: string): Location {
  return key === 'bench' ? { type: 'bench', index: 0 } : { type: 'slot', slotId: key.slice(5) };
}

export function DungeonBoard({ dungeon: d, onChange, playMode }: BoardProps) {
  const { data, toast } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(() => window.innerWidth > 900);
  const [moving, setMoving] = useState<Location | null>(null);
  const [roomDrag, setRoomDrag] = useState<number | null>(null);

  const dropOn = (to: Location) => {
    if (!drag.from) return;
    onChange(moveCard(d, drag.from, to));
    drag.from = null;
  };

  const swap = (i: number, j: number) => {
    const next = swapRooms(d, i, j);
    if (next === d) toast(t('board.orderBlocked')); else onChange(next);
  };

  return (
    <div className={`board ${drawerOpen ? 'with-drawer' : ''}`}>
      <div className="board-main">
        <div className="board-bar">
          <label className="grow">{t('board.rename')}
            <input className="title-input" value={d.name} onChange={(e) => onChange({ ...d, name: e.target.value })} />
          </label>
          <span className="muted">{t('board.seed')}: <code>{d.seed}</code></span>
          <button onClick={() => onChange(rerollAll(d, data))}>🎲 {t('action.rerollAll')}</button>
          <button onClick={() => setDrawerOpen(!drawerOpen)} aria-pressed={drawerOpen}>🗂 {t('board.drawer')}</button>
        </div>

        <section className="common">
          <h3>{t('board.common')}</h3>
          <div className="slot-grid">
            {d.common.map((s) => <SlotView key={s.id} slot={s} d={d} onChange={onChange} onMove={setMoving} onDrop={dropOn} />)}
          </div>
        </section>

        <p className="muted small">{t('board.swapHint')} <button className="link" onClick={() => swap(1, 2)}>⇅ {t('board.swap23')}</button></p>
        <div className="rooms">
          {d.rooms.map((room, i) => (
            <RoomCard
              key={room.id}
              index={i}
              room={room}
              d={d}
              playMode={playMode}
              onChange={onChange}
              onMove={setMoving}
              onDrop={dropOn}
              onHeaderDragStart={() => setRoomDrag(i)}
              onHeaderDrop={() => { if (roomDrag !== null) swap(roomDrag, i); setRoomDrag(null); }}
            />
          ))}
        </div>

        <Bench d={d} onChange={onChange} onMove={setMoving} onDrop={dropOn} />
      </div>

      {drawerOpen && (
        <CardDrawer
          onPlace={(card) => setMoving({ type: 'drawer', card })}
          onGenerated={(cards) => onChange({ ...d, bench: [...d.bench, ...cards] })}
          params={d.params}
        />
      )}

      {moving && (
        <MoveToModal
          targets={moveTargets(d)}
          onClose={() => setMoving(null)}
          onPick={(key) => { onChange(moveCard(d, moving, targetToLocation(key))); setMoving(null); }}
        />
      )}
    </div>
  );
}

interface SlotProps {
  slot: Slot;
  d: Dungeon;
  onChange(d: Dungeon): void;
  onMove(from: Location): void;
  onDrop(to: Location): void;
}

export function SlotView({ slot, d, onChange, onMove, onDrop }: SlotProps) {
  const { data, savePrefs } = useApp();
  const [modal, setModal] = useState<'edit' | 'draw' | null>(null);
  const [over, setOver] = useState(false);
  const card = slot.card;
  const fav = card ? data.prefs.favorites.includes(card.id) : false;
  const exclude = useMemo(() => new Set(dungeonSlots(d).filter((s) => s.card).map((s) => s.card!.id)), [d]);
  const toggleFav = () => {
    if (!card) return;
    const favorites = fav ? data.prefs.favorites.filter((x) => x !== card.id) : [...data.prefs.favorites, card.id];
    savePrefs({ ...data.prefs, favorites });
  };
  const hide = () => {
    if (!card) return;
    savePrefs({ ...data.prefs, hidden: [...new Set([...data.prefs.hidden, card.id])] });
    onChange(rerollSlot(d, { ...data, prefs: { ...data.prefs, hidden: [...data.prefs.hidden, card.id] } }, slot.id));
  };
  return (
    <div
      className={`slot ${slot.locked ? 'locked' : ''} ${over ? 'over' : ''}`}
      onDragOver={(e) => { if (!slot.locked) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onDrop({ type: 'slot', slotId: slot.id }); }}
    >
      <div className="slot-head">
        <span className="slot-label">{t(`slot.${slot.kind}`)}</span>
        <span className="slot-actions">
          <button className="icon" title={t('action.reroll')} aria-label={t('action.reroll')} onClick={() => onChange(rerollSlot(d, data, slot.id))}>🎲</button>
          <button className="icon" title={t('action.draw3')} aria-label={t('action.draw3')} onClick={() => setModal('draw')}>🃏</button>
          <button className="icon" title={slot.locked ? t('action.unlock') : t('action.lock')} aria-label={slot.locked ? t('action.unlock') : t('action.lock')} aria-pressed={slot.locked} onClick={() => onChange(toggleLock(d, slot.id))}>{slot.locked ? '🔒' : '🔓'}</button>
          <button className="icon" title={t('action.edit')} aria-label={t('action.edit')} onClick={() => setModal('edit')}>✏️</button>
          {card && <button className="icon" title={t('action.moveTo')} aria-label={t('action.moveTo')} onClick={() => onMove({ type: 'slot', slotId: slot.id })}>⤴</button>}
          {card && <button className="icon" title={fav ? t('action.unfavorite') : t('action.favorite')} aria-label={t('action.favorite')} aria-pressed={fav} onClick={toggleFav}>{fav ? '★' : '☆'}</button>}
          {card && <button className="icon" title={t('action.hide')} aria-label={t('action.hide')} onClick={hide}>🚫</button>}
        </span>
      </div>
      {card ? (
        <div className="card" draggable={!slot.locked} onDragStart={(e) => startDrag(e, { type: 'slot', slotId: slot.id })}>
          {card.label && <span className="label">{card.label}</span>}
          <span>{card.text}</span>
          {card.theme && <ThemeDot id={card.theme} />}
        </div>
      ) : (
        <div className="card empty">{t('slot.empty')}</div>
      )}
      {modal === 'edit' && <EditCardModal slot={slot} onClose={() => setModal(null)} onSave={(c) => { onChange(setSlotCard(d, slot.id, c)); setModal(null); }} />}
      {modal === 'draw' && (
        <Draw3Modal
          slot={slot}
          params={d.params}
          seed={`${d.seed}|${d.rolls}`}
          exclude={exclude}
          onClose={() => setModal(null)}
          onPick={(c) => { onChange({ ...setSlotCard(d, slot.id, c), rolls: d.rolls + 1 }); setModal(null); }}
        />
      )}
    </div>
  );
}

export function ThemeDot({ id }: { id: string }) {
  const { data } = useApp();
  const th = data.themes.find((x) => x.id === id);
  if (!th) return null;
  return <span className="theme-dot" style={{ background: th.color }} title={th.name}>{th.icon}</span>;
}

interface RoomProps {
  index: number;
  room: Room;
  d: Dungeon;
  playMode: boolean;
  onChange(d: Dungeon): void;
  onMove(from: Location): void;
  onDrop(to: Location): void;
  onHeaderDragStart(): void;
  onHeaderDrop(): void;
}

function RoomCard({ index, room, d, playMode, onChange, onMove, onDrop, onHeaderDragStart, onHeaderDrop }: RoomProps) {
  const { data } = useApp();
  const enc = roomEncounter(d, room, data);
  const desc = describeRoom(d, room, data);
  const set = (patch: Partial<Room>) => onChange(updateRoom(d, room.id, patch));
  const swappable = index === 1 || index === 2;
  const sysName = getAdapter(d.params.system)?.name ?? d.params.system;
  return (
    <article className={`room role-${room.role} ${room.done ? 'done' : ''}`}>
      <header
        draggable={swappable}
        onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'room'); onHeaderDragStart(); }}
        onDragOver={(e) => { if (swappable) e.preventDefault(); }}
        onDrop={(e) => { e.preventDefault(); onHeaderDrop(); }}
        className={swappable ? 'swappable' : ''}
      >
        <h3>{t(`role.${room.role}`)}</h3>
        <span className="muted small">{t(`role.time.${room.role}`)}</span>
      </header>
      {playMode && (
        <div className="play-row">
          <label className="check"><input type="checkbox" checked={room.done} onChange={(e) => set({ done: e.target.checked })} /> {t('board.done')}</label>
          <label>{t('board.outcome')}
            <select value={room.outcome ?? ''} onChange={(e) => set({ outcome: (e.target.value || null) as Room['outcome'] })}>
              <option value="">{t('board.outcome.none')}</option>
              <option value="success">{t('board.outcome.success')}</option>
              <option value="fail">{t('board.outcome.fail')}</option>
            </select>
          </label>
        </div>
      )}
      <div className="room-slots">
        {room.slots.map((s) => <SlotView key={s.id} slot={s} d={d} onChange={onChange} onMove={onMove} onDrop={onDrop} />)}
      </div>
      {desc && <p className="desc"><span className="muted small">{t('board.description')}</span><br />{desc}</p>}
      <div className="encounter">
        <label>{t('board.difficulty')}
          <select value={room.difficulty ?? ''} onChange={(e) => set({ difficulty: (e.target.value || null) as Difficulty | null })}>
            <option value="">{t('board.noCombat')}</option>
            {DIFFICULTIES.map((x) => <option key={x} value={x}>{t(`diff.${x}`)}</option>)}
          </select>
        </label>
        {enc && (
          <div className="enc-box">
            <div className="row between">
              <strong>{t('enc.title', { system: sysName })}{enc.tier ? ` · ${enc.tier}` : ''}</strong>
              <button className="small" onClick={() => set({ encounterRoll: room.encounterRoll + 1 })}>🎲 {t('board.reroll.encounter')}</button>
            </div>
            <ul>{encounterLines(enc, t).map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        {room.difficulty && !enc && <p className="muted small">{t('enc.noAdapter', { difficulty: t(`diff.${room.difficulty}`) })}</p>}
      </div>
      <label className="notes">{t('board.notes')}
        <textarea rows={2} value={room.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
    </article>
  );
}

function Bench({ d, onChange, onMove, onDrop }: { d: Dungeon; onChange(d: Dungeon): void; onMove(from: Location): void; onDrop(to: Location): void }) {
  const { addMyCards, toast } = useApp();
  const [over, setOver] = useState(false);
  const keep = (c: Card) => {
    addMyCards([{ ...c, id: cardId('my', c.text), source: 'my' }]);
    toast(t('card.added'));
  };
  return (
    <section
      className={`bench ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onDrop({ type: 'bench', index: d.bench.length }); }}
    >
      <h3>{t('board.bench')}</h3>
      <p className="muted small">{t('board.bench.hint')}</p>
      {d.bench.length === 0 && <p className="muted">{t('board.bench.empty')}</p>}
      <div className="bench-cards">
        {d.bench.map((c, i) => (
          <div key={`${c.id}-${i}`} className="card" draggable onDragStart={(e) => startDrag(e, { type: 'bench', index: i })}>
            {c.label && <span className="label">{c.label}</span>}
            <span>{c.text}</span>
            {c.theme && <ThemeDot id={c.theme} />}
            <span className="card-actions">
              <button className="icon" title={t('action.moveTo')} aria-label={t('action.moveTo')} onClick={() => onMove({ type: 'bench', index: i })}>⤴</button>
              <button className="icon" title={t('action.saveCard')} aria-label={t('action.saveCard')} onClick={() => keep(c)}>💾</button>
              <button className="icon" title={t('action.delete')} aria-label={t('action.delete')} onClick={() => onChange(removeFromBench(d, i))}>🗑</button>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
