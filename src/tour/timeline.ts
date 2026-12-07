// Раскладывает поездку в одну шкалу миль: дни, фотоостановки, границы штатов.
import type { ActiveDay } from '../data/route';
import { cumulative, miles, pointAt, type LngLat } from '../lib/geo';

export interface TourStop {
  id: string; // id остановки или записи дневника
  day: number;
  mile: number;
  coords: LngLat;
}

export interface Timeline {
  line: LngLat[];
  dist: number[]; // мили от старта для каждой точки line
  total: number;
  days: { n: number; start: number; end: number }[];
  stops: TourStop[];
  states: { mile: number; name: string }[]; // где начинается новый штат
}

/**
 * Позиция точки на дороге дня, не раньше `from`. Берётся первый проход мимо точки,
 * чтобы на кольцевых и повторных участках остановки шли по порядку.
 */
export function locate(line: LngLat[], dist: number[], point: LngLat, from: number): number {
  let best = Infinity;
  const near: number[] = line.map((p, i) => {
    if (dist[i] < from - 1e-6) return Infinity;
    const d = miles(p, point);
    best = Math.min(best, d);
    return d;
  });
  if (best === Infinity) return from;
  let i = near.findIndex((d) => d <= best + 0.5);
  while (i + 1 < near.length && near[i + 1] < near[i]) i++;
  return dist[i];
}

export function buildTimeline(
  days: ActiveDay[],
  options: {
    coordsOf: (id: string) => LngLat;
    isStop: (id: string) => boolean;
    stateAt?: (p: LngLat) => string | undefined;
  },
): Timeline {
  const line: LngLat[] = [];
  const dist: number[] = [];
  const ranges: Timeline['days'] = [];
  const stops: TourStop[] = [];
  const seen = new Set<string>();
  let offset = 0;

  for (const day of days) {
    const own = day.drive.line;
    const raw = cumulative(own);
    // Длину упрощённой линии подгоняем к реальному пробегу дня.
    const scale = day.drive.miles / (raw[raw.length - 1] || 1);
    const local = raw.map((d) => d * scale);
    let from = 0;
    for (const id of day.stops) {
      const at = locate(own, local, options.coordsOf(id), from);
      from = at;
      if (options.isStop(id) && !seen.has(id)) {
        seen.add(id);
        stops.push({ id, day: day.n, mile: offset + at, coords: options.coordsOf(id) });
      }
    }
    own.forEach((p, i) => {
      line.push(p);
      dist.push(offset + local[i]);
    });
    ranges.push({ n: day.n, start: offset, end: offset + day.drive.miles });
    offset += day.drive.miles;
  }

  const states: Timeline['states'] = [];
  if (options.stateAt && line.length) {
    for (let mile = 0; mile <= offset; mile += 2) {
      const name = options.stateAt(pointAt(line, dist, mile));
      if (name && name !== states[states.length - 1]?.name) states.push({ mile, name });
    }
  }
  stops.sort((a, b) => a.mile - b.mile);
  return { line, dist, total: offset, days: ranges, stops, states };
}

export const dayAt = (t: Timeline, mile: number) => (t.days.find((d) => mile < d.end) ?? t.days[t.days.length - 1]).n;

export const stateAtMile = (t: Timeline, mile: number) => [...t.states].reverse().find((s) => s.mile <= mile)?.name;
