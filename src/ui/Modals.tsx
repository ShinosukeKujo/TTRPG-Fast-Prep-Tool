import { useEffect, useMemo, useRef, useState } from 'react';
import { cardId, drawCards } from '../core/cards';
import { roomNumberOfSlot } from '../core/generate';
import { Rng } from '../core/rng';
import type { Card, Params, Slot, SlotKind } from '../core/types';
import { t } from '../i18n';
import { useApp } from './ctx';

export function Modal({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon" onClick={onClose} aria-label={t('action.close')}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EditCardModal({ slot, onSave, onClose }: { slot: Slot; onSave(card: Card): void; onClose(): void }) {
  const { addMyCards } = useApp();
  const [text, setText] = useState(slot.card?.text ?? '');
  const [label, setLabel] = useState(slot.card?.label ?? '');
  const build = (): Card => ({
    ...(slot.card ?? { tags: [], slot: slot.kind }),
    id: cardId('manual', `${label}|${text}`),
    text: text.trim(),
    label: label.trim() || undefined,
    slot: slot.card?.slot ?? slot.kind,
    room: roomNumberOfSlot(slot.id),
    source: 'manual',
    tags: slot.card?.tags ?? [],
  });
  return (
    <Modal title={`${t('card.edit')}: ${t(`slot.${slot.kind}`)}`} onClose={onClose}>
      <label>{t('card.label')}<input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      <label>{t('card.text')}<textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="row end">
        <button onClick={onClose}>{t('action.cancel')}</button>
        <button disabled={!text.trim()} onClick={() => { const c = build(); addMyCards([{ ...c, id: cardId('my', c.text), source: 'my' }]); onSave(c); }}>
          {t('action.saveCard')}
        </button>
        <button className="primary" disabled={!text.trim()} onClick={() => onSave(build())}>{t('action.save')}</button>
      </div>
    </Modal>
  );
}

export function Draw3Modal({ slot, params, seed, exclude, onPick, onClose }: {
  slot: Slot; params: Params; seed: string; exclude: Set<string>; onPick(card: Card): void; onClose(): void;
}) {
  const { data } = useApp();
  const [n, setN] = useState(0);
  const cards = useMemo(
    () => drawCards(data, params, slot.kind, roomNumberOfSlot(slot.id), new Rng(`${seed}|draw|${slot.id}|${n}`), 3, exclude),
    [data, params, slot, seed, n, exclude],
  );
  return (
    <Modal title={t('draw.title', { slot: t(`slot.${slot.kind}`) })} onClose={onClose}>
      {cards.length === 0 && <p>{t('draw.none')}</p>}
      <div className="draw3">
        {cards.map((c) => (
          <button key={c.id} className="card choice" onClick={() => onPick(c)}>
            {c.label && <span className="label">{c.label}</span>}
            <span>{c.text}</span>
          </button>
        ))}
      </div>
      <div className="row end">
        <button onClick={() => setN(n + 1)}>🎲 {t('draw.again')}</button>
      </div>
    </Modal>
  );
}

export interface MoveTarget { key: string; label: string; group: string }

export function MoveToModal({ targets, onPick, onClose }: { targets: MoveTarget[]; onPick(key: string): void; onClose(): void }) {
  const groups = [...new Set(targets.map((x) => x.group))];
  return (
    <Modal title={t('move.title')} onClose={onClose}>
      <div className="move-list">
        {groups.map((g) => (
          <fieldset key={g}>
            <legend>{g}</legend>
            {targets.filter((x) => x.group === g).map((x) => (
              <button key={x.key} onClick={() => onPick(x.key)}>{x.label}</button>
            ))}
          </fieldset>
        ))}
      </div>
    </Modal>
  );
}

const SLOT_KINDS: SlotKind[] = ['hook', 'villain', 'villainGoal', 'look', 'npc', 'guardian', 'obstacle', 'challenge', 'trick', 'cost',
  'confrontation', 'terrain', 'reward', 'twist', 'scene', 'lieutenant', 'clue', 'faction', 'worldEvent', 'agenda'];

export function AddCardModal({ onClose, defaultSlot = 'scene', defaultRoom = 1, themeId }: {
  onClose(): void; defaultSlot?: SlotKind; defaultRoom?: number; themeId?: string;
}) {
  const { addMyCards, toast } = useApp();
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [slot, setSlot] = useState<SlotKind>(defaultSlot);
  const [room, setRoom] = useState(defaultRoom);
  const [tags, setTags] = useState('');
  const save = () => {
    const card: Card = {
      id: cardId('my', text.trim()),
      text: text.trim(),
      label: label.trim() || undefined,
      slot,
      room: slot === 'scene' ? room : undefined,
      tags: tags.split(',').map((s) => s.trim()).filter(Boolean),
      theme: themeId,
      source: 'my',
      lang: 'vi',
    };
    addMyCards([card]);
    toast(t('card.added'));
    onClose();
  };
  return (
    <Modal title={t('drawer.addCard')} onClose={onClose}>
      <label>{t('card.text')}<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <label>{t('card.label')}<input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      <div className="row">
        <label>{t('card.slot')}
          <select value={slot} onChange={(e) => setSlot(e.target.value as SlotKind)}>
            {SLOT_KINDS.map((k) => <option key={k} value={k}>{t(`slot.${k}`)}</option>)}
          </select>
        </label>
        {slot === 'scene' && (
          <label>{t('card.room')}
            <select value={room} onChange={(e) => setRoom(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        )}
      </div>
      <label>{t('card.tags')}<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
      <div className="row end">
        <button onClick={onClose}>{t('action.cancel')}</button>
        <button className="primary" disabled={!text.trim()} onClick={save}>{t('action.save')}</button>
      </div>
    </Modal>
  );
}

export { SLOT_KINDS };
