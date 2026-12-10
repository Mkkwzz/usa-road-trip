// Черновик поездки в конструкторе. Живёт в памяти и сохраняется в поездку только по кнопке.
import { create } from 'zustand';
import type { LngLat } from '../lib/geo';
import { bounds } from '../lib/geo';
import { climateFor, daysFromBreaks, driveOf, elevationOf, findPlaces, leadPhoto, legsOf, photosNear, placeAt, pool, splitByHours, wikiInfo, type Leg, type PlaceHit } from './build';
import { current, EMPTY_TRIP, setCurrentTrip } from './current';
import type { Climate, Photo, StopKind, Trip, TripDay, TripStop } from './model';
import { resolveTrip, useTrips } from './registry';

export interface DraftStop {
  id: string;
  name: string;
  coords: LngLat;
  kind: StopKind;
  state: string;
  note: string;
  address: string;
  wiki?: string;
  park?: string;
  photos?: Photo[];
  fact?: string;
}

export interface Progress {
  label: string;
  done: number;
  total: number;
}

const today = () => new Date().toLocaleDateString('sv');

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

interface DraftState {
  editing: string | null;
  name: string;
  start: string;
  people: number;
  mpg: number;
  maxHours: number;
  roundTrip: boolean;
  stops: DraftStop[];
  breaks: number[];
  legs: Leg[] | null; // отрезки между остановками, пока не меняли список
  hits: PlaceHit[];
  picking: boolean;
  busy: string | null;
  progress: Progress | null;
  error: string | null;
  notice: string | null;

  open: (tripId: string | null) => void;
  patch: (patch: Partial<DraftState>) => void;
  search: (query: string) => Promise<void>;
  add: (hit: PlaceHit) => void;
  addAt: (coords: LngLat) => Promise<void>;
  remove: (index: number) => void;
  move: (index: number, delta: number) => void;
  edit: (index: number, patch: Partial<DraftStop>) => void;
  toggleBreak: (index: number) => void;
  planDays: () => Promise<void>;
  build: () => Promise<string | null>;
}

const blank = {
  editing: null as string | null, name: '', start: '', people: 2, mpg: 25, maxHours: 8, roundTrip: false,
  stops: [] as DraftStop[], breaks: [] as number[], legs: null as Leg[] | null, hits: [] as PlaceHit[], picking: false,
  busy: null as string | null, progress: null as Progress | null, error: null as string | null, notice: null as string | null,
};

let counter = 0;
const stopId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;
let abort: AbortController | null = null;

