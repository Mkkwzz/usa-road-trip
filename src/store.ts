import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { activeDays, coordsOf, type RouteFlags } from './data/route';
import type { LngLat } from './lib/geo';
import { insertIndex } from './lib/insert';
import { useJournal } from './journal';
import { EMPTY_TRIP, setCurrentTrip } from './trip/current';
import { resolveTrip } from './trip/registry';
import { useTour } from './tour/store';
import type { Category, Place } from './services/places';
import { road, type RoadResult } from './services/routing';

export type Mode = 'trip' | 'wt' | 'group';
export type Tab = 'route' | 'explore' | 'progress' | 'journal' | 'plan' | 'wtstart' | 'wtmoney' | 'wtfaq' | 'people' | 'shared' | 'video' | 'split' | 'trips' | 'builder';
export type MapMode = 'satellite' | 'terrain' | 'streets' | '3d';

/** Что сейчас выбрано на карте. */
export interface Selection {
  coords: LngLat;
  name?: string;
  stopId?: string;
  place?: Place;
}

/** То, что принадлежит конкретной поездке и подменяется при её смене. */
export interface Scoped extends RouteFlags {
  visitedStops: string[];
  visitedAt: Record<string, string>;
  doneDays: number[];
  favorites: Place[];
  visitedPlaces: Place[];
  added: Record<number, Place[]>;
  checked: string[];
  spent: Record<string, number>;
  planned: Record<string, number>;
  mpg: number;
  gasPrice: number;
}

const SCOPED_KEYS = ['visitedStops', 'visitedAt', 'doneDays', 'favorites', 'visitedPlaces', 'added', 'checked', 'spent', 'planned', 'mpg', 'gasPrice', 'tiogaClosed', 'skipDeathValley'] as const;

export const freshScoped = (): Scoped => ({
  visitedStops: [], visitedAt: {}, doneDays: [], favorites: [], visitedPlaces: [], added: {}, checked: [], spent: {}, planned: {},
  mpg: 25, gasPrice: 4.17, tiogaClosed: false, skipDeathValley: false,
});

const pickScoped = (s: Scoped): Scoped => Object.fromEntries(SCOPED_KEYS.map((k) => [k, s[k]])) as unknown as Scoped;

interface Saved extends RouteFlags {
  tripId: string | null; // null — поездка не выбрана, показывается приветствие
  byTrip: Record<string, Scoped>;
  mapMode: MapMode;
  mode: Mode;
  fog: boolean;
  visitedStops: string[];
  visitedAt: Record<string, string>; // id остановки → дата отметки (ГГГГ-ММ-ДД или пусто)
  doneDays: number[];
  favorites: Place[];
  visitedPlaces: Place[];
  added: Record<number, Place[]>; // свои остановки по дням
  checked: string[];
  planned: Record<string, number>;
  spent: Record<string, number>;
  mpg: number;
  gasPrice: number;
}

interface State extends Saved {
  tab: Tab;
  panelOpen: boolean;
  selectedDay: number | null;
  editing: string | null; // id поездки, которую правят в конструкторе
  selection: Selection | null;
  detour: (RoadResult & { from: LngLat }) | null;
  results: Place[];
  wanted: Category | null; // категорию поиска попросили из другого раздела
  customRoads: Record<number, RoadResult>;
  customError: string | null;

  set: (patch: Partial<State>) => void;
  selectDay: (n: number | null) => void;
  select: (selection: Selection | null) => void;
  toggleStop: (id: string) => void;
  toggleDayDone: (n: number) => void;
  toggleFavorite: (place: Place) => void;
  toggleVisitedPlace: (place: Place) => void;
  toggleChecked: (id: string) => void;
  addToDay: (n: number, place: Place) => void;
  removeFromDay: (n: number, id: string) => void;
  rebuildDay: (n: number) => Promise<void>;
  activateTrip: (id: string | null) => void;
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const togglePlace = (list: Place[], place: Place) =>
  list.some((p) => p.id === place.id) ? list.filter((p) => p.id !== place.id) : [...list, place];

export function markStop(s: { visitedStops: string[]; visitedAt: Record<string, string> }, id: string, today: string) {
  const visitedAt = { ...s.visitedAt };
  if (s.visitedStops.includes(id)) delete visitedAt[id];
  else visitedAt[id] = today;
  return { visitedStops: toggle(s.visitedStops, id), visitedAt };
}

/** Старые отметки без даты остаются отметками, дата у них пустая. */
export function withVisitDates(saved: unknown) {
  const s = saved as { visitedStops?: string[]; visitedAt?: Record<string, string> };
  return { ...s, visitedAt: { ...Object.fromEntries((s.visitedStops ?? []).map((id) => [id, ''])), ...s.visitedAt } };
}

/** Тот, кто пользовался сайтом раньше, видел пример: его отметки остаются за примером. */
export function migrateSaved(saved: unknown, version: number) {
  const dated = withVisitDates(saved);
  return version < 2 ? { ...dated, tripId: 'demo', byTrip: {} } : dated;
}

/** Положение на профиле высот. Отдельно, потому что меняется при каждом движении мыши. */
export const useCursor = create<{ at: LngLat | null }>()(() => ({ at: null }));

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      tripId: null,
      byTrip: {},
      mapMode: '3d',
      mode: 'trip',
      fog: true,
      visitedAt: {},
      tiogaClosed: false,
      skipDeathValley: false,
      visitedStops: [],
      doneDays: [],
      favorites: [],
      visitedPlaces: [],
      added: {},
      checked: [],
      spent: {},
      planned: {},
      mpg: 25,
      gasPrice: 4.17,

