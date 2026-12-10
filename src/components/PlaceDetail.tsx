import { useEffect, useMemo, useState } from 'react';
import { activeDays, addressOf, fullLine } from '../data/route';
import { STOPS } from '../data/trip';
import { current } from '../trip/current';
import { formatCoords, formatMiles, nearestOnLine } from '../lib/geo';
import { CATEGORIES } from '../services/places';
import { formatHours, road } from '../services/routing';
import { stateAt } from '../services/states';
import { wikiSummary, type WikiInfo } from '../services/wiki';
import { useStore, type Selection } from '../store';

const PASS_PARKS = ['Grand Canyon', 'Sequoia', 'Yosemite'];

export function PlaceDetail({ selection }: { selection: Selection }) {
  const s = useStore();
  const { coords, place } = selection;
  const stop = selection.stopId ? STOPS[selection.stopId] : undefined;
  const category = place && CATEGORIES.find((c) => c.id === place.category);

  const [wiki, setWiki] = useState<WikiInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState(s.selectedDay ?? 0);

  const nearest = useMemo(
    () => nearestOnLine(coords, fullLine(activeDays({ tiogaClosed: s.tiogaClosed, skipDeathValley: s.skipDeathValley }))),
    [coords[0], coords[1], s.tiogaClosed, s.skipDeathValley],
  );

  useEffect(() => {
    setWiki(null);
    setError(null);
    let alive = true;
    const [lang, title] = place?.wikipedia?.includes(':') ? place.wikipedia.split(/:(.*)/) : ['en', stop?.wiki];
    if (title && /^[a-z-]{2,12}$/.test(lang)) void wikiSummary(title, lang).then((info) => alive && setWiki(info));
    return () => {
      alive = false;
    };
  }, [stop?.id, place?.id]);

  const buildRoad = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await road([nearest.point, coords]);
      // Пока шёл запрос, могли выбрать другую точку.
      if (useStore.getState().selection?.coords === coords) s.set({ detour: { ...result, from: nearest.point } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const visited = stop ? s.visitedStops.includes(stop.id) : place ? s.visitedPlaces.some((p) => p.id === place.id) : false;
  const favorite = place && s.favorites.some((p) => p.id === place.id);
  const fee = place?.fee ?? (stop?.park && PASS_PARKS.includes(stop.park)
    ? 'Въезд платный. По вашему плану: пропуск для нерезидентов $250 на машину, проверьте перед поездкой.'
    : stop?.park && !current.builtin ? 'Во многих национальных парках платный въезд. Цену и пропуск проверьте на сайте парка (nps.gov).'
    : undefined);
  const website = place?.website && /^https?:\/\//.test(place.website) ? place.website : undefined;
  const state = useMemo(() => stateAt(coords), [coords[0], coords[1]]);
  const title = selection.name ?? (state ? `Точка в штате ${state}` : 'Выбранная точка');

  return (
    <article className="detail">
      <button type="button" className="back" onClick={() => s.select(null)}>Закрыть точку</button>
      {wiki?.image && <img className="photo" src={wiki.image} alt={title} />}
      <h2>{title}</h2>
      {place?.type && <p className="lead">{place.type}</p>}
      {stop && <p className="lead">{stop.note}</p>}
      {wiki && (
        <p className="extract" lang="en">
          {wiki.extract} <a href={wiki.url} target="_blank" rel="noreferrer">Википедия</a>
        </p>
      )}

      <dl className="rows">
        <div>
          <dt>От маршрута</dt>
          <dd>{nearest.miles < 0.1 ? 'на маршруте' : `${formatMiles(nearest.miles)} миль по прямой`}</dd>
        </div>
        {s.detour && (
          <div>
            <dt>Заезд по дороге</dt>
            <dd>{formatMiles(s.detour.miles)} миль, {formatHours(s.detour.hours)} в одну сторону. Туда и обратно около {formatHours(s.detour.hours * 2)}.</dd>
          </div>
        )}
        <div><dt>Координаты</dt><dd>{formatCoords(coords)}</dd></div>
        {(place?.address || stop) && <div><dt>Адрес</dt><dd>{place?.address ?? addressOf(stop!.id)}</dd></div>}
        {state && <div><dt>Штат</dt><dd>{state}</dd></div>}
        {(place || stop) && (
          <>
            <div>
              <dt>Рейтинг</dt>
              <dd>
                {place?.stars ? `${place.stars}★ по классификации отеля` : 'нет в открытых данных'},{' '}
                <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${title} ${coords[1]},${coords[0]}`)}`}>
                  отзывы в Google Maps
                </a>
              </dd>
            </div>
            <div><dt>Стоимость</dt><dd>{fee ?? 'нет данных'}</dd></div>
          </>
        )}
        {place?.hours && <div><dt>Часы работы</dt><dd>{place.hours}</dd></div>}
        {website && <div><dt>Сайт</dt><dd><a href={website} target="_blank" rel="noreferrer">{new URL(website).hostname}</a></dd></div>}
      </dl>
      {nearest.miles > 15 && (
        <p className="warning">
          Это значительное отклонение: {s.detour
            ? `туда и обратно ${Math.round(s.detour.miles * 2)} миль, около $${Math.round(((s.detour.miles * 2) / (s.mpg || 25)) * s.gasPrice)} бензина и ${formatHours(s.detour.hours * 2)}.`
            : `не меньше ${Math.round(nearest.miles * 2)} миль туда и обратно. Постройте дорогу, чтобы увидеть время и расход.`}
        </p>
      )}
      {category && <p className="tip">{category.tip}</p>}

      <div className="actions">
        <button type="button" className="primary" onClick={buildRoad} disabled={busy || nearest.miles < 0.1}>
          {busy ? 'Строю дорогу…' : s.detour ? 'Дорога показана' : 'Дорога от маршрута'}
        </button>
        {(stop || place) && (
          <button type="button" aria-pressed={visited} onClick={() => (stop ? s.toggleStop(stop.id) : s.toggleVisitedPlace(place!))}>
            {visited ? 'Посещено ✓' : 'Мы здесь были'}
          </button>
        )}
        {place && (
          <button type="button" aria-pressed={favorite} onClick={() => s.toggleFavorite(place)}>
            {favorite ? 'В избранном ★' : 'В избранное'}
          </button>
        )}
        <button type="button" onClick={() => s.set({ tab: 'journal' })}>Записать в дневник</button>
      </div>
      {error && <p className="warning">{error}</p>}

      {!stop && (
        <div className="add-row">
          <label>
            Добавить в день
            <select value={day} onChange={(e) => setDay(+e.target.value)}>
              <option value={0}>не выбран</option>
              {Array.from({ length: 14 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <button
            type="button"
            disabled={!day}
            onClick={() => {
              s.addToDay(day, place ?? { id: `point/${coords[0].toFixed(5)},${coords[1].toFixed(5)}`, name: title, category: 'photo', type: 'своя точка', coords });
              s.set({ selectedDay: day, tab: 'route', selection: null, detour: null, results: [] });
            }}
          >
            Добавить
          </button>
        </div>
      )}
    </article>
  );
}
