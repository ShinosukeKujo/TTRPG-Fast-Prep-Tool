import { useMemo, useState } from 'react';
import { allCards, cardWeight } from '../core/cards';
import { generateThemeCards } from '../core/gen';
import type { Card, Params, SlotKind } from '../core/types';
import { t } from '../i18n';
import { startDrag, useApp } from './ctx';
import { ThemeDot } from './DungeonBoard';
import { AddCardModal, SLOT_KINDS } from './Modals';

export function CardDrawer({ onPlace, onGenerated, params }: {
  onPlace(card: Card): void;
  onGenerated(cards: Card[]): void;
  params: Params;
}) {
  const { data, toast } = useApp();
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [room, setRoom] = useState(0);
  const [slot, setSlot] = useState<SlotKind | ''>('');
  const [limit, setLimit] = useState(60);
  const [adding, setAdding] = useState(false);
  const [genTheme, setGenTheme] = useState(params.mainTheme || data.themes[0]?.id || '');
  const [genRoom, setGenRoom] = useState(1);
  const [genCount, setGenCount] = useState(0);

  const cards = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allCards(data).filter((c) => {
      if (cardWeight(c, data) <= 0) return false;
      if (source === 'tables' && (c.theme || c.source === 'my')) return false;
      if (source === 'my' && c.source !== 'my') return false;
      if (source && source !== 'tables' && source !== 'my' && c.theme !== source) return false;
      if (room && c.room !== room) return false;
      if (slot && c.slot !== slot) return false;
      if (needle && !`${c.label ?? ''} ${c.text}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, q, source, room, slot]);

  const gen = () => {
    const out = generateThemeCards(data, genTheme, genRoom, 10, `${params.seed}|${genCount}`);
    setGenCount(genCount + 1);
    if (!out.length) return toast(t('drawer.gen.none'));
    onGenerated(out);
    toast(t('drawer.gen.done', { n: out.length }));
  };

  return (
    <aside className="drawer" aria-label={t('board.drawer')}>
      <h3>{t('board.drawer')}</h3>
      <input type="search" placeholder={t('drawer.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('drawer.search')} />
      <div className="row wrap">
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label={t('drawer.theme')}>
          <option value="">{t('drawer.allThemes')}</option>
          <option value="tables">{t('drawer.tablesOnly')}</option>
          <option value="my">{t('drawer.myCards')}</option>
          {data.themes.map((th) => <option key={th.id} value={th.id}>{th.icon} {th.name}</option>)}
        </select>
        <select value={room} onChange={(e) => setRoom(Number(e.target.value))} aria-label={t('drawer.room')}>
          <option value={0}>{t('drawer.allRooms')}</option>
          {[1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{t('cards.room', { n: r })}</option>)}
        </select>
        <select value={slot} onChange={(e) => setSlot(e.target.value as SlotKind | '')} aria-label={t('drawer.slot')}>
          <option value="">{t('drawer.allSlots')}</option>
          {SLOT_KINDS.map((k) => <option key={k} value={k}>{t(`slot.${k}`)}</option>)}
        </select>
      </div>
      <p className="muted small">{t('drawer.count', { n: cards.length })} · {t('drawer.dragHint')}</p>
      <div className="drawer-list">
        {cards.slice(0, limit).map((c) => (
          <div key={c.id} className="card mini" draggable onDragStart={(e) => startDrag(e, { type: 'drawer', card: c })}>
            <span className="tag">{c.slot ? t(`slot.${c.slot}`) : ''}{c.room ? ` · ${c.room}` : ''}</span>
            {c.label && <span className="label">{c.label}</span>}
            <span>{c.text}</span>
            {c.theme && <ThemeDot id={c.theme} />}
            <button className="icon place" title={t('action.moveTo')} aria-label={`${t('action.moveTo')} ${c.text}`} onClick={() => onPlace(c)}>⤴</button>
          </div>
        ))}
        {cards.length > limit && <button onClick={() => setLimit(limit + 60)}>{t('drawer.more')}</button>}
      </div>
      <div className="drawer-tools">
        <button onClick={() => setAdding(true)}>＋ {t('drawer.addCard')}</button>
        <fieldset>
          <legend>{t('drawer.gen')}</legend>
          <div className="row wrap">
            <select value={genTheme} onChange={(e) => setGenTheme(e.target.value)} aria-label={t('drawer.theme')}>
              {data.themes.map((th) => <option key={th.id} value={th.id}>{th.icon} {th.name}</option>)}
            </select>
            <select value={genRoom} onChange={(e) => setGenRoom(Number(e.target.value))} aria-label={t('drawer.room')}>
              {[1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{t('cards.room', { n: r })}</option>)}
            </select>
            <button onClick={gen}>✨ {t('drawer.gen')}</button>
          </div>
          <p className="muted small">{t('drawer.gen.hint')}</p>
        </fieldset>
      </div>
      {adding && <AddCardModal onClose={() => setAdding(false)} defaultRoom={room || 1} defaultSlot={slot || 'scene'} />}
    </aside>
  );
}
