import { useCallback, useEffect, useMemo, useState } from 'react';
import { allDungeons } from '../core/campaign';
import { fileName, parseImport, toJson, toMarkdown } from '../core/export';
import { slugify } from '../core/rng';
import type { Campaign, Card, DataBundle, Dungeon, Prefs } from '../core/types';
import { t } from '../i18n';
import { api } from './api';
import { CampaignView } from './CampaignView';
import { CardsScreen } from './CardsScreen';
import { Ctx, type AppCtx } from './ctx';
import { downloadBlob, downloadText, roomPng } from './download';
import { DungeonBoard } from './DungeonBoard';
import { Library } from './Library';
import { PrintSheet } from './PrintSheet';
import { Setup } from './Setup';
import { useHistory } from './useHistory';

type View = 'setup' | 'board' | 'library' | 'cards';
type Doc = Dungeon | Campaign;
const LS_KEY = 'five-room:current';

function restore(): { doc: Doc | null; saveName: string | null } {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null');
    if (raw?.doc) return { doc: parseImport(JSON.stringify(raw.doc)), saveName: raw.saveName ?? null };
  } catch { /* bỏ qua */ }
  return { doc: null, saveName: null };
}

export function App() {
  const initial = useMemo(restore, []);
  const [data, setData] = useState<DataBundle | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<View>(initial.doc ? 'board' : 'setup');
  const hist = useHistory<Doc | null>(initial.doc);
  const doc = hist.value;
  const [saveName, setSaveName] = useState<string | null>(initial.saveName);
  const [playMode, setPlayMode] = useState(false);
  const [openDungeonId, setOpenDungeonId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 3500);
  }, []);

  const reload = useCallback(() => {
    api.data().then((d) => { setData(d); setLoadError(false); }).catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    reload();
    if (import.meta.hot) {
      import.meta.hot.on('data-changed', (p: { file: string }) => { reload(); toast(t('data.reloaded', { file: p.file })); });
    }
  }, [reload, toast]);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify({ doc, saveName }));
  }, [doc, saveName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) hist.redo(); else hist.undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); hist.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hist]);

  const ctx: AppCtx | null = useMemo(() => {
    if (!data) return null;
    return {
      data,
      toast,
      savePrefs(prefs: Prefs) {
        setData({ ...data, prefs });
        api.putPrefs(prefs).catch((e) => toast(t('common.saveFail', { error: e.message })));
      },
      addMyCards(cards: Card[]) {
        const ids = new Set(data.myCards.map((c) => c.id));
        const myCards = [...data.myCards, ...cards.filter((c) => !ids.has(c.id))];
        setData({ ...data, myCards });
        api.putMyCards(myCards).catch((e) => toast(t('common.saveFail', { error: e.message })));
      },
    };
  }, [data, toast]);

  if (loadError) return <div className="fatal">{t('data.loadFail')}</div>;
  if (!data || !ctx) return <div className="fatal">{t('data.loading')}</div>;

  const openDoc = (d: Doc, name: string | null) => {
    hist.reset(d);
    setSaveName(name);
    setOpenDungeonId(null);
    setView('board');
  };

  const save = async () => {
    if (!doc) return;
    const name = saveName ?? `${doc.kind === 'dungeon' ? 'oneshot' : doc.mode === 'short' ? 'shortcamp' : 'longcamp'}-${slugify(doc.name)}-${doc.seed}`;
    try {
      await api.putSave(name, doc);
      setSaveName(name);
      toast(t('board.saved', { name }));
    } catch (e) {
      toast(t('common.saveFail', { error: (e as Error).message }));
    }
  };

  const pngDungeon: Dungeon | undefined = doc?.kind === 'dungeon' ? doc : doc ? allDungeons(doc).find((d) => d.id === openDungeonId) : undefined;
  const exportPng = async () => {
    if (!pngDungeon) return;
    for (const [i, room] of pngDungeon.rooms.entries()) {
      downloadBlob(`${fileName(pngDungeon, 'png').replace(/\.png$/, '')}_phong-${i + 1}.png`, await roomPng(pngDungeon, room, data));
    }
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="app no-print">
        <header className="topbar">
          <div className="brand"><strong>🎲 {t('app.title')}</strong> <span className="muted small">{t('app.subtitle')}</span></div>
          <nav>
            {(['setup', 'board', 'library', 'cards'] as View[]).map((v) => (
              <button key={v} className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}>{t(`nav.${v}`)}</button>
            ))}
          </nav>
        </header>

        {data.errors.length > 0 && (
          <div className="errors" role="alert">
            <strong>{t('data.errors', { n: data.errors.length })}</strong>
            <ul>{data.errors.map((e, i) => <li key={i}>{e.line ? t('data.errorLine', { ...e, line: e.line }) : t('data.errorNoLine', { ...e })}</li>)}</ul>
          </div>
        )}

        <main>
          {view === 'setup' && <Setup onGenerate={(d) => openDoc(d, null)} />}
          {view === 'library' && <Library onOpen={openDoc} />}
          {view === 'cards' && <CardsScreen reload={reload} />}
          {view === 'board' && !doc && <p className="muted">{t('board.empty')}</p>}
          {view === 'board' && doc && (
            <>
              <div className="doc-bar">
                <button onClick={hist.undo} disabled={!hist.canUndo} title="Ctrl+Z">↶ {t('action.undo')}</button>
                <button onClick={hist.redo} disabled={!hist.canRedo} title="Ctrl+Y">↷ {t('action.redo')}</button>
                <button onClick={() => setPlayMode(!playMode)} aria-pressed={playMode}>{playMode ? `🛠 ${t('board.prep')}` : `▶ ${t('board.play')}`}</button>
                <span className="grow" />
                <button className="primary" onClick={() => void save()}>💾 {t('action.save')}</button>
                <details className="export">
                  <summary>📤 {t('export.title')}</summary>
                  <div className="menu">
                    <button onClick={() => window.print()}>{t('export.pdf')}</button>
                    <button onClick={() => downloadText(fileName(doc, 'md'), toMarkdown(doc, data, t), 'text/markdown')}>{t('export.md')}</button>
                    <button onClick={() => downloadText(fileName(doc, 'json'), toJson(doc), 'application/json')}>{t('export.json')}</button>
                    {pngDungeon && <button onClick={() => void exportPng()}>{t('export.png')}</button>}
                  </div>
                </details>
              </div>
              {doc.kind === 'dungeon'
                ? <DungeonBoard dungeon={doc} onChange={hist.set} playMode={playMode} />
                : <CampaignView campaign={doc} onChange={hist.set} playMode={playMode} openDungeonId={openDungeonId} setOpenDungeonId={setOpenDungeonId} />}
            </>
          )}
        </main>
        {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      </div>
      {doc && <PrintSheet doc={doc} dungeonId={openDungeonId} />}
    </Ctx.Provider>
  );
}
