// Дневник живёт в IndexedDB: фотографии не помещаются в localStorage.
import { createStore, del, entries, set } from 'idb-keyval';
import { create } from 'zustand';
import type { LngLat } from './lib/geo';

export interface Entry {
  id: string;
  date: string;
  title: string;
  text: string;
  placeName?: string;
  coords?: LngLat;
  stopId?: string; // остановка маршрута, если запись сделана из её карточки
  tripId?: string; // поездка записи; у старых записей нет, они относятся к примеру
  photos: Blob[];
}

const db = createStore('road-trip-journal', 'entries');
const byDate = (a: Entry, b: Entry) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

const forTrip = (all: Entry[], id: string) => all.filter((e) => (e.tripId ?? 'demo') === id);

interface JournalState {
  all: Entry[];
  entries: Entry[]; // записи текущей поездки
  tripId: string;
  setTrip: (id: string | null) => void;
  error: string | null;
  load: () => Promise<void>;
  save: (entry: Entry) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
}

export const useJournal = create<JournalState>()((set_, get) => ({
  all: [],
  entries: [],
  tripId: 'demo',
  setTrip: (id) => set_((s) => ({ tripId: id ?? 'demo', entries: forTrip(s.all, id ?? 'demo') })),
  error: null,
  load: async () => {
    try {
      const all = await entries<string, Entry>(db);
      const list = all.map(([, v]) => v).sort(byDate);
      set_({ all: list, entries: forTrip(list, get().tripId) });
    } catch {
      set_({ error: 'Браузер не даёт открыть хранилище дневника. В приватном окне записи не сохраняются.' });
    }
  },
  save: async (entry) => {
    try {
      const stored = { ...entry, tripId: entry.tripId ?? get().tripId };
      await set(stored.id, stored, db);
      const list = [...get().all.filter((e) => e.id !== stored.id), stored].sort(byDate);
      set_({ all: list, entries: forTrip(list, get().tripId), error: null });
      return true;
    } catch {
      set_({ error: 'Запись не сохранилась: возможно, в браузере кончилось место.' });
      return false;
    }
  },
  remove: async (id) => {
    await del(id, db);
    const list = get().all.filter((e) => e.id !== id);
    set_({ all: list, entries: forTrip(list, get().tripId) });
  },
}));

/** Уменьшает фото перед сохранением. Если формат не читается, оставляет как есть. */
export async function shrinkPhoto(file: File, max = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.85));
  } catch {
    return file;
  }
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

export async function exportJournal(list: Entry[]): Promise<Blob> {
  const data = await Promise.all(list.map(async (e) => ({ ...e, photos: await Promise.all(e.photos.map(toDataUrl)) })));
  return new Blob([JSON.stringify({ version: 1, entries: data })], { type: 'application/json' });
}

export async function parseJournal(file: File): Promise<Entry[]> {
  const data = JSON.parse(await file.text());
  if (data.version !== 1 || !Array.isArray(data.entries)) throw new Error('Это не файл копии дневника.');
  return Promise.all(
    (data.entries as (Omit<Entry, 'photos'> & { photos: string[] })[]).map(async (e) => ({
      ...e,
      // Принимаем только встроенные картинки, чтобы файл не мог заставить страницу ходить по ссылкам.
      photos: await Promise.all(e.photos.filter((url) => url.startsWith('data:image/')).map(async (url) => (await fetch(url)).blob())),
    })),
  );
}
