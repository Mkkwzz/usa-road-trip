import exifr from 'exifr';
import { useEffect, useState, type FormEvent } from 'react';
import { exportJournal, parseJournal, shrinkPhoto, useJournal, type Entry } from '../journal';
import { formatCoords, miles, type LngLat } from '../lib/geo';
import { stateAt } from '../services/states';
import { useStore } from '../store';

const today = () => new Date().toLocaleDateString('sv');

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url ? <img src={url} alt={alt} /> : null;
}

export function JournalTab() {
  const { entries, save, remove, error } = useJournal();
  const selection = useStore((s) => s.selection);
  const [title, setTitle] = useState(selection?.name ?? '');
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [coords, setCoords] = useState<LngLat | undefined>(selection?.coords);
  const [stopId, setStopId] = useState(selection?.stopId);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    if (selection) {
      setCoords(selection.coords);
      setStopId(selection.stopId);
      setTitle((t) => t || selection.name || '');
    }
  }, [selection?.coords[0], selection?.coords[1]]);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setNote(null);
    const list = [...files];
    // Координаты и дату берём из самого снимка, если они там есть.
    for (const file of list) {
      const gps = await exifr.gps(file).catch(() => undefined);
      if (gps && Number.isFinite(gps.longitude)) {
        setCoords([gps.longitude, gps.latitude]);
        // Геометка фото важнее выбранной остановки, если они расходятся.
        if (selection?.stopId && miles(selection.coords, [gps.longitude, gps.latitude]) > 2) setStopId(undefined);
        const meta = await exifr.parse(file, ['DateTimeOriginal']).catch(() => undefined);
        if (meta?.DateTimeOriginal instanceof Date) setDate(meta.DateTimeOriginal.toLocaleDateString('sv'));
        setNote('Место и дата взяты из фотографии.');
        break;
      }
    }
    const small = await Promise.all(list.map((f) => shrinkPhoto(f)));
    setPhotos((p) => [...p, ...small]);
    setBusy(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const entry: Entry = {
      id: crypto.randomUUID(),
      date,
      title: title.trim() || 'Без названия',
      text: text.trim(),
      coords,
      stopId,
      placeName: coords ? stateAt(coords) : undefined,
      photos,
    };
    if (await save(entry)) {
      setTitle('');
      setText('');
      setPhotos([]);
      setNote('Запись сохранена.');
    }
  };

  const download = async () => {
    const url = URL.createObjectURL(await exportJournal(entries));
    const a = document.createElement('a');
    a.href = url;
    a.download = `road-trip-journal-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const list = await parseJournal(file);
      for (const entry of list) await save(entry);
      setNote(`Восстановлено записей: ${list.length}.`);
    } catch {
      setNote('Не удалось прочитать файл. Нужна копия, скачанная из этого дневника.');
    }
  };

  return (
    <>
      <h2>Дневник поездки</h2>
      <p className="lead">Записи и фотографии хранятся только в этом браузере. Время от времени скачивайте копию.</p>

      <form className="entry-form" onSubmit={submit}>
        <label>Название<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Закат у Mather Point" /></label>
        <label>Дата<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Что запомнилось<textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} /></label>
        <label>Фотографии<input type="file" accept="image/*" multiple onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></label>
        {photos.length > 0 && <div className="thumbs">{photos.map((p, i) => <Photo key={i} blob={p} alt={`Фото ${i + 1}`} />)}</div>}
        <p className="hint">{coords ? `Место: ${formatCoords(coords)}` : 'Нажмите на карту или добавьте фото с геометкой, чтобы привязать запись к месту.'}</p>
        <button type="submit" className="primary" disabled={busy || (!title.trim() && !text.trim() && !photos.length)}>
          {busy ? 'Обрабатываю фото…' : 'Сохранить запись'}
        </button>
      </form>
      {note && <p className="tip">{note}</p>}
      {error && <p className="warning">{error}</p>}

      <h3>Хронология</h3>
      {entries.length === 0 && <p className="hint">Пока пусто. Первую запись можно сделать ещё до поездки: например, о том, чего вы ждёте больше всего.</p>}
      <ol className="timeline">
        {entries.map((e) => (
          <li key={e.id}>
            <time dateTime={e.date}>{new Date(e.date).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>
            <h4>{e.title}</h4>
            {e.placeName && <small>{e.placeName}</small>}
            {e.text && <p>{e.text}</p>}
            {e.photos.length > 0 && <div className="thumbs">{e.photos.map((p, i) => <Photo key={i} blob={p} alt={`${e.title}, фото ${i + 1}`} />)}</div>}
            <div className="entry-actions">
              {e.coords && (
                <button type="button" className="link" onClick={() => useStore.getState().set({ selection: { coords: e.coords!, name: e.title, place: { id: `memory/${e.id}`, name: e.title, category: 'photo', type: 'воспоминание', coords: e.coords! } } })}>
                  Показать на карте
                </button>
              )}
              <button type="button" className="link danger" onClick={() => (confirming === e.id ? void remove(e.id) : setConfirming(e.id))}>
                {confirming === e.id ? 'Точно удалить?' : 'Удалить'}
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button type="button" onClick={download} disabled={!entries.length}>Скачать копию</button>
        <label className="file-button">Восстановить из копии<input type="file" accept="application/json,.json" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
    </>
  );
}
