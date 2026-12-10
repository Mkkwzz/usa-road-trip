import { useMemo, useState } from 'react';
import { hasPhotos } from '../data/photos';
import { STOPS } from '../data/trip';
import { groupConfigured } from '../group/config';
import { useGroup } from '../group/store';
import { useTour } from '../tour/store';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'без даты');

export function GroupShared() {
  const g = useGroup();
  const [stopId, setStopId] = useState('');
  const [consent, setConsent] = useState(true);
  const [author, setAuthor] = useState('');

  const names = useMemo(() => new Map(g.members.map((m) => [m.user_id, m.name])), [g.members]);
  const stops = useMemo(() => Object.values(STOPS).filter((s) => hasPhotos(s.id)).sort((a, b) => a.name.localeCompare(b.name)), []);
  const shown = g.photos.filter((p) => !author || p.author_id === author);
  const images = shown.filter((p) => p.kind === 'photo' && p.url).map((p) => ({ url: p.url!, credit: `Фото: ${names.get(p.author_id) ?? 'участник'}` }));

  if (!groupConfigured || !g.user || !g.activeId) {
    return (
      <>
        <h2>Общие фото</h2>
        <p className="hint">Сначала войдите в группу на вкладке «Друзья».</p>
      </>
    );
  }

  return (
    <>
      <h2>Общие фото</h2>
      {g.busy && <p className="hint" role="status">{g.busy}…</p>}
      {g.error && <p className="warning" role="alert">{g.error}</p>}
      {g.notice && <p className="tip" role="status">{g.notice}</p>}

      <form className="entry-form" onSubmit={(e) => e.preventDefault()}>
        <label>Место (если на фото нет геометки)
          <select value={stopId} onChange={(e) => setStopId(e.target.value)}>
            <option value="">определить по фото</option>
            {stops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="check-inline"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Можно использовать в общих роликах</label>
        <label>Фото и видео
          <input type="file" accept="image/*,video/mp4,video/quicktime,video/webm" multiple disabled={!!g.busy}
            onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void g.upload(files, { stopId: stopId || undefined, consent }); }} />
        </label>
        <p className="hint">Фото сжимаются, место и время берутся из снимка и сохраняются отдельно. Видео до 50 МБ.</p>
      </form>

      <label className="search-line">Чьи
        <select value={author} onChange={(e) => setAuthor(e.target.value)}>
          <option value="">все</option>
          {g.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
        </select>
      </label>
      {shown.length === 0 && <p className="hint">Пока пусто. Загрузите первое фото.</p>}
      <ul className="gallery">
        {shown.map((p) => (
          <li key={p.id}>
            {p.kind === 'photo' && p.url ? (
              <button type="button" onClick={() => useTour.getState().openPhoto(images, images.findIndex((x) => x.url === p.url), p.stop_id ? STOPS[p.stop_id]?.name ?? 'Фото' : 'Фото группы')}>
                <img src={p.url} alt={p.caption || 'Фото группы'} loading="lazy" />
                <span>{names.get(p.author_id) ?? 'участник'}, {when(p.taken_at)}</span>
              </button>
            ) : (
              <a className="video-tile" href={p.url} target="_blank" rel="noreferrer">Видео<span>{names.get(p.author_id) ?? 'участник'}, {when(p.taken_at)}</span></a>
            )}
            {p.author_id === g.user?.id && (
              <button type="button" className="link danger" onClick={() => window.confirm('Удалить файл из группы?') && void g.removePhoto(p)}>Удалить</button>
            )}
            {p.lat === null && !p.stop_id && <small>Нет места: в ролик не попадёт</small>}
          </li>
        ))}
      </ul>
    </>
  );
}