export const useDraft = create<DraftState>()((set, get) => {
  const changed = { legs: null, breaks: [] as number[] };

  return {
    ...blank,

    open: (tripId) => {
      abort?.abort();
      const trip = tripId ? resolveTrip(tripId) : null;
      if (!trip) {
        set({ ...blank, start: today() });
        return;
      }
      // Восстанавливаем порядок остановок и границы дней из готовой поездки.
      const seq: string[] = [];
      const breaks: number[] = [];
      trip.days.forEach((day, i) => {
        seq.push(...(i === 0 ? day.stops : day.stops.slice(1)));
        if (i < trip.days.length - 1) breaks.push(seq.length - 1);
      });
      const roundTrip = seq.length > 2 && seq[0] === seq[seq.length - 1];
      const ids = roundTrip ? seq.slice(0, -1) : seq;
      const unique = [...new Set(ids)];
      const index = new Map(unique.map((id, i) => [id, i]));
      set({
        ...blank,
        editing: trip.id, name: trip.name, start: trip.start, people: trip.people, mpg: trip.mpg, roundTrip,
        stops: unique.map((id) => ({ ...trip.stops[id] })),
        // Границы переводим в индексы уникальных остановок; для повторов берём первое вхождение.
        breaks: breaks.map((b) => index.get(seq[b]) ?? 0).filter((b) => b > 0),
      });
    },

    patch: (patch) => set(patch),

    search: async (query) => {
      if (!query.trim()) return;
      set({ busy: 'Ищу место', error: null, hits: [] });
      try {
        const hits = await findPlaces(query.trim());
        set({ hits, error: hits.length ? null : 'В США ничего не нашлось. Попробуйте название на английском, например «Yellowstone» или «Chicago, IL».' });
      } catch (e) {
        set({ error: (e as Error).message });
      } finally {
        set({ busy: null });
      }
    },

    add: (hit) => {
      const stop: DraftStop = { id: stopId(), name: hit.name, coords: hit.coords, kind: hit.kind, state: hit.state, note: hit.detail, address: hit.address, wiki: hit.wiki, park: hit.park };
      set((s) => ({ stops: [...s.stops, stop], hits: [], ...changed }));
    },

    addAt: async (coords) => {
      set({ picking: false, busy: 'Определяю место', error: null });
      try {
        const hit = await placeAt(coords);
        if (!hit.state) throw new Error('Эта точка не в США. Выберите место внутри страны.');
        get().add(hit);
      } catch (e) {
        set({ error: (e as Error).message });
      } finally {
        set({ busy: null });
      }
    },

    remove: (index) => set((s) => ({ stops: s.stops.filter((_, i) => i !== index), ...changed })),

    move: (index, delta) =>
      set((s) => {
        const to = index + delta;
        if (to < 0 || to >= s.stops.length) return s;
        const stops = [...s.stops];
        [stops[index], stops[to]] = [stops[to], stops[index]];
        return { stops, ...changed };
      }),

    edit: (index, patch) => set((s) => ({ stops: s.stops.map((x, i) => (i === index ? { ...x, ...patch } : x)) })),

    toggleBreak: (index) => set((s) => ({ breaks: s.breaks.includes(index) ? s.breaks.filter((b) => b !== index) : [...s.breaks, index].sort((a, b) => a - b) })),

    planDays: async () => {
      const { stops, roundTrip, maxHours } = get();
      if (stops.length < 2 && !(roundTrip && stops.length === 1)) return;
      abort?.abort();
      abort = new AbortController();
      set({ busy: 'Считаю время в пути', error: null });
      try {
        const points = [...stops.map((s) => s.coords), ...(roundTrip ? [stops[0].coords] : [])];
        const legs = await legsOf(points, abort.signal);
        set({ legs, breaks: splitByHours(legs, maxHours), notice: legs.some((l) => l.approx) ? 'Для части отрезков дорогу построить не удалось: время и мили там приблизительные.' : null });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') set({ error: (e as Error).message });
      } finally {
        set({ busy: null });
      }
    },

    build: async () => {
      const draft = get();
      if (draft.busy) return null;
      const { stops, roundTrip } = draft;
      if (!stops.length || (stops.length < 2 && !roundTrip)) {
        set({ error: 'Добавьте хотя бы две остановки.' });
        return null;
      }
      abort?.abort();
      abort = new AbortController();
      const signal = abort.signal;
      const progress = (label: string, done = 0, total = 1) => set({ progress: { label, done, total } });
      set({ busy: 'Строю поездку', error: null, notice: null });

      try {
        const seq = [...stops.map((s) => s.id), ...(roundTrip ? [stops[0].id] : [])];
        const byId = new Map(stops.map((s) => [s.id, s]));
        const groups = daysFromBreaks(seq.length, draft.breaks);

        let done = 0;
        progress('Прокладываю дороги', 0, groups.length);
        const drives = await pool(groups, 2, async (g) => {
          const drive = await driveOf(g.map((i) => byId.get(seq[i])!.coords), signal);
          progress('Прокладываю дороги', ++done, groups.length);
          return drive;
        });

        done = 0;
        progress('Считаю высоты', 0, drives.length);
        const profiles = await pool(drives, 2, async (d) => {
          const p = await elevationOf(d, signal);
          progress('Считаю высоты', ++done, drives.length);
          return p;
        });
        drives.forEach((d, i) => (d.profile = profiles[i]));

        // Фото и описания только тем остановкам, у которых их ещё нет.
        const need = stops.filter((s) => s.photos === undefined || s.fact === undefined);
        done = 0;
        progress('Ищу фото и описания', 0, need.length);
        await pool(need, 3, async (s) => {
          const info = s.fact === undefined ? await wikiInfo(s.name, s.coords, s.wiki, signal) : { fact: s.fact, title: undefined };
          if (s.photos === undefined) {
            // Сначала узнаваемая картинка статьи, затем свободные фото рядом с точкой.
            const lead = info.title ? await leadPhoto(info.title, signal) : null;
            const near = await photosNear(s.coords, s.kind, signal, !!lead);
            s.photos = [lead, ...near].filter((p, i, all): p is Photo => !!p && all.findIndex((q) => q?.page === p.page) === i).slice(0, 3);
          }
          s.fact = info.fact;
          progress('Ищу фото и описания', ++done, need.length);
        });

        const start = draft.start || today();
        const tripStops: Record<string, TripStop> = {};
        for (const s of stops) {
          tripStops[s.id] = { id: s.id, name: s.name, kind: s.kind, state: s.state, note: s.note, coords: s.coords, address: s.address, photos: s.photos ?? [], fact: s.fact || undefined, wiki: s.wiki, park: s.park || undefined };
        }
        const days: TripDay[] = groups.map((g, k) => {
          const ids = g.map((i) => seq[i]);
          const first = byId.get(ids[0])!;
          const last = byId.get(ids[ids.length - 1])!;
          const fresh = ids.slice(k === 0 ? 0 : 1).map((id) => byId.get(id)!.name);
          const isLast = k === groups.length - 1;
          return {
            n: k + 1,
            title: first.id === last.id ? first.name : `${first.name} → ${last.name}`,
            date: addDays(start, k),
            stops: ids,
            tasks: fresh.length ? [`Посетить: ${fresh.join(', ')}`] : [],
            warning: drives[k].approx ? 'Дорогу построить не удалось, на карте прямая линия. Расстояния приблизительные.' : drives[k].hours > 9 ? 'Больше девяти часов за рулём. Если водитель один, разделите день.' : undefined,
            night: isLast ? undefined : last.name,
            nightAt: isLast ? undefined : last.id,
            drive: drives[k],
            key: `d${k + 1}`,
          };
        });

        const old = draft.editing ? resolveTrip(draft.editing) : null;
        const trip: Trip = {
          id: draft.editing ?? crypto.randomUUID(),
          name: draft.name.trim() || `Поездка ${new Date().toLocaleDateString('ru')}`,
          subtitle: '',
          start,
          people: Math.max(1, draft.people),
          mpg: Math.max(5, draft.mpg),
          stops: tripStops,
          days,
          alternatives: [],
          flights: [],
          extras: { climate: old?.extras.climate ?? {}, fuel: {} },
          createdAt: old?.createdAt ?? Date.now(),
        };
        progress('Сохраняю', 1, 1);
        const saved = await useTrips.getState().save(trip);
        if (!saved) return null;
        set({ ...blank, start: today() });
        void fillClimate(trip);
        return trip.id;
      } catch (e) {
        if ((e as Error).name !== 'AbortError') set({ error: (e as Error).message || 'Не удалось построить поездку.' });
        return null;
      } finally {
        set({ busy: null, progress: null });
      }
    },
  };
});

/** Климат подгружается уже после сохранения и дополняет поездку. */
async function fillClimate(trip: Trip) {
  const targets = trip.days.flatMap((d) => [d.nightAt ?? d.stops[d.stops.length - 1]].map((id) => ({ id, date: d.date })));
  const unique = [...new Map(targets.map((t) => [t.id, t])).values()].filter((t) => !trip.extras.climate[t.id]);
  const found: Record<string, Climate> = {};
  await pool(unique, 3, async (t) => {
    const c = await climateFor(trip.stops[t.id].coords, t.date);
    if (c) found[t.id] = c;
  });
  if (!Object.keys(found).length) return;
  const latest = useTrips.getState().trips.find((t) => t.id === trip.id);
  if (!latest) return;
  const updated: Trip = { ...latest, extras: { ...latest.extras, climate: { ...latest.extras.climate, ...found } } };
  await useTrips.getState().save(updated);
  if (current.id === updated.id) setCurrentTrip(updated);
}

export const draftBounds = (stops: DraftStop[]) => (stops.length ? bounds(stops.map((s) => s.coords)) : null);
export { EMPTY_TRIP };
