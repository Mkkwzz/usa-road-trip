import type { LngLat } from '../lib/geo';

export interface RoadResult {
  miles: number;
  hours: number;
  line: LngLat[];
}

const SERVERS = [
  'https://router.project-osrm.org/route/v1/driving',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving',
];

const cache = new Map<string, RoadResult>();

export async function road(points: LngLat[]): Promise<RoadResult> {
  const path = points.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');
  const hit = cache.get(path);
  if (hit) return hit;
  for (const server of SERVERS) {
    try {
      const res = await fetch(`${server}/${path}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(15000) });
      const data = await res.json();
      if (data.code !== 'Ok') continue;
      const route = data.routes[0];
      const result = { miles: route.distance / 1609.344, hours: route.duration / 3600, line: route.geometry.coordinates };
      cache.set(path, result);
      return result;
    } catch {
      // пробуем следующий сервер
    }
  }
  throw new Error('Не удалось построить дорогу: до этой точки нет проезда или сервис маршрутов не отвечает.');
}

export const formatHours = (hours: number) => {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  return h ? `${h} ч ${total % 60} мин` : `${total} мин`;
};
