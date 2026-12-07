import { useEffect, useMemo, useRef, useState } from 'react';
import { activeDays, fullLine } from '../data/route';
import { formatMiles, miles, nearestOnLine, type LngLat } from '../lib/geo';
import { CATEGORIES, placesAround, type Category, type Place } from '../services/places';
import { wikiNearby, type WikiInfo } from '../services/wiki';
import { useStore } from '../store';
import { PlaceDetail } from './PlaceDetail';

export function ExploreTab() {
  const s = useStore();
  const { selection } = s;
  // Центр поиска не меняется, пока человек перебирает найденное.
  const [center, setCenter] = useState<LngLat | null>(selection?.coords ?? null);
  const [category, setCategory] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backup, setBackup] = useState(false);
  const [nearby, setNearby] = useState<WikiInfo[]>([]);
  const request = useRef<AbortController | null>(null);

  const isResult = !!selection?.place && s.results.some((p) => p.id === selection.place!.id);

  useEffect(() => {
    if (!selection || isResult) return;
    request.current?.abort();
    setCenter(selection.coords);
    setCategory(null);
    setError(null);
    setBusy(false);
    setNearby([]);
    const controller = new AbortController();
    wikiNearby(selection.coords, controller.signal).then(setNearby).catch(() => {});
    return () => controller.abort();
  }, [selection?.coords[0], selection?.coords[1]]);

  const line = useMemo(
    () => fullLine(activeDays({ tiogaClosed: s.tiogaClosed, skipDeathValley: s.skipDeathValley })),
    [s.tiogaClosed, s.skipDeathValley],
  );

  const search = async (next: Category) => {
    if (!center) return;
    request.current?.abort();
    const controller = (request.current = new AbortController());
    setCategory(next);
    setBusy(true);
    setError(null);
    s.set({ results: [] });
    try {
      const found = await placesAround(center, next, controller.signal);
      if (!controller.signal.aborted) {
        setBackup(found.backup);
        s.set({ results: found.places });
      }
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  useEffect(() => {
    if (!s.wanted || !center || !selection) return;
    if (center[0] !== selection.coords[0] || center[1] !== selection.coords[1]) return;
    s.set({ wanted: null });
    void search(s.wanted);
  }, [s.wanted, center]);

  const [maxMiles, setMaxMiles] = useState(0);
  const [freeOnly, setFreeOnly] = useState(false);
  const [starred, setStarred] = useState(false);
  const rows = s.results
    .map((p) => ({ p, off: nearestOnLine(p.coords, line).miles }))
    .filter(({ p, off }) => (!maxMiles || off <= maxMiles) && (!freeOnly || p.fee === 'бесплатно') && (!starred || !!p.stars));

  const open = (p: Place) => s.set({ selection: { coords: p.coords, name: p.name, place: p }, detour: null });

  return (
    <>
      {selection ? (
        <PlaceDetail key={selection.stopId ?? selection.place?.id ?? selection.coords.join()} selection={selection} />
      ) : (
        <>
          <h2>Исследовать</h2>
          <p className="lead">Нажмите на любую точку карты или найдите город, штат или парк в строке поиска. Появятся расстояние до маршрута и места вокруг.</p>
        </>
      )}

      {center && selection && (
        <section>
          <h3>Что рядом</h3>
          <div className="chips" role="group" aria-label="Категории мест">
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} aria-pressed={category === c.id} onClick={() => search(c.id)}>{c.label}</button>
            ))}
          </div>
          {busy && <p className="hint">Ищу в OpenStreetMap…</p>}
          {error && <p className="warning">{error}</p>}
          {category && !busy && !error && s.results.length === 0 && <p className="hint">Поблизости ничего не найдено. Выберите точку ближе к городу или другую категорию.</p>}
          {backup && !busy && s.results.length > 0 && <p className="hint">Основной сервер OpenStreetMap занят: это список из запасного поиска, он может быть неполным.</p>}
          {s.results.length > 0 && (
            <div className="filters">
              <label>От маршрута
                <select value={maxMiles} onChange={(e) => setMaxMiles(+e.target.value)}>
                  <option value={0}>любое</option>
                  {[1, 5, 15, 30].map((m) => <option key={m} value={m}>до {m} миль</option>)}
                </select>
              </label>
              <label><input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} />бесплатно</label>
              {category === 'lodging' && <label><input type="checkbox" checked={starred} onChange={(e) => setStarred(e.target.checked)} />со звёздами</label>}
              <p className="hint">Показано {rows.length} из {s.results.length}. Рейтингов и цен в открытых данных почти нет: «бесплатно» отбирает только места с такой пометкой.</p>
            </div>
          )}
          <ul className="results">
            {rows.map(({ p, off }) => (
              <li key={p.id}>
                <button type="button" aria-current={selection.place?.id === p.id} onClick={() => open(p)}>
                  <span>
                    {p.name}
                    <small>{p.type}</small>
                  </span>
                  <small>
                    {formatMiles(miles(center, p.coords))} mi отсюда
                    <br />
                    {formatMiles(off)} mi от маршрута
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {!category && nearby.length > 0 && (
            <>
              <h3>Из Википедии в радиусе 10 км</h3>
              <ul className="wiki">
                {nearby.map((w) => (
                  <li key={w.title}>
                    <button
                      type="button"
                      disabled={!w.coords}
                      onClick={() => s.select({ coords: w.coords!, name: w.title, place: { id: `wiki/${w.title}`, name: w.title, category: 'culture', type: 'из Википедии', coords: w.coords!, wikipedia: `en:${w.title}` } })}
                    >
                      {w.image ? <img src={w.image} alt="" loading="lazy" /> : <span className="no-photo" />}
                      <span>{w.title}<small lang="en">{w.extract}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {!selection && s.favorites.length > 0 && (
        <section>
          <h3>Избранное</h3>
          <ul className="plain">
            {s.favorites.map((p) => (
              <li key={p.id}>
                <button type="button" className="link" onClick={() => s.select({ coords: p.coords, name: p.name, place: p })}>{p.name}</button>
                <button type="button" className="link danger" onClick={() => s.toggleFavorite(p)}>Убрать</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
