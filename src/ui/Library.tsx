import { useEffect, useState } from 'react';
import { parseImport } from '../core/export';
import type { Campaign, Dungeon } from '../core/types';
import { t } from '../i18n';
import { api, type SaveInfo } from './api';
import { useApp } from './ctx';

export function Library({ onOpen }: { onOpen(doc: Dungeon | Campaign, saveName: string | null): void }) {
  const { toast } = useApp();
  const [saves, setSaves] = useState<SaveInfo[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const refresh = () => api.listSaves().then(setSaves).catch(() => setSaves([]));
  useEffect(() => { void refresh(); }, []);

  const open = async (name: string) => {
    const doc = parseImport(JSON.stringify(await api.getSave(name)));
    if (doc) onOpen(doc, name); else toast(t('library.importFail'));
  };
  const remove = async (name: string) => {
    if (confirm !== name) return setConfirm(name);
    await api.deleteSave(name);
    setConfirm(null);
    void refresh();
  };
  const importFile = async (file: File) => {
    const doc = parseImport(await file.text());
    if (!doc) return toast(t('library.importFail'));
    toast(t('library.imported', { name: doc.name }));
    onOpen(doc, null);
  };
  const kindLabel = (s: SaveInfo) => (s.kind === 'campaign' ? t(`library.kind.campaign.${s.mode}`) : t('library.kind.dungeon'));

  return (
    <div className="library">
      <div className="row between">
        <h2>{t('library.title')}</h2>
        <label className="button">
          📥 {t('library.import')}
          <input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
        </label>
      </div>
      {saves && saves.length === 0 && <p className="muted">{t('library.empty')}</p>}
      <ul className="save-list">
        {saves?.map((s) => (
          <li key={s.name}>
            <span className="grow">
              <strong>{s.title}</strong> <span className="muted small">· {kindLabel(s)} · {new Date(s.updatedAt).toLocaleString('vi-VN')} · data/saves/{s.name}.json</span>
            </span>
            <button onClick={() => void open(s.name)}>{t('action.open')}</button>
            <button className={confirm === s.name ? 'danger' : ''} onClick={() => void remove(s.name)}>
              {confirm === s.name ? t('library.confirmDelete') : t('action.delete')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
