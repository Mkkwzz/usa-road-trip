// Паспорт путешественника: штампы открываются только подтверждёнными отметками.
import { useMemo, useState } from 'react';
import { hasPhotos } from '../data/photos';
import { coordsOf } from '../data/route';
import { PARKS, STATE_NAMES, STOPS, type StateCode } from '../data/trip';
import { useJournal } from '../journal';
import { statesGeo } from '../services/states';
import { useStore } from '../store';
import { Credits } from './Credits';
import { OwnGallery, StopGallery } from './Gallery';

/** Контур штата из реальных границ, вписанный в квадрат 100×100. */
function outline(name: string): string {
  const feature = statesGeo.features.find((f) => f.properties.name === name)!;
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const rings = polygons.map((p) => p[0]);
  const all = rings.flat();
  const lats = all.map((p) => p[1]);
  const k = Math.cos((((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI) / 180);
  const xs = all.map((p) => p[0] * k);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...lats), Math.max(...lats)];
  const scale = 100 / Math.max(maxX - minX, maxY - minY);
  const dx = (100 - (maxX - minX) * scale) / 2;
  const dy = (100 - (maxY - minY) * scale) / 2;
  return rings
    .map((ring) => `M${ring.map(([x, y]) => `${(dx + (x * k - minX) * scale).toFixed(1)},${(dy + (maxY - y) * scale).toFixed(1)}`).join('L')}Z`)
    .join('');
}

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('ru', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }) : 'дата не указана';

interface Stamp {
  key: string;
  kind: 'state' | 'park' | 'sight';
  name: string;
  stops: string[]; // отмеченные остановки, открывшие штамп
  path?: string;
}

export function Passport() {
  const visited = useStore((s) => s.visitedStops);
  const visitedAt = useStore((s) => s.visitedAt);
  const entries = useJournal((s) => s.entries);
  const [open, setOpen] = useState<string | null>(null);

  const states = useMemo(() => [...new Set(Object.values(STOPS).map((s) => s.state))].filter((code) => STATE_NAMES[code]).sort().map((code) => ({ code, path: outline(STATE_NAMES[code]) })), []);
  const stamps: Stamp[] = [
    ...states.map(({ code, path }) => ({ key: code, kind: 'state' as const, name: STATE_NAMES[code], path, stops: visited.filter((id) => STOPS[id]?.state === code) })),
    ...PARKS.map((p) => ({ key: p.id, kind: 'park' as const, name: p.name, stops: visited.filter((id) => STOPS[id]?.park === p.id) })),
    ...Object.keys(STOPS)
      .filter((id) => STOPS[id].kind !== 'city' && STOPS[id].kind !== 'airport' && STOPS[id].park !== STOPS[id].name)
      .map((id) => ({ key: `sight-${id}`, kind: 'sight' as const, name: STOPS[id].name, stops: visited.includes(id) ? [id] : [] })),
  ];
  const earned = stamps.filter((x) => x.stops.length).length;
  const chosen = stamps.find((x) => x.key === open);
  const firstDate = (stamp: Stamp) => stamp.stops.map((id) => visitedAt[id]).filter(Boolean).sort()[0];

  const section = (title: string, kind: Stamp['kind']) => (
    <>
      <h4>{title}</h4>
      <ul className={`stamps ${kind}`}>
        {stamps.filter((x) => x.kind === kind).map((stamp) => (
          <li key={stamp.key}>
            <button type="button" className={stamp.stops.length ? 'earned' : ''} aria-expanded={open === stamp.key} onClick={() => setOpen(open === stamp.key ? null : stamp.key)}>
              {stamp.path && <svg viewBox="-4 -4 108 108" aria-hidden="true"><path d={stamp.path} /></svg>}
              <span>{stamp.name}</span>
              <small>{stamp.stops.length ? formatDate(firstDate(stamp)) : 'нет штампа'}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <section className="passport">
      <h3>Паспорт путешественника</h3>
      <p className="hint">{earned} из {stamps.length} штампов</p>
      <progress max={stamps.length} value={earned} aria-label="Заполнение паспорта" />

      {chosen && (
        <div className="stamp-detail">
          <strong>{chosen.name}</strong>
          {chosen.stops.length === 0 ? (
            <p className="hint">Штамп появится, когда вы отметите посещение {chosen.kind === 'sight' ? 'этого места' : 'любой остановки здесь'}.</p>
          ) : (
            <>
              <ul className="visit-dates">
                {chosen.stops.map((id) => (
                  <li key={id}>
                    <button type="button" className="link" onClick={() => useStore.getState().select({ coords: coordsOf(id), name: STOPS[id].name, stopId: id })}>{STOPS[id].name}</button>
                    <input type="date" aria-label={`Дата посещения: ${STOPS[id].name}`} value={visitedAt[id] ?? ''} onChange={(e) => useStore.getState().set({ visitedAt: { ...visitedAt, [id]: e.target.value } })} />
                  </li>
                ))}
              </ul>
              <OwnGallery entries={entries.filter((e) => e.stopId && chosen.stops.includes(e.stopId))} />
              <StopGallery ids={chosen.stops} />
            </>
          )}
        </div>
      )}

      {section('Штаты', 'state')}
      {section('Национальные парки', 'park')}
      {section('Достопримечательности', 'sight')}
      <Credits />
    </section>
  );
}
