// Чистая логика воспроизведения: где машина, у какой остановки и сколько осталось стоять.
import type { Timeline } from './timeline';

export interface Playback {
  status: 'playing' | 'paused' | 'finished';
  mile: number;
  next: number; // индекс следующей остановки
  at: number | null; // индекс остановки, у которой стоим
  left: number; // мс до продолжения движения
}

export interface PlayOptions {
  speed: number; // множитель
  auto: boolean; // останавливаться у фото
  duration: number; // мс на остановку
  jump?: boolean; // без плавного движения (reduced motion)
}

export const startAt = (t: Timeline, mile: number): Playback => {
  const next = t.stops.findIndex((s) => s.mile >= mile - 1e-6);
  return { status: 'playing', mile, next: next < 0 ? t.stops.length : next, at: null, left: 0 };
};

/** Мили в секунду: у остановок машина тормозит, на длинных перегонах разгоняется. */
export function cruise(t: Timeline, state: Playback): number {
  const ahead = (t.stops[state.next]?.mile ?? t.total) - state.mile;
  const behind = state.next > 0 ? state.mile - t.stops[state.next - 1].mile : state.mile;
  return Math.min(32, 0.7 + Math.max(0, Math.min(ahead, behind)) * 0.9);
}

export function step(t: Timeline, state: Playback, ms: number, options: PlayOptions): Playback {
  if (state.status !== 'playing') return state;
  if (state.at !== null) {
    const left = state.left - ms;
    return left > 0 ? { ...state, left } : { ...state, at: null, left: 0 };
  }
  const stop = t.stops[state.next];
  const target = stop?.mile ?? t.total;
  const mile = options.jump ? target : state.mile + cruise(t, state) * options.speed * (ms / 1000);
  if (mile >= target) {
    if (stop) {
      const next = state.next + 1;
      return options.auto
        ? { ...state, mile: target, next, at: state.next, left: options.duration }
        : { ...state, mile: target, next };
    }
    return { ...state, status: 'finished', mile: t.total };
  }
  return { ...state, mile };
}

/** Показать остановку с номером index (для «предыдущая» и «следующая»). */
export function showStop(t: Timeline, state: Playback, index: number, duration: number): Playback {
  if (!t.stops.length) return state;
  const i = Math.max(0, Math.min(t.stops.length - 1, index));
  return { status: state.status === 'paused' ? 'paused' : 'playing', mile: t.stops[i].mile, next: i + 1, at: i, left: duration };
}

export const skip = (state: Playback): Playback => ({ ...state, status: state.status === 'finished' ? 'finished' : 'playing', at: null, left: 0 });

/** Индекс остановки, от которой считать «назад» и «вперёд». */
export const currentIndex = (state: Playback) => state.at ?? state.next - 1;
