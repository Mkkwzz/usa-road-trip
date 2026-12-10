import { useMemo } from 'react';
import { activeDays, coordsOf, totalMiles } from '../data/route';
import { STOPS } from '../data/trip';
import { TRIP } from '../trip/demo-data';
import { current } from '../trip/current';
import { formatHours } from '../services/routing';
import { useStore } from '../store';
import { hasPhotos, photosOf } from '../data/photos';
import { useJournal } from '../journal';
import { cumulative, milesText, plural } from '../lib/geo';
import { locate } from '../tour/timeline';
import { Credits } from './Credits';
import { DayAssist } from './DayAssist';
import { OwnGallery, StopGallery } from './Gallery';
import { useTour } from '../tour/store';

const dateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', weekday: 'short', timeZone: 'UTC' });

export function RouteTab() {
  const s = useStore();
  const days = useMemo(
    () => activeDays({ tiogaClosed: s.tiogaClosed, skipDeathValley: s.skipDeathValley }),
    [s.tiogaClosed, s.skipDeathValley],
  );
  const day = days.find((d) => d.n === s.selectedDay);
  const entries = useJournal((j) => j.entries);
  // Расстояния между соседними остановками вдоль дороги дня.
  const marks = useMemo(() => {
    if (!day) return [];
    const raw = cumulative(day.drive.line);
    const scale = day.drive.miles / (raw[raw.length - 1] || 1);
    const dist = raw.map((d) => d * scale);
    let from = 0;
    return day.stops.map((id) => (from = locate(day.drive.line, dist, coordsOf(id), from)));
  }, [day?.key]);

  if (!day) {
    return (
      <>
        <h2>{current.name}</h2>
        <p className="lead">
          {current.builtin
            ? 'Со 2 по 15 сентября 2027, четыре человека, одна машина, старт и финиш в Las Vegas.'
            : `${dateFormat.format(new Date(`${days[0].date}T12:00:00Z`))}, ${plural(days.length, 'день', 'дня', 'дней')}, ${plural(current.people, 'человек', 'человека', 'человек')}.`}
        </p>
        <dl className="facts">
          <div><dt>По дорогам</dt><dd>{milesText(totalMiles(days))}</dd></div>
          {current.builtin ? (
            <>
              <div><dt>В плане</dt><dd>{TRIP.planMiles.toLocaleString('ru')} миль</dd></div>
              <div><dt>Бюджет на человека</dt><dd>${TRIP.budgetPerPerson.toLocaleString('ru')}</dd></div>
            </>
          ) : (
            <div><dt>Остановок</dt><dd>{Object.keys(current.stops).length}</dd></div>
          )}
        </dl>
        <ol className="days">
          {days.map((d) => {
            const sights = d.stops.filter(hasPhotos);
            const written = entries.filter((e) => e.date === d.date).length;
            return (
              <li key={d.n}>
                <button type="button" onClick={() => s.selectDay(d.n)}>
                  <span className={`day-shield ${s.doneDays.includes(d.n) ? 'done' : ''}`}>{d.n}</span>
                  <span className="day-name">
                    {d.title}
                    <small>{dateFormat.format(new Date(d.date))}, {formatHours(d.drive.hours)} за рулём</small>
                    <small>{STOPS[d.stops[0]].name} → {d.night ?? STOPS[d.stops[d.stops.length - 1]].name}</small>
                    {written > 0 && <small>записей в дневнике: {written}</small>}
                  </span>
                  <span className="day-miles">{d.drive.miles} mi</span>
                  {sights.length > 0 && (
                    <span className="day-thumbs">
                      {[...new Set(sights)].slice(0, 4).map((id) => <img key={id} src={photosOf(id)[0].url.replace(/\/1280px-/, '/330px-')} alt="" loading="lazy" />)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        <div><Credits /></div>
        <h3>Если что-то пойдёт не так</h3>
        {current.alternatives.map((alt) => (
          <label key={alt.flag} className="switch">
            <input type="checkbox" checked={s[alt.flag]} onChange={(e) => {
                s.set({ [alt.flag]: e.target.checked });
                useTour.getState().exit();
                // Дороги со своими остановками нужно пересчитать под новый вариант дня.
                for (const n of Object.keys(s.added)) void s.rebuildDay(+n);
              }} />
            {alt.label}
          </label>
        ))}
        <p className="hint">Переключатель перестраивает дорогу этого дня на заранее посчитанный объезд.</p>
      </>
    );
  }

  const dayEntries = entries.filter((e) => e.date === day.date);
  const custom = s.customRoads[day.n];
  const extras = s.added[day.n] ?? [];
  return (
    <>
      <button type="button" className="back" onClick={() => s.selectDay(null)}>Все дни</button>
      <h2>День {day.n}. {day.title}</h2>
      <p className="lead">{dateFormat.format(new Date(day.date))}{day.night ? `, ночёвка: ${day.night}` : ''}</p>
      <dl className="facts">
        <div><dt>По дорогам</dt><dd>{milesText(custom ? custom.miles : day.drive.miles)}</dd></div>
        <div><dt>За рулём</dt><dd>{formatHours(custom?.hours ?? day.drive.hours)}</dd></div>
        {day.planMiles && <div><dt>В плане</dt><dd>{day.planMiles} миль, {day.planHours} ч</dd></div>}
      </dl>
      {day.warning && <p className="warning">{day.warning}</p>}
      {day.tip && <p className="tip">{day.tip}</p>}

      <div className="actions">
        <button type="button" onClick={() => useTour.getState().start('plan', day.n)}>Проехать этот день</button>
      </div>

      <h3>Фото дня</h3>
      <StopGallery ids={[...new Set(day.stops)]} />
      <Credits />
      <OwnGallery entries={dayEntries} />

      <h3>Остановки</h3>
      <ul className="stops">
        {day.stops.map((id, i) => (
          <li key={`${id}-${i}`}>
            <input
              type="checkbox"
              checked={s.visitedStops.includes(id)}
              onChange={() => s.toggleStop(id)}
              aria-label={`Посещено: ${STOPS[id].name}`}
            />
            <button type="button" onClick={() => s.select({ coords: coordsOf(id), name: STOPS[id].name, stopId: id })}>
              {STOPS[id].name}
              <small>{STOPS[id].note}</small>
              {i > 0 && <small>{milesText(Math.max(0, marks[i] - marks[i - 1]))} от предыдущей</small>}
            </button>
          </li>
        ))}
      </ul>

      {extras.length > 0 && (
        <>
          <h3>Добавлено вами</h3>
          <ul className="plain">
            {extras.map((p) => (
              <li key={p.id}>
                <button type="button" className="link" onClick={() => s.select({ coords: p.coords, name: p.name, place: p })}>{p.name}</button>
                <button type="button" className="link danger" onClick={() => s.removeFromDay(day.n, p.id)}>Убрать</button>
              </li>
            ))}
          </ul>
          {custom && <p className="tip">С вашими остановками: {Math.round(custom.miles - day.drive.miles)} миль к дороге этого дня.</p>}
        </>
      )}
      {s.customError && <p className="warning">{s.customError}</p>}

      <h3>Задачи дня</h3>
      <ul className="tasks">{day.tasks.map((t) => <li key={t}>{t}</li>)}</ul>

      <DayAssist day={day} />

      <button type="button" className={`primary ${s.doneDays.includes(day.n) ? 'on' : ''}`} onClick={() => s.toggleDayDone(day.n)}>
        {s.doneDays.includes(day.n) ? 'День пройден. Отменить' : 'Отметить день пройденным'}
      </button>
      <div className="pager">
        <button type="button" disabled={day.n === 1} onClick={() => s.selectDay(day.n - 1)}>Предыдущий день</button>
        <button type="button" disabled={day.n === days.length} onClick={() => s.selectDay(day.n + 1)}>Следующий день</button>
      </div>
    </>
  );
}
