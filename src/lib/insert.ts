import { miles, type LngLat } from './geo';

/** Куда вставить новую точку, чтобы крюк по прямой был минимальным. */
export function insertIndex(points: LngLat[], extra: LngLat): number {
  let best = points.length - 1;
  let cost = Infinity;
  for (let i = 1; i < points.length; i++) {
    const added = miles(points[i - 1], extra) + miles(extra, points[i]) - miles(points[i - 1], points[i]);
    if (added < cost) {
      cost = added;
      best = i;
    }
  }
  return best;
}
