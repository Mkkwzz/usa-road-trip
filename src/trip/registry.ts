// Список поездок пользователя. Лежит в IndexedDB: линии дорог длинные и не помещаются в localStorage.
import { createStore, get as idbGet, set as idbSet } from 'idb-keyval';
import { create } from 'zustand';
import { DEMO_TRIP } from './demo';
import type { Trip } from './model';

const db = createStore('road-trip-trips', 'trips');

interface RegistryState {
  trips: Trip[];
  ready: boolean;
  error: string | null;
  load: () => Promise<void>;
  save: (trip: Trip) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
}

async function write(trips: Trip[]) {
  await idbSet('list', trips, db);
}

export const useTrips = create<RegistryState>()((set, get) => ({
  trips: [],
  ready: false,
  error: null,
  load: async () => {
    try {
      set({ trips: (await idbGet<Trip[]>('list', db)) ?? [], ready: true });
    } catch {
      set({ ready: true, error: 'Браузер не даёт открыть хранилище поездок. В приватном окне свои поездки не сохраняются.' });
    }
  },
  save: async (trip) => {
    const trips = [...get().trips.filter((t) => t.id !== trip.id), trip];
    try {
      await write(trips);
      set({ trips, error: null });
      return true;
    } catch {
      set({ error: 'Поездка не сохранилась: в браузере кончилось место или хранилище закрыто.' });
      return false;
    }
  },
  remove: async (id) => {
    const trips = get().trips.filter((t) => t.id !== id);
    set({ trips });
    await write(trips).catch(() => {});
  },
}));

export const resolveTrip = (id: string | null): Trip | null => (id === 'demo' ? DEMO_TRIP : id ? (useTrips.getState().trips.find((t) => t.id === id) ?? null) : null);
