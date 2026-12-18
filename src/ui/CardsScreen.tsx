import { useState } from 'react';
import { allCards, cardWeight, themeCards } from '../core/cards';
import { slugify } from '../core/rng';
import type { Card, RandomTable, ThemePack } from '../core/types';
import { t } from '../i18n';
import { api } from './api';
import { useApp } from './ctx';
import { downloadText } from './download';
import { AddCardModal } from './Modals';

/** Quản lý chủ đề, Thẻ của tôi, thẻ ẩn, trọng số, bảng random. */
export function CardsScreen({ reload }: { reload(): void }) {
  const { data, savePrefs, toast } = useApp();
  const [selected, setSelected] = useState(data.themes[0]?.id ?? '');
  const [adding, setAdding] = useState<null | 'my'>(null);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#7a5c3e');
  const [newIcon, setNewIcon] = useState('🎲');
  const [themeText, setThemeText] = useState('');
  const [themeRoom, setThemeRoom] = useState(1);
  const [tableId, setTableId] = useState(data.tables[0]?.id ?? '');
  const [rowText, setRowText] = useState('');
  const theme = data.themes.find((x) => x.id === selected);
  const hiddenCards = allCards(data).filter((c) => data.prefs.hidden.includes(c.id));

  const saveTheme = async (th: ThemePack) => {
    await api.putTheme(th);
    toast(t('cards.saved', { name: th.name }));
    reload();
  };
  const createTheme = async () => {
    const id = slugify(newName);
    if (!newName.trim() || data.themes.some((x) => x.id === id)) return;
    await saveTheme({ id, name: newName.trim(), color: newColor, icon: newIcon, lang: 'vi', cards: [], words: {} });
    setSelected(id);
    setNewName('');
  };
  const addToTheme = async () => {
    if (!theme || !themeText.trim()) return;
    await saveTheme({ ...theme, cards: [...theme.cards, { text: themeText.trim(), room: themeRoom }] });
    setThemeText('');
  };
  const copyToTheme = async (card: Card, themeId: string) => {
    const th = data.themes.find((x) => x.id === themeId);
    if (!th) return;
    await saveTheme({ ...th, cards: [...th.cards, { text: card.text, room: card.room ?? 1 }] });
  };
  const importTheme = async (file: File) => {
    try {
      const th = JSON.parse(await file.text()) as ThemePack;
      if (!th.id || !th.name || !Array.isArray(th.cards)) throw new Error();
      await saveTheme(th);
    } catch {
      toast(t('library.importFail'));
    }
  };
  const addRow = async () => {
    const tb = data.tables.find((x) => x.id === tableId);
    if (!tb || !rowText.trim()) return;
    const next: RandomTable = { ...tb, entries: [...tb.entries, { text: rowText.trim() }] };
    next.die = `d${next.entries.length}`;
    await api.putTable(next);
    toast(t('cards.rowAdded', { name: tb.name }));
    setRowText('');
    reload();
  };
  const setWeight = (id: string, w: number) => savePrefs({ ...data.prefs, weights: { ...data.prefs.weights, [id]: w } });

  return (
    <div className="cards-screen">
      <h2>{t('cards.title')}</h2>
      <section className="panel">
        <label>{t('cards.themeMix', { pct: Math.round(data.prefs.themeMix * 100) })}
          <input type="range" min={50} max={100} step={5} value={Math.round(data.prefs.themeMix * 100)} onChange={(e) => savePrefs({ ...data.prefs, themeMix: Number(e.target.value) / 100 })} />
        </label>
      </section>

      <div className="theme-tabs" role="tablist">
        {data.themes.map((th) => (
          <button key={th.id} role="tab" aria-selected={th.id === selected} className={th.id === selected ? 'active' : ''} style={{ borderColor: th.color }} onClick={() => setSelected(th.id)}>
            {th.icon} {th.name} <span className="muted small">({th.cards.length})</span>
          </button>
        ))}
        <label className="button">
          📥 {t('cards.importTheme')}
          <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importTheme(f); e.target.value = ''; }} />
        </label>
      </div>

      {theme && (
        <section className="panel">
          <div className="row between">
            <h3 style={{ color: theme.color }}>{theme.icon} {theme.name}</h3>
            <button onClick={() => downloadText(`chu-de_${theme.id}.json`, JSON.stringify(theme, null, 2), 'application/json')}>📤 {t('cards.exportTheme')}</button>
          </div>
          {[1, 2, 3, 4, 5].map((room) => (
            <div key={room}>
              <h4>{t('cards.room', { n: room })}</h4>
              <ul className="card-rows">
                {themeCards(theme).filter((c) => c.room === room).map((c) => (
                  <CardRow key={c.id} card={c} weight={cardWeight(c, data)} onWeight={(w) => setWeight(c.id, w)} />
                ))}
              </ul>
            </div>
          ))}
          <div className="row wrap">
            <input className="grow" placeholder={t('card.text')} value={themeText} onChange={(e) => setThemeText(e.target.value)} aria-label={t('card.text')} />
            <select value={themeRoom} onChange={(e) => setThemeRoom(Number(e.target.value))} aria-label={t('card.room')}>
              {[1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{t('cards.room', { n: r })}</option>)}
            </select>
            <button onClick={() => void addToTheme()}>＋ {t('cards.addToTheme')}</button>
          </div>
        </section>
      )}

      <section className="panel">
        <h3>{t('cards.newTheme')}</h3>
        <div className="row wrap">
          <input className="grow" placeholder={t('cards.themeName')} value={newName} onChange={(e) => setNewName(e.target.value)} aria-label={t('cards.themeName')} />
          <label>{t('cards.themeColor')} <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} /></label>
          <label>{t('cards.themeIcon')} <input size={3} value={newIcon} onChange={(e) => setNewIcon(e.target.value)} /></label>
          <button className="primary" onClick={() => void createTheme()}>＋ {t('cards.newTheme')}</button>
        </div>
      </section>

      <section className="panel">
        <div className="row between">
          <h3>{t('cards.myCards', { n: data.myCards.length })}</h3>
          <button onClick={() => setAdding('my')}>＋ {t('drawer.addCard')}</button>
        </div>
        <ul className="card-rows">
          {data.myCards.map((c) => (
            <li key={c.id}>
              <span className="grow">{c.text} <span className="muted small">· {c.slot ? t(`slot.${c.slot}`) : ''}</span></span>
              <select aria-label={t('cards.copyTo')} value="" onChange={(e) => e.target.value && void copyToTheme(c, e.target.value)}>
                <option value="">{t('cards.copyTo')}</option>
                {data.themes.map((th) => <option key={th.id} value={th.id}>{th.name}</option>)}
              </select>
              <button onClick={() => { void api.putMyCards(data.myCards.filter((x) => x.id !== c.id)).then(reload); }}>{t('action.delete')}</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h3>{t('cards.tables', { n: data.tables.length })}</h3>
        <div className="row wrap">
          <select value={tableId} onChange={(e) => setTableId(e.target.value)} aria-label={t('cards.tables', { n: data.tables.length })}>
            {data.tables.map((tb) => <option key={tb.id} value={tb.id}>{tb.name} ({tb.entries.length})</option>)}
          </select>
          <input className="grow" placeholder={t('card.text')} value={rowText} onChange={(e) => setRowText(e.target.value)} aria-label={t('card.text')} />
          <button onClick={() => void addRow()}>＋ {t('cards.addRow')}</button>
        </div>
      </section>

      {hiddenCards.length > 0 && (
        <section className="panel">
          <h3>{t('cards.hidden', { n: hiddenCards.length })}</h3>
          <ul className="card-rows">
            {hiddenCards.map((c) => (
              <li key={c.id}>
                <span className="grow">{c.text}</span>
                <button onClick={() => savePrefs({ ...data.prefs, hidden: data.prefs.hidden.filter((x) => x !== c.id) })}>{t('cards.unhide')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {adding === 'my' && <AddCardModal onClose={() => { setAdding(null); }} />}
    </div>
  );
}

function CardRow({ card, weight, onWeight }: { card: Card; weight: number; onWeight(w: number): void }) {
  return (
    <li>
      <span className="grow">{card.text}</span>
      <label className="small">{t('action.weight')}
        <input type="number" min={0} max={10} step={0.5} value={weight} onChange={(e) => onWeight(Number(e.target.value))} style={{ width: '4.5em' }} />
      </label>
    </li>
  );
}
