import { useEffect, useState } from 'react';
import { DAYS } from '../data/trip';
import { Finale } from './Finale';
import { PhotoCard } from './PhotoCard';
import { currentIndex } from './player';
import { useTour, useTourSettings } from './store';
import { dayAt, stateAtMile } from './timeline';

const SPEEDS = [0.5, 1, 2, 4];

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M7 5h4v14H7zM13 5h4v14h-4z';
const PREV = 'M6 6h2v12H6zM20 6v12l-10-6z';
const NEXT = 'M16 6h2v12h-2zM4 6l10 6-10 6z';

export function Cinema() {
  const active = useTour((s) => s.active);
  return active ? <Hud /> : null;
}

function Hud() {
  const timeline = useTour((s) => s.timeline)!;
  const content = useTour((s) => s.content);
  const status = useTour((s) => s.play.status);
  const atStop = useTour((s) => s.play.at !== null);
  const mile = useTour((s) => Math.floor(s.play.mile / 3) * 3);
  const index = useTour((s) => currentIndex(s.play));
  const free = useTour((s) => s.free);
  const panels = useTour((s) => s.panels);
  const mode = useTour((s) => s.mode);
  const settings = useTourSettings();
  const [banner, setBanner] = useState<string | null>(null);

  const stopDay = useTour((s) => (s.play.at === null ? null : (s.timeline?.stops[s.play.at]?.day ?? null)));
  const day = stopDay ?? dayAt(timeline, mile);
  const state = stateAtMile(timeline, mile);
  const finished = status === 'finished';
  const playing = status === 'playing';
  const tour = useTour.getState;

  useEffect(() => {
    if (!state) return;
    setBanner(state);
    const timer = window.setTimeout(() => setBanner(null), 2800);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, button, a, dialog')) return;
      if (e.code === 'Space') tour().toggle();
      else if (e.key === 'ArrowRight') tour().stopBy(1);
      else if (e.key === 'ArrowLeft') tour().stopBy(-1);
      else if (e.key === 'Escape') tour().exit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (finished && !panels) return <Finale />;

  const current = timeline.stops[index];

  return (
    <>
      <div className="tour-head">
        <strong>{mode === 'replay' ? 'My Journey Replay' : `День ${day}. ${DAYS[day - 1]?.title ?? ''}`}</strong>
        <span>
          {mode === 'replay' && `День ${day}, `}
          {state}, {Math.round(mile).toLocaleString('ru')} из {Math.round(timeline.total).toLocaleString('ru')} миль
        </span>
        <div className="tour-bar" aria-hidden="true">
          <i style={{ width: `${(mile / timeline.total) * 100}%` }} />
          {timeline.stops.map((s) => <b key={s.id} style={{ left: `${(s.mile / timeline.total) * 100}%` }} />)}
        </div>
      </div>
      {banner && !atStop && <p className="state-banner" role="status">{banner}</p>}
      {!panels && <PhotoCard />}
      {mode === 'replay' && !timeline.stops.length && <p className="tour-empty">Пока нет отмеченных мест с фотографиями. Отметьте посещённые остановки или добавьте записи в дневник.</p>}

      <div className="controls" role="toolbar" aria-label="Управление поездкой">
        <div className="controls-main">
          <button type="button" aria-label="Предыдущая остановка" title="Предыдущая остановка" onClick={() => tour().stopBy(-1)}><Icon d={PREV} /></button>
          <button type="button" className="play" aria-label={playing ? 'Пауза' : 'Продолжить'} title={playing ? 'Пауза' : 'Продолжить'} onClick={() => tour().toggle()}>
            <Icon d={playing ? PAUSE : PLAY} />
          </button>
          <button type="button" aria-label="Следующая остановка" title="Следующая остановка" onClick={() => tour().stopBy(1)}><Icon d={NEXT} /></button>
          {atStop && <button type="button" onClick={() => tour().skipStop()}>Пропустить</button>}
          {!atStop && current && content[current.id].photos.length > 0 && (
            <button type="button" onClick={() => tour().openPhoto(content[current.id].photos, 0, content[current.id].title)}>Фото: {content[current.id].title}</button>
          )}
          {free && !playing && <span className="hint">Карта свободна, нажмите «Продолжить»</span>}
        </div>
        <div className="controls-settings">
          <label>Скорость
            <select aria-label="Скорость" title="Скорость" value={settings.speed} onChange={(e) => useTourSettings.setState({ speed: +e.target.value })}>
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
          </label>
          <label>День
            <select aria-label="День" title="День" value={day} onChange={(e) => tour().jumpDay(+e.target.value)}>
              {timeline.days.map((d) => <option key={d.n} value={d.n}>{d.n}</option>)}
            </select>
          </label>
          <label>Остановка
            <select aria-label="Длительность остановки" title="Длительность остановки" value={settings.auto ? settings.seconds : 0} onChange={(e) => {
              const seconds = +e.target.value;
              useTourSettings.setState(seconds ? { auto: true, seconds } : { auto: false });
              if (!seconds) tour().skipStop();
            }}>
              <option value={0}>без фото</option>
              {[3, 5, 8, 12].map((s) => <option key={s} value={s}>{s} с</option>)}
            </select>
          </label>
          <button type="button" aria-pressed={panels} onClick={() => useTour.setState({ panels: !panels })}>Разделы</button>
          <button type="button" onClick={() => tour().exit()}>Выйти</button>
        </div>
      </div>
    </>
  );
}
