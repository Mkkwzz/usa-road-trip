import { useRef, useState } from 'react';
import { milesText } from '../lib/geo';
import { useStore } from '../store';
import { current } from '../trip/current';
import { DEMO_TRIP } from '../trip/demo';
import type { Trip } from '../trip/model';
import { useTrips } from '../trip/registry';

const total = (t: Trip) => t.days.reduce((sum, d) => sum + d.drive.miles, 0);

/** Копия с новым id. Замены маршрута из примера в копию не переносим. */
export const copyOf = (trip: Trip, name = `Моя поездка по мотивам: ${trip.name}`): Trip => ({
  ...trip, id: crypto.randomUUID(), name, subtitle: '', builtin: false, alternatives: [], flights: [], createdAt: Date.now(),
});

function validTrip(x: unknown): x is Trip {
  const t = x as Trip;
  return !!t && typeof t.name === 'string' && typeof t.stops === 'object' && Array.isArray(t.days) && t.days.every((d) => Array.isArray(d?.drive?.line) && Array.isArray(d?.stops));
}

export function TripsTab() {
  const trips = useTrips((s) => s.trips);
  const error = useTrips((s) => s.error);
  const { set, activateTrip } = useStore.getState();
  const [note, setNote] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const open = (id: string) => activateTrip(id);

  const duplicate = async (trip: Trip) => {
    const copy = copyOf(trip);
    if (await useTrips.getState().save(copy)) activateTrip(copy.id);
  };

  const remove = async (trip: Trip) => {
    if (!window.confirm(`Удалить поездку «${trip.name}»? Отметки и фото дневника этой поездки останутся в браузере, но будут не видны.`)) return;
    if (current.id === trip.id) activateTrip(null);
    await useTrips.getState().remove(trip.id);
  };

  const download = (trip: Trip) => {
    const blob = new Blob([JSON.stringify({ format: 'usa-road-trip', version: 1, trip })], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trip.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const upload = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.format !== 'usa-road-trip' || !validTrip(data.trip)) throw new Error('bad');
      const trip: Trip = { ...data.trip, id: crypto.randomUUID(), builtin: false, createdAt: Date.now() };
      if (await useTrips.getState().save(trip)) {
        setNote(`Поездка «${trip.name}» загружена.`);
        activateTrip(trip.id);
      }
    } catch {
      setNote('Не удалось прочитать файл. Нужен файл поездки, скачанный на этом сайте.');
    }
  };

  const row = (trip: Trip) => (
    <li key={trip.id} className={current.id === trip.id ? 'active-trip' : ''}>
      <strong>{trip.name}</strong>
      <small>{trip.subtitle || `${trip.days.length} дн., ${milesText(total(trip))}`}</small>
      <span className="trip-actions">
        <button type="button" onClick={() => open(trip.id)} disabled={current.id === trip.id}>{current.id === trip.id ? 'Открыта' : 'Открыть'}</button>
        {!trip.builtin && <button type="button" onClick={() => set({ tab: 'builder', editing: trip.id })}>Изменить</button>}
        <button type="button" onClick={() => void duplicate(trip)}>Сделать копию</button>
        {!trip.builtin && <button type="button" onClick={() => download(trip)}>Скачать файл</button>}
        {!trip.builtin && <button type="button" className="link danger" onClick={() => void remove(trip)}>Удалить</button>}
      </span>
    </li>
  );

  return (
    <>
      <h2>Мои поездки</h2>
      {error && <p className="warning" role="alert">{error}</p>}
      {note && <p className="tip" role="status">{note}</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={() => set({ tab: 'builder', editing: null })}>Создать поездку</button>
        <button type="button" onClick={() => file.current?.click()}>Загрузить из файла</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <ul className="trip-list">
        {trips.map(row)}
        {row(DEMO_TRIP)}
      </ul>
      <p className="hint">Поездки лежат только в этом браузере. Чтобы перенести на другое устройство, скачайте файл поездки и загрузите его там. Отметки, дневник и бюджет в файл не входят.</p>
    </>
  );
}
