import { useEffect, useState, type FormEvent } from 'react';
import { milesText } from '../lib/geo';
import { formatHours } from '../services/routing';
import { useStore } from '../store';
import { daysFromBreaks } from '../trip/build';
import { useDraft } from '../trip/draft';
import type { StopKind } from '../trip/model';

const KINDS: Record<StopKind, string> = { city: 'Город', park: 'Парк', nature: 'Природа', landmark: 'Достопримечательность', beach: 'Пляж', airport: 'Аэропорт' };

export function TripBuilder() {
  const d = useDraft();
  const editing = useStore((s) => s.editing);
  const [query, setQuery] = useState('');

  // Черновик открывается заново, только если выбрана другая поездка или его ещё не начинали.
  useEffect(() => {
    if (d.start === '' || d.editing !== editing) d.open(editing);
    return () => d.patch({ picking: false });
  }, [editing]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void d.search(query);
  };

  const seq = [...d.stops.map((s) => s.id), ...(d.roundTrip && d.stops.length ? [d.stops[0].id] : [])];
  const groups = d.legs && seq.length > 1 ? daysFromBreaks(seq.length, d.breaks) : [];
  const stopAt = (i: number) => d.stops.find((s) => s.id === seq[i])!;
  const dayStats = (g: number[]) => {
    const legs = (d.legs ?? []).slice(g[0], g[g.length - 1]);
    return { miles: legs.reduce((a, l) => a + l.miles, 0), hours: legs.reduce((a, l) => a + l.hours, 0), approx: legs.some((l) => l.approx) };
  };
  const totalMiles = groups.reduce((sum, g) => sum + dayStats(g).miles, 0);
  const canPlan = d.stops.length >= 2 || (d.roundTrip && d.stops.length === 1);

  const build = async () => {
    const id = await d.build();
    if (id) useStore.getState().activateTrip(id);
  };

  return (
    <>
      <h2>{editing ? 'Править поездку' : 'Новая поездка'}</h2>
      <p className="lead">Добавьте города и места в нужном порядке. Сайт сам проложит дороги, разобьёт путь по дням, найдёт фото и описания.</p>
      {d.error && <p className="warning" role="alert">{d.error}</p>}
      {d.notice && <p className="tip" role="status">{d.notice}</p>}

      <div className="entry-form">
        <label>Название<input value={d.name} maxLength={60} placeholder="Например, Чикаго — Йеллоустоун" onChange={(e) => d.patch({ name: e.target.value })} /></label>
        <div className="date-grid">
          <label>Первый день<input type="date" value={d.start} onChange={(e) => d.patch({ start: e.target.value })} /></label>
          <label>Человек<input type="number" min={1} max={12} value={d.people} onChange={(e) => d.patch({ people: Math.max(1, +e.target.value || 1) })} /></label>
          <label>Часов в день<input type="number" min={2} max={14} value={d.maxHours} onChange={(e) => d.patch({ maxHours: Math.max(2, Math.min(14, +e.target.value || 8)), legs: null, breaks: [] })} /></label>
        </div>
      </div>

      <h3>Остановки</h3>
      <form className="add-row" onSubmit={submit}>
        <label>Найти место<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Город, парк или достопримечательность" /></label>
        <button type="submit" disabled={!!d.busy}>Найти</button>
      </form>
      <div className="actions">
        <button type="button" aria-pressed={d.picking} onClick={() => d.patch({ picking: !d.picking })}>{d.picking ? 'Нажмите на карту…' : 'Выбрать на карте'}</button>
      </div>
      {d.busy && <p className="hint" role="status">{d.busy}…</p>}
      {d.hits.length > 0 && (
        <ul className="results">
          {d.hits.map((h, i) => (
            <li key={`${h.coords}-${i}`}>
              <button type="button" onClick={() => { d.add(h); setQuery(''); }}>
                <span>{h.name}<small>{h.detail}</small></span>
                <small>добавить</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {d.stops.length === 0 && <p className="hint">Начните с точки старта. Потом добавляйте остановки по порядку, как поедете.</p>}
      <ol className="draft-stops">
        {d.stops.map((s, i) => (
          <li key={s.id}>
            <span className="num" aria-hidden="true">{i + 1}</span>
            <div className="draft-main">
              <strong>{s.name}</strong>
              <small>{s.state}, {KINDS[s.kind]}</small>
              {d.legs && i > 0 && i < seq.length - 1 && (
                <label className="check-inline"><input type="checkbox" checked={d.breaks.includes(i)} onChange={() => d.toggleBreak(i)} />Ночёвка здесь</label>
              )}
              <details>
                <summary>Изменить</summary>
                <label>Название<input value={s.name} onChange={(e) => d.edit(i, { name: e.target.value })} /></label>
                <label>Тип
                  <select value={s.kind} onChange={(e) => d.edit(i, { kind: e.target.value as StopKind })}>
                    {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label>Национальный парк, если место внутри<input value={s.park ?? ''} onChange={(e) => d.edit(i, { park: e.target.value || undefined })} placeholder="например, Yosemite" /></label>
                <label>Заметка<input value={s.note} onChange={(e) => d.edit(i, { note: e.target.value })} /></label>
              </details>
            </div>
            <span className="draft-buttons">
              <button type="button" onClick={() => d.move(i, -1)} disabled={i === 0} aria-label={`Поднять: ${s.name}`}>↑</button>
              <button type="button" onClick={() => d.move(i, 1)} disabled={i === d.stops.length - 1} aria-label={`Опустить: ${s.name}`}>↓</button>
              <button type="button" onClick={() => d.remove(i)} aria-label={`Убрать: ${s.name}`}>×</button>
            </span>
          </li>
        ))}
      </ol>
      {d.stops.length > 0 && (
        <label className="check-inline"><input type="checkbox" checked={d.roundTrip} onChange={(e) => d.patch({ roundTrip: e.target.checked, legs: null, breaks: [] })} />Вернуться в первую точку</label>
      )}

      <h3>Дни</h3>
      <div className="actions">
        <button type="button" disabled={!canPlan || !!d.busy} onClick={() => void d.planDays()}>{d.legs ? 'Подобрать дни заново' : 'Подобрать дни'}</button>
      </div>
      {!d.legs && <p className="hint">Нажмите, чтобы узнать время в пути и разбить маршрут по дням с лимитом {d.maxHours} ч. Потом можно вручную отметить, где ночевать. Если не подбирать, вся поездка будет одним днём.</p>}
      {groups.length > 0 && (
        <>
          <p className="hint">Всего около {milesText(totalMiles)}, {groups.length} дн.</p>
          {groups.some((g) => dayStats(g).hours > d.maxHours + 0.01) && <p className="warning">Между некоторыми соседними остановками больше {d.maxHours} часов пути. Добавьте остановку или ночёвку по дороге, чтобы день стал короче.</p>}
          <ol className="draft-days">
            {groups.map((g, k) => {
              const st = dayStats(g);
              return (
                <li key={`${g[0]}-${g[g.length - 1]}`} className={st.hours > 9 ? 'long' : ''}>
                  <strong>День {k + 1}: {stopAt(g[0]).name} → {stopAt(g[g.length - 1]).name}</strong>
                  <small>{milesText(st.miles)}, {formatHours(st.hours)} за рулём{st.approx ? ', приблизительно' : ''}{st.hours > 9 ? '. Длинный день для одного водителя' : ''}</small>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <div className="actions">
        <button type="button" className="primary" disabled={!canPlan || !!d.busy} onClick={() => void build()}>{editing ? 'Сохранить изменения' : 'Построить поездку'}</button>
        <button type="button" onClick={() => useStore.getState().set({ tab: 'trips', editing: null })}>Отмена</button>
      </div>
      {d.progress && (
        <div role="status">
          <progress max={d.progress.total} value={d.progress.done} aria-label={d.progress.label} />
          <p className="hint">{d.progress.label}: {d.progress.done} из {d.progress.total}. Это занимает от нескольких секунд до минуты.</p>
        </div>
      )}
      <p className="hint">Фото подбираются автоматически рядом с точкой из Wikimedia Commons. Они могут оказаться неточными, поэтому у каждого есть автор и ссылка. Если дорогу построить не удалось, на карте будет прямая линия с пометкой.</p>
    </>
  );
}
