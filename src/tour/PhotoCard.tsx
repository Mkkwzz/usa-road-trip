import { useEffect, useState } from 'react';
import { isBad, markBad, preload } from './preload';
import { useTour, useTourSettings, type Shot } from './store';

/** Карточка фотоостановки. Сломанное фото заменяется следующим, а если их нет — остановка пропускается. */
export function PhotoCard() {
  const index = useTour((s) => s.play.at);
  const next = useTour((s) => s.play.next);
  const timeline = useTour((s) => s.timeline);
  const content = useTour((s) => s.content);
  const seconds = useTourSettings((s) => s.seconds);
  const [failed, setFailed] = useState(0);

  // Заранее грузим две следующие остановки.
  useEffect(() => {
    timeline?.stops.slice(next, next + 2).forEach((s) => content[s.id]?.photos.slice(0, 2).forEach((p) => preload(p.url)));
  }, [timeline, content, next]);

  const stop = index === null ? undefined : timeline?.stops[index];
  const data = stop && content[stop.id];
  const shots = data?.photos.filter((p) => !isBad(p.url)) ?? [];
  const hasText = !!data?.fact;

  // Нет ни одной рабочей фотографии: не держим пустую карточку.
  useEffect(() => {
    if (data && data.photos.length > 0 && shots.length === 0) useTour.getState().skipStop();
  }, [data, shots.length, failed]);

  if (!stop || !data || (!shots.length && (data.photos.length > 0 || !hasText))) return null;

  return <Card key={stop.id} title={data.title} place={data.place} fact={data.fact} day={stop.day} shots={shots} total={seconds * 1000} onFail={(url) => { markBad(url); setFailed((n) => n + 1); }} />;
}

function Card({ title, place, fact, day, shots, total, onFail }: {
  title: string; place: string; fact: string; day: number; shots: Shot[]; total: number; onFail: (url: string) => void;
}) {
  const left = useTour((s) => Math.ceil(s.play.left / 100) * 100);
  const passed = Math.max(0, Math.min(1, 1 - left / total));
  // За время остановки показываем до двух кадров.
  const shot = shots[shots.length > 1 && passed > 0.55 ? 1 : 0];

  return (
    <figure className={left <= 450 ? 'photo-card leaving' : 'photo-card'}>
      {shot && (
        <button type="button" className="photo-frame" aria-label="Открыть фото на весь экран" onClick={() => useTour.getState().openPhoto(shots, shots.indexOf(shot), title)}>
          <img key={shot.url} src={shot.url} alt={title} onError={() => onFail(shot.url)} />
          <span className="photo-title">
            <strong>{title}</strong>
            <small>{[place, `день ${day}`].filter(Boolean).join(', ')}</small>
          </span>
        </button>
      )}
      <figcaption>
        {!shot && <strong>{title}</strong>}
        {fact && <p>{fact}</p>}
        {shot?.creditUrl ? <a href={shot.creditUrl} target="_blank" rel="noreferrer">{shot.credit}</a> : <small>{shot?.credit}</small>}
        {shot?.licenseUrl && <a href={shot.licenseUrl} target="_blank" rel="noreferrer">Условия лицензии</a>}
      </figcaption>
      <progress max={1} value={passed} aria-label="Длительность остановки" />
    </figure>
  );
}
