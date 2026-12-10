// Откуда берутся кадры ролика: план с фото мест, дневник, фото группы.
import { hasPhotos } from '../data/photos';
import { activeDays, coordsOf } from '../data/route';
import { STATE_NAMES, STOPS } from '../data/trip';
import type { Entry } from '../journal';
import type { GroupPhoto, Member } from '../group/store';
import { miles, type LngLat } from '../lib/geo';
import { stateAt } from '../services/states';
import { useStore } from '../store';
import { contentOf } from '../tour/store';
import { buildTimeline, dayAt, stateAtMile, type Timeline } from '../tour/timeline';

export interface Candidate {
  id: string;
  title: string;
  subtitle: string;
  caption: string;
  credit: string;
  source: string | Blob;
  thumb: string;
  coords: LngLat;
  mile: number;
  day: number;
}

const thumbOf = (url: string) => url.replace(/\/1280px-/, '/330px-');

export function baseTimeline(): Timeline {
  return buildTimeline(activeDays(useStore.getState()), { coordsOf, isStop: hasPhotos, stateAt });
}

/** Миля маршрута, ближайшая к точке. */
export function mileNear(t: Timeline, point: LngLat): number {
  let best = Infinity;
  let at = 0;
  t.line.forEach((p, i) => {
    const d = miles(p, point);
    if (d < best) {
      best = d;
      at = t.dist[i];
    }
  });
  return at;
}

const where = (t: Timeline, mile: number) => `${stateAtMile(t, mile) ?? ''}, день ${dayAt(t, mile)}`.replace(/^, /, '');

export function planCandidates(t: Timeline): Candidate[] {
  return t.stops.map((s) => {
    const c = contentOf(s.id);
    const photo = c.photos[0];
    return {
      id: s.id,
      title: c.title,
      subtitle: `${c.place}, день ${s.day}`,
      caption: c.fact,
      credit: photo?.credit ?? '',
      source: photo?.url ?? '',
      thumb: photo ? thumbOf(photo.url) : '',
      coords: s.coords,
      mile: s.mile,
      day: s.day,
    };
  }).filter((c) => c.source);
}

export function mineCandidates(t: Timeline, entries: Entry[]): Candidate[] {
  return entries
    .filter((e) => e.coords && e.photos.length)
    .map((e) => {
      const mile = mileNear(t, e.coords!);
      return {
        id: e.id,
        title: e.title,
        subtitle: e.placeName ? `${e.placeName}, ${e.date}` : e.date,
        caption: e.text,
        credit: 'Ваше фото',
        source: e.photos[0],
        thumb: URL.createObjectURL(e.photos[0]),
        coords: e.coords!,
        mile,
        day: dayAt(t, mile),
      };
    })
    .sort((a, b) => a.mile - b.mile);
}

/** Берём только фото, которые автор разрешил использовать в роликах. */
export function groupCandidates(t: Timeline, photos: GroupPhoto[], members: Member[]): Candidate[] {
  const names = new Map(members.map((m) => [m.user_id, m.name]));
  return photos
    .filter((p) => p.kind === 'photo' && p.consent && p.url)
    .flatMap((p) => {
      const coords: LngLat | null = p.lat !== null && p.lng !== null ? [p.lng, p.lat] : p.stop_id && STOPS[p.stop_id] ? coordsOf(p.stop_id) : null;
      if (!coords) return [];
      const mile = mileNear(t, coords);
      const stop = p.stop_id ? STOPS[p.stop_id] : null;
      return [{
        id: p.id,
        title: stop?.name ?? (p.caption || 'Остановка'),
        subtitle: stop ? `${STATE_NAMES[stop.state]}, день ${dayAt(t, mile)}` : where(t, mile),
        caption: stop ? p.caption : '',
        credit: `Фото: ${names.get(p.author_id) ?? 'участник группы'}`,
        source: p.url!,
        thumb: p.url!,
        coords,
        mile,
        day: dayAt(t, mile),
      }];
    })
    .sort((a, b) => a.mile - b.mile);
}

/** n равномерно разбросанных элементов, первый и последний всегда в выборке. */
export function evenly<T>(list: T[], n: number): T[] {
  if (n >= list.length) return list;
  if (n <= 0) return [];
  if (n === 1) return [list[0]];
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

/** Сколько остановок влезает в ролик нужной длины. */
export function fitCount(seconds: number, perStop: number, leg = 1.2, intro = 2.6, outro = 4.5) {
  return Math.max(1, Math.floor((seconds - intro - outro) / (leg + perStop)));
}
