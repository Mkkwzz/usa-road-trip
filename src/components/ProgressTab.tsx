import { useMemo, type PointerEvent } from 'react';
import { activeDays } from '../data/route';
import { STOPS } from '../data/trip';
import { useJournal } from '../journal';
import { achievements, level, stats } from '../lib/game';
import { useStore } from '../store';
import { useTour } from '../tour/store';
import { Passport } from './Passport';

// Значок наклоняется вслед за указателем.
function tilt(e: PointerEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width - 0.5;
  const y = (e.clientY - box.top) / box.height - 0.5;
  e.currentTarget.style.transform = `perspective(500px) rotateY(${x * 22}deg) rotateX(${-y * 22}deg)`;
}
const flat = (e: PointerEvent<HTMLElement>) => (e.currentTarget.style.transform = '');

export function ProgressTab() {
  const s = useStore();
  const journalCount = useJournal((j) => j.entries.length);
  const days = useMemo(
    () => activeDays({ tiogaClosed: s.tiogaClosed, skipDeathValley: s.skipDeathValley }),
    [s.tiogaClosed, s.skipDeathValley],
  );
  const result = stats({
    visitedStops: s.visitedStops,
    doneDays: days.filter((d) => s.doneDays.includes(d.n)).map((d) => ({ n: d.n, miles: s.customRoads[d.n]?.miles ?? d.drive.miles })),
    places: s.visitedPlaces.map((p) => ({ kind: p.category, sunset: p.sunset })),
    journalCount,
  });
  const lvl = level(result.xp);
  const badges = achievements(result, journalCount, s.visitedStops);

  return (
    <>
      <h2>Уровень {lvl.n}. {lvl.title}</h2>
      <p className="lead">{result.xp.toLocaleString('ru')} XP{lvl.nextXp ? `, до следующего уровня ${(lvl.nextXp - result.xp).toLocaleString('ru')}` : ''}</p>
      <progress max={1} value={lvl.ratio} aria-label="Прогресс уровня" />
      <dl className="facts">
        <div><dt>Миль</dt><dd>{Math.round(result.miles).toLocaleString('ru')}</dd></div>
        <div><dt>Штатов</dt><dd>{result.states.length} из {new Set(Object.values(STOPS).map((x) => x.state)).size}</dd></div>
        <div><dt>Городов</dt><dd>{result.cities.length}</dd></div>
        <div><dt>Мест</dt><dd>{result.locations}</dd></div>
      </dl>
      <p className="hint">Отмечайте остановки и пройденные дни: так растут XP, мили и открываются значки. Посещённые штаты подсвечиваются на карте.</p>

      <div className="actions">
        <button type="button" className="primary" disabled={!s.visitedStops.length && !journalCount} onClick={() => useTour.getState().start('replay')}>My Journey Replay</button>
      </div>
      {!s.visitedStops.length && !journalCount && <p className="hint">Replay появится после первой отметки или записи в дневнике.</p>}

      <Passport />

      <h3>Посещённые города</h3>
      {result.cities.length === 0 ? (
        <p className="hint">Появятся здесь, когда вы отметите первую остановку в городе.</p>
      ) : (
        <ul className="plain">
          {days
            .flatMap((d) => d.stops.map((id) => ({ id, day: d.n })))
            .filter((x, i, all) => STOPS[x.id].kind === 'city' && s.visitedStops.includes(x.id) && all.findIndex((y) => y.id === x.id) === i)
            .map((x) => (
              <li key={x.id}>{STOPS[x.id].name}<small>день {x.day}</small></li>
            ))}
        </ul>
      )}

      <h3>Достижения</h3>
      <ul className="badges">
        {badges.map((b) => (
          <li key={b.id} className={b.value >= b.target ? 'earned' : ''} onPointerMove={tilt} onPointerLeave={flat}>
            <svg viewBox="0 0 40 44" aria-hidden="true">
              <path d="M6 3h28c1 7 2 9 4 12-1 12-10 21-18 26C12 36 3 27 2 15c2-3 3-5 4-12z" />
              {b.value >= b.target && <path className="tick" d="m12 22 6 6 11-13" />}
            </svg>
            <strong>{b.title}</strong>
            <span>{b.goal}</span>
            <small>{b.value >= b.target ? 'получено' : `${b.value.toLocaleString('ru')} из ${b.target.toLocaleString('ru')}`}</small>
          </li>
        ))}
      </ul>

    </>
  );
}
