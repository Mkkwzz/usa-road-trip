// Состояние кинорежима. Живёт отдельно от интерфейса, поэтому переживает смену разделов.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { activeDays, coordsOf } from '../data/route';
import { creditOf, factOf, hasPhotos, photosOf } from '../data/photos';
import { STATE_NAMES, STOPS } from '../data/trip';
import { useJournal, type Entry } from '../journal';
import { miles } from '../lib/geo';
import { stateAt } from '../services/states';
import { useStore } from '../store';
import { currentIndex, showStop, skip, startAt, type Playback } from './player';
import { buildTimeline, type Timeline, type TourStop } from './timeline';

export interface Shot {
  url: string;
  credit?: string;
  creditUrl?: string;
  licenseUrl?: string;
}

export interface StopContent {
  title: string;
  place: string;
  fact: string;
  photos: Shot[];
}

export type TourMode = 'plan' | 'replay';

export const stopShots = (id: string): Shot[] => photosOf(id).map((p) => ({ url: p.url, credit: creditOf(p), creditUrl: p.page, licenseUrl: p.licenseUrl }));

export const contentOf = (id: string): StopContent => ({
  title: STOPS[id].name,
  place: STATE_NAMES[STOPS[id].state],
  fact: factOf(id) || STOPS[id].note,
  photos: stopShots(id),
});

export const useTourSettings = create<{ speed: number; auto: boolean; seconds: number }>()(
  persist((): { speed: number; auto: boolean; seconds: number } => ({ speed: 1, auto: true, seconds: 5 }), { name: 'road-trip-tour' }),
);

interface Lightbox {
  shots: Shot[];
  index: number;
  title: string;
}

interface TourState {
  active: boolean;
  mode: TourMode;
  timeline: Timeline | null;
  content: Record<string, StopContent>;
  play: Playback;
  free: boolean; // человек двигает карту сам, камера не следит
  panels: boolean; // показывать разделы поверх воспроизведения
  lightbox: Lightbox | null;

  start: (mode: TourMode, day?: number) => void;
  exit: () => void;
  pause: () => void;
  resume: () => void;
  toggle: () => void;
  skipStop: () => void;
  stopBy: (delta: number) => void;
  jumpDay: (day: number) => void;
  openPhoto: (shots: Shot[], index: number, title: string) => void;
  closePhoto: () => void;
}

const idle: Playback = { status: 'paused', mile: 0, next: 0, at: null, left: 0 };
let blobUrls: string[] = [];

function releaseBlobs() {
  blobUrls.forEach((url) => URL.revokeObjectURL(url));
  blobUrls = [];
}

const ownShots = (entry: Entry): Shot[] =>
  entry.photos.map((blob) => {
    const url = URL.createObjectURL(blob);
    blobUrls.push(url);
    return { url, credit: 'Ваше фото' };
  });

/** Replay строится только из подтверждённых отметок и записей дневника. */
function build(mode: TourMode): { timeline: Timeline; content: Record<string, StopContent> } {
  const app = useStore.getState();
  const days = activeDays(app);
  const visited = new Set(app.visitedStops);
  const entries = useJournal.getState().entries;
  const content: Record<string, StopContent> = {};
  const onRoute = new Set(days.flatMap((d) => d.stops));

  const isStop =
    mode === 'plan'
      ? (id: string) => hasPhotos(id) || !!factOf(id)
      : (id: string) => visited.has(id) && (hasPhotos(id) || entries.some((e) => e.stopId === id));
  const timeline = buildTimeline(days, { coordsOf, isStop, stateAt });

  for (const s of timeline.stops) {
    content[s.id] = contentOf(s.id);
    if (mode === 'replay') {
      const own = entries.filter((e) => e.stopId === s.id);
      const shots = own.flatMap(ownShots);
      content[s.id].photos = [...shots, ...content[s.id].photos];
      const words = own.find((e) => e.text)?.text;
      if (words) content[s.id].fact = words;
    }
  }

  if (mode === 'replay') {
    const used = new Set(timeline.stops.map((s) => s.id));
    const memories: TourStop[] = [];
    for (const e of entries) {
      if (!e.coords || (e.stopId && onRoute.has(e.stopId) && used.has(e.stopId))) continue;
      let best = 0;
      let distance = Infinity;
      timeline.line.forEach((p, i) => {
        const d = miles(p, e.coords!);
        if (d < distance) {
          distance = d;
          best = i;
        }
      });
      const mile = timeline.dist[best];
      const day = timeline.days.find((d) => mile <= d.end)?.n ?? 1;
      memories.push({ id: e.id, day, mile, coords: e.coords });
      content[e.id] = { title: e.title, place: e.placeName ?? '', fact: e.text, photos: ownShots(e) };
    }
    timeline.stops = [...timeline.stops, ...memories].sort((a, b) => a.mile - b.mile);
  }
  return { timeline, content };
}

const duration = () => useTourSettings.getState().seconds * 1000;

export const useTour = create<TourState>()((set, get) => ({
  active: false,
  mode: 'plan',
  timeline: null,
  content: {},
  play: idle,
  free: false,
  panels: false,
  lightbox: null,

  start: (mode, day) => {
    releaseBlobs();
    const { timeline, content } = build(mode);
    const from = day ? (timeline.days.find((d) => d.n === day)?.start ?? 0) : 0;
    useStore.getState().set({ selection: null, detour: null, results: [], selectedDay: null });
    set({ active: true, mode, timeline, content, play: startAt(timeline, from), free: false, panels: false, lightbox: null });
  },
  exit: () => {
    set({ active: false, timeline: null, content: {}, play: idle, lightbox: null, panels: false });
    releaseBlobs();
  },
  pause: () => {
    const { active, play } = get();
    if (active && play.status === 'playing') set({ play: { ...play, status: 'paused' } });
  },
  resume: () => {
    const { play, timeline } = get();
    if (!timeline) return;
    set({ free: false, lightbox: null, play: play.status === 'finished' ? startAt(timeline, 0) : { ...play, status: 'playing' } });
  },
  toggle: () => (get().play.status === 'playing' ? get().pause() : get().resume()),
  skipStop: () => set((s) => ({ play: skip(s.play), free: false })),
  stopBy: (delta) => {
    const { timeline, play } = get();
    if (!timeline) return;
    // «Следующая» в пути ведёт к ближайшей впереди, «назад» — к последней пройденной.
    const base = play.at ?? (delta > 0 ? play.next - 1 : play.next);
    const index = delta > 0 ? base + 1 : base - 1;
    if (index >= timeline.stops.length) {
      set({ play: { ...play, status: 'playing', mile: timeline.total, next: timeline.stops.length, at: null } });
      return;
    }
    set({ play: showStop(timeline, play, index, duration()), free: false });
  },
  jumpDay: (day) => {
    const { timeline, play } = get();
    const range = timeline?.days.find((d) => d.n === day);
    if (!timeline || !range) return;
    const next = startAt(timeline, range.start);
    set({ play: { ...next, status: play.status === 'paused' ? 'paused' : 'playing' }, free: false });
  },
  openPhoto: (shots, index, title) => {
    get().pause();
    set({ lightbox: { shots, index, title } });
  },
  closePhoto: () => set({ lightbox: null }),
}));

export const currentStop = () => {
  const { timeline, play } = useTour.getState();
  return timeline?.stops[currentIndex(play)];
};