      tab: 'route',
      panelOpen: true,
      selectedDay: null,
      editing: null,
      selection: null,
      detour: null,
      results: [],
      wanted: null,
      customRoads: {},
      customError: null,

      set: (patch) => set(patch),
      selectDay: (n) => set({ selectedDay: n, selection: null, detour: null, results: [] }),
      select: (selection) =>
        set(selection ? { selection, detour: null, results: [], tab: 'explore', mode: 'trip', panelOpen: true } : { selection: null, detour: null, results: [] }),
      toggleStop: (id) => set((s) => markStop(s, id, new Date().toLocaleDateString('sv'))),
      toggleDayDone: (n) => set((s) => ({ doneDays: toggle(s.doneDays, n) })),
      toggleFavorite: (place) => set((s) => ({ favorites: togglePlace(s.favorites, place) })),
      toggleVisitedPlace: (place) => set((s) => ({ visitedPlaces: togglePlace(s.visitedPlaces, place) })),
      toggleChecked: (id) => set((s) => ({ checked: toggle(s.checked, id) })),

      addToDay: (n, place) => {
        const current = get().added[n] ?? [];
        if (current.some((p) => p.id === place.id)) return;
        set((s) => ({ added: { ...s.added, [n]: [...current, place] } }));
        void get().rebuildDay(n);
      },
      removeFromDay: (n, id) => {
        set((s) => ({ added: { ...s.added, [n]: (s.added[n] ?? []).filter((p) => p.id !== id) } }));
        void get().rebuildDay(n);
      },
      activateTrip: (id) => {
        const s = get();
        const byTrip = s.tripId ? { ...s.byTrip, [s.tripId]: pickScoped(s) } : s.byTrip;
        const trip = resolveTrip(id);
        const next = trip && id ? (byTrip[id] ?? freshScoped()) : freshScoped();
        useTour.getState().exit();
        setCurrentTrip(trip ?? EMPTY_TRIP);
        useJournal.getState().setTrip(trip ? id : null);
        set({
          ...next, byTrip, tripId: trip ? id : null,
          selectedDay: null, selection: null, detour: null, results: [], customRoads: {}, customError: null, wanted: null,
          tab: 'route', mode: 'trip', panelOpen: true,
        });
        for (const [day, list] of Object.entries(next.added)) if (list.length) void get().rebuildDay(+day);
      },
      rebuildDay: async (n) => {
        const extras = get().added[n] ?? [];
        const drop = () => {
          set((s) => ({ customRoads: Object.fromEntries(Object.entries(s.customRoads).filter(([k]) => +k !== n)) }));
        };
        set({ customError: null });
        if (!extras.length) {
          drop();
          return;
        }
        const day = activeDays(get())[n - 1];
        const points = day.stops.map(coordsOf);
        // Кольцевые дни возвращаются в точку старта.
        if (day.drive.line.length && points.length > 1) {
          const end = day.drive.line[day.drive.line.length - 1];
          const last = points[points.length - 1];
          if (Math.abs(end[0] - last[0]) + Math.abs(end[1] - last[1]) > 0.02) points.push(points[0]);
        }
        for (const place of extras) points.splice(insertIndex(points, place.coords), 0, place.coords);
        try {
          const result = await road(points);
          set((s) => ({ customRoads: { ...s.customRoads, [n]: result } }));
        } catch (error) {
          drop();
          set({ customError: (error as Error).message });
        }
      },
    }),
    {
      name: 'road-trip-v1',
      version: 2,
      // Тот, кто пользовался сайтом раньше, видел пример: его отметки остаются за примером.
      migrate: (saved, version) => migrateSaved(saved, version) as Saved,
      partialize: (s): Saved => ({
        tripId: s.tripId,
        byTrip: s.byTrip,
        mapMode: s.mapMode,
        mode: s.mode,
        fog: s.fog,
        visitedAt: s.visitedAt,
        tiogaClosed: s.tiogaClosed,
        skipDeathValley: s.skipDeathValley,
        visitedStops: s.visitedStops,
        doneDays: s.doneDays,
        favorites: s.favorites,
        visitedPlaces: s.visitedPlaces,
        added: s.added,
        checked: s.checked,
        spent: s.spent,
        planned: s.planned,
        mpg: s.mpg,
        gasPrice: s.gasPrice,
      }),
    },
  ),
);
