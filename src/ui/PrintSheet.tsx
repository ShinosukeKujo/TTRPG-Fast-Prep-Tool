// Bản in (PDF qua hộp thoại in của trình duyệt): trang 1 khung + 5 phòng, trang 2 đối thủ và ghi chú.
import { roomRefLabel, encounterLines } from '../core/export';
import { describeRoom } from '../core/generate';
import { getAdapter, roomEncounter } from '../core/systems';
import type { Campaign, Dungeon } from '../core/types';
import { t } from '../i18n';
import { useApp } from './ctx';

export function PrintSheet({ doc, dungeonId }: { doc: Dungeon | Campaign; dungeonId: string | null }) {
  if (doc.kind === 'dungeon') return <div className="print-only"><PrintDungeon d={doc} /></div>;
  const ds = doc.arcs.flatMap((a) => a.dungeons);
  const only = ds.find((d) => d.id === dungeonId);
  return (
    <div className="print-only">
      {only ? <PrintDungeon d={only} /> : (
        <>
          <PrintCampaign c={doc} />
          {ds.map((d) => <PrintDungeon key={d.id} d={d} />)}
        </>
      )}
    </div>
  );
}

function PrintDungeon({ d }: { d: Dungeon }) {
  const { data } = useApp();
  const sys = getAdapter(d.params.system)?.name ?? d.params.system;
  return (
    <div className="print-dungeon">
      <section className="print-page">
        <h1>{d.name}</h1>
        <p className="meta">{sys} · {t('setup.level')} {d.params.level} · {d.params.players} PC · {t(`tone.${d.params.tone}`)} · {t(`env.${d.params.environment}`)} · {t('board.seed')} {d.seed}</p>
        <dl className="print-common">
          {d.common.map((s) => <div key={s.id}><dt>{t(`slot.${s.kind}`)}</dt><dd>{s.card?.text ?? '—'}</dd></div>)}
        </dl>
        {d.rooms.map((r) => (
          <div key={r.id} className="print-room">
            <h2>☐ {t(`role.${r.role}`)} <small>({t(`role.time.${r.role}`)})</small></h2>
            <p>{describeRoom(d, r, data)}</p>
          </div>
        ))}
      </section>
      <section className="print-page">
        <h1>{d.name}: {t('enc.title', { system: sys })}</h1>
        {d.rooms.map((r) => {
          const enc = roomEncounter(d, r, data);
          return (
            <div key={r.id} className="print-room">
              <h2>{t(`roleShort.${r.role}`)}{r.difficulty ? ` · ${t(`diff.${r.difficulty}`)}` : ''}</h2>
              <ul>{r.slots.map((s) => <li key={s.id}><b>{t(`slot.${s.kind}`)}:</b> {s.card?.label ? `${s.card.label}: ` : ''}{s.card?.text ?? '—'}</li>)}</ul>
              {enc && <ul className="enc">{encounterLines(enc, t).map((l, i) => <li key={i}>{l}</li>)}</ul>}
              {r.notes && <p><i>{t('board.notes')}:</i> {r.notes}</p>}
            </div>
          );
        })}
        <div className="print-notes">{t('board.notes')}:</div>
      </section>
    </div>
  );
}

function PrintCampaign({ c }: { c: Campaign }) {
  return (
    <section className="print-page">
      <h1>{c.name}</h1>
      <p className="meta">{t(`mode.${c.mode}`)} · {t('board.seed')} {c.seed} · {t('campaign.clock')} {c.threatClock.value}/{c.threatClock.size}</p>
      <dl className="print-common">
        {[...c.core, ...c.factions].map((s) => <div key={s.id}><dt>{t(`slot.${s.kind}`)}</dt><dd>{s.card?.text ?? '—'}</dd></div>)}
      </dl>
      {c.agenda.length > 0 && <><h2>{t('campaign.agenda')}</h2><ol>{c.agenda.map((s) => <li key={s.id}>{s.card?.text}</li>)}</ol></>}
      <h2>{t('campaign.arcs')}</h2>
      {c.arcs.map((a, i) => (
        <p key={a.id}><b>{c.mode === 'short' ? t('campaign.arcMain') : `${t('campaign.arc', { n: i + 1 })} (${t(`roleShort.${a.role}`)})`}:</b> {a.summary} {a.dungeons.map((d) => d.name).join(' → ')}</p>
      ))}
      <h2>{t('campaign.clues')}</h2>
      <ul>{c.clues.map((cl) => <li key={cl.id}>{cl.found ? '☑' : '☐'} {cl.card.text} ({cl.roomRef ? roomRefLabel(c, cl.roomRef, t) : t('campaign.clue.nowhere')})</li>)}</ul>
    </section>
  );
}
