import { useMemo, useState } from 'react';
import { STOPS, STATE_NAMES } from '../data/trip';
import { activeDays } from '../data/route';
import { plural } from '../lib/geo';
import { useStore } from '../store';
import { Credits } from '../components/Credits';
import { useTour } from './store';

/** Финальная сцена. Для плана показывает задуманное, для replay — только подтверждённое. */
export function Finale() {
  const mode = useTour((s) => s.mode);
  const timeline = useTour((s) => s.timeline)!;
  const content = useTour((s) => s.content);
  const visited = useStore((s) => s.visitedStops);
  const doneDays = useStore((s) => s.doneDays);
  const [hidden, setHidden] = useState(false);

  const data = useMemo(() => {
    const replay = mode === 'replay';
    const days = activeDays(useStore.getState());
    const states = replay ? [...new Set(visited.map((id) => STATE_NAMES[STOPS[id].state]))] : [...new Set(timeline.states.map((s) => s.name))];
    const distance = replay ? days.filter((d) => doneDays.includes(d.n)).reduce((sum, d) => sum + d.drive.miles, 0) : timeline.total;
    const sights = timeline.stops.map((s) => content[s.id].title);
    const shots = timeline.stops.flatMap((s) => (content[s.id].photos[0] ? [{ ...content[s.id].photos[0], title: content[s.id].title }] : []));
    return { replay, states, distance: Math.round(distance), sights, shots };
  }, [mode, timeline, content, visited, doneDays]);

  if (hidden) {
    return <button type="button" className="finale-back" onClick={() => setHidden(false)}>Вернуть итоги</button>;
  }

  return (
    <section className="finale" aria-labelledby="finale-title">
      <h2 id="finale-title" lang="en">YOUR JOURNEY IS COMPLETE</h2>
      <p>{data.replay ? 'Это ваши отметки и ваши воспоминания.' : 'Так выглядит поездка по плану. Настоящий итог соберётся из ваших отметок и дневника.'}</p>
      <dl className="finale-numbers">
        <div><dd>{data.distance.toLocaleString('ru')}</dd><dt>{plural(data.distance, 'миля', 'мили', 'миль').replace(/^.*\s(?=\S+$)/, '')} {data.replay ? 'в пройденные дни' : 'по дорогам'}</dt></div>
        <div><dd>{data.states.length}</dd><dt>{data.states.join(', ') || 'штаты пока не отмечены'}</dt></div>
        <div><dd>{data.sights.length}</dd><dt>{plural(data.sights.length, 'фотоостановка', 'фотоостановки', 'фотоостановок').replace(/^\S+ /, '')}</dt></div>
      </dl>
      <ul className="finale-photos">
        {data.shots.map((shot, i) => (
          <li key={shot.url} style={{ animationDelay: `${Math.min(i, 20) * 70}ms` }}>
            <button type="button" onClick={() => useTour.getState().openPhoto(data.shots, i, shot.title)}>
              <img src={shot.url.replace(/\/1280px-/, '/330px-')} alt={shot.title} loading="lazy" onError={(e) => (e.currentTarget.closest('li')!.hidden = true)} />
            </button>
          </li>
        ))}
      </ul>
      <p className="finale-sights">{data.sights.join(', ')}</p>
      <div><Credits /></div>
      <div className="actions">
        <button type="button" className="primary" onClick={() => useTour.getState().resume()}>Смотреть сначала</button>
        <button type="button" onClick={() => setHidden(true)}>Весь маршрут на карте</button>
        <button type="button" onClick={() => useTour.getState().exit()}>Закрыть</button>
      </div>
    </section>
  );
}
