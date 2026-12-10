import { useEffect, useState } from 'react';
import { coordsOf, type ActiveDay } from '../data/route';
import { STOPS } from '../data/trip';
import { current } from '../trip/current';
import { alerts, climateOf, forecast, longestGap, restStops, ROAD_LINKS, stationsOf, type Forecast } from '../services/intel';
import { formatHours } from '../services/routing';
import { useStore } from '../store';

/** Помощь по конкретному дню: погода, топливо, отдых, расходы. */
export function DayAssist({ day }: { day: ActiveDay }) {
  const s = useStore();
  const weatherAt = day.nightAt ?? day.stops[day.stops.length - 1];
  // Самая жаркая или высокая точка дня важнее места ночёвки.
  // Прямая дорога тоже идёт мимо Furnace Creek, самой жаркой точки.
  const special = current.builtin ? (day.n === 12 ? 'furnace' : day.stops.find((id) => id === 'tenaya' || id === 'sherman' || id === 'mather')) : day.stops.find((id) => climateOf(id));
  const points = [...new Set([special, climateOf(weatherAt) ? weatherAt : undefined].filter(Boolean) as string[])];
  const [live, setLive] = useState<Forecast | null>(null);
  const [warnings, setWarnings] = useState<{ event: string; headline: string }[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    setLive(null);
    setWarnings([]);
    const at = coordsOf(special ?? weatherAt);
    forecast(at, day.date, controller.signal).then(setLive).catch(() => {});
    // Предупреждения относятся к сегодняшнему дню, поэтому спрашиваем только рядом с поездкой.
    if (Math.abs(Date.parse(day.date) - Date.now()) < 3 * 86400000) alerts(at, controller.signal).then(setWarnings).catch(() => {});
    return () => controller.abort();
  }, [day.n, day.key]);

  const stations = stationsOf(day.key);
  const gap = stations && longestGap(stations.map((x) => x[0]), day.drive.miles);
  const rests = restStops(day.drive.miles, day.drive.hours, stations ?? []);
  const fuel = (day.drive.miles / (s.mpg || 25)) * s.gasPrice;

  const search = (category: 'fuel' | 'lodging') => {
    s.select({ coords: coordsOf(weatherAt), name: STOPS[weatherAt].name, stopId: weatherAt });
    s.set({ wanted: category });
  };

  return (
    <>
      <h3>Дорожная помощь</h3>
      {day.drive.hours > 8 && <p className="warning">Больше 8 часов за рулём у одного водителя. Разделите день или заложите ночёвку по пути.</p>}
      {warnings.map((w) => <p key={w.headline} className="warning"><strong>{w.event}.</strong> <span lang="en">{w.headline}</span></p>)}

      <dl className="rows">
        {points.map((id) => {
          const c = climateOf(id);
          return c && (
            <div key={id}>
              <dt>{STOPS[id].name}</dt>
              <dd>днём около {c.high} °C (бывало {c.max}), ночью {c.low} °C, дождь в {c.wetDays}% дней. Климат за {c.years}, не прогноз.</dd>
            </div>
          );
        })}
        {live && <div><dt>Прогноз</dt><dd>{live.low}…{live.high} °C, вероятность дождя {live.rain}%</dd></div>}
        <div><dt>Бензин за день</dt><dd>около ${Math.round(fuel)} на машину</dd></div>
        <div>
          <dt>Заправки</dt>
          <dd>
            {!stations ? 'нет данных для этого участка, используйте поиск ниже'
              : stations.length === 0 ? 'у самой дороги не найдено ни одной, заправьтесь заранее'
              : `${stations.length} у дороги по данным OpenStreetMap. Самый длинный участок без них: ${gap!.miles} миль (с ${gap!.from}-й по ${gap!.to}-ю).`}
          </dd>
        </div>
      </dl>
      {gap && gap.miles >= 60 && <p className="warning">Заправьтесь полностью перед участком в {gap.miles} миль.</p>}

      {rests.length > 0 && (
        <>
          <h4>Где передохнуть</h4>
          <ul className="plain">
            {rests.map((r) => (
              <li key={r.hour}>
                {r.coords ? (
                  <button type="button" className="link" onClick={() => s.select({ coords: r.coords!, name: r.name, place: { id: `rest/${r.mile}`, name: r.name!, category: 'fuel', type: 'пауза в пути', coords: r.coords! } })}>
                    {r.name}
                  </button>
                ) : <span>любое безопасное место</span>}
                <small>{formatHours(r.hour)} за рулём, {r.mile}-я миля</small>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="actions">
        <button type="button" onClick={() => search('fuel')}>Заправки у {STOPS[weatherAt].name}</button>
        <button type="button" onClick={() => search('lodging')}>Мотели у {STOPS[weatherAt].name}</button>
      </div>
      <details>
        <summary>Дорожные условия и цены сейчас</summary>
        <ul className="plain">{ROAD_LINKS.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul>
        <p className="hint">Живых данных о дорогах и ценах на топливо на сайте нет, смотрите официальные источники.</p>
      </details>
    </>
  );
}
