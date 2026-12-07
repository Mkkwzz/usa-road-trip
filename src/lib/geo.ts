export type LngLat = [number, number];

const RAD = Math.PI / 180;
const EARTH_MILES = 3958.8;

export function miles(a: LngLat, b: LngLat): number {
  const h =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.sqrt(h));
}

export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x =
    Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) -
    Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Ближайшая к точке позиция на ломаной (локальная плоская проекция). */
export function nearestOnLine(point: LngLat, line: LngLat[]): { point: LngLat; miles: number } {
  const k = Math.cos(point[1] * RAD);
  let best = { point: line[0], d: Infinity };
  for (let i = 0; i < line.length; i++) {
    const a = line[i];
    const b = line[Math.min(i + 1, line.length - 1)];
    const dx = (b[0] - a[0]) * k;
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * k * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const q: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + dy * t];
    const d = ((point[0] - q[0]) * k) ** 2 + (point[1] - q[1]) ** 2;
    if (d < best.d) best = { point: q, d };
  }
  return { point: best.point, miles: miles(point, best.point) };
}

export function cumulative(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + miles(line[i - 1], line[i]));
  return out;
}

export function pointAt(line: LngLat[], dist: number[], d: number): LngLat {
  let lo = 0;
  let hi = dist.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] <= d) lo = mid;
    else hi = mid;
  }
  const t = Math.max(0, Math.min(1, (d - dist[lo]) / (dist[hi] - dist[lo] || 1)));
  return [line[lo][0] + (line[hi][0] - line[lo][0]) * t, line[lo][1] + (line[hi][1] - line[lo][1]) * t];
}

/** Дуга большого круга для перелётов. */
export function greatCircle(a: LngLat, b: LngLat, steps = 64): LngLat[] {
  const toVec = ([lng, lat]: LngLat) => [
    Math.cos(lat * RAD) * Math.cos(lng * RAD),
    Math.cos(lat * RAD) * Math.sin(lng * RAD),
    Math.sin(lat * RAD),
  ];
  const u = toVec(a);
  const v = toVec(b);
  const angle = Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
  if (angle === 0) return [a, b];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = Math.sin((1 - t) * angle) / Math.sin(angle);
    const q = Math.sin(t * angle) / Math.sin(angle);
    const [x, y, z] = [0, 1, 2].map((k) => p * u[k] + q * v[k]);
    return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD] as LngLat;
  });
}

export function bounds(points: LngLat[]): [LngLat, LngLat] {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of points) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [[w, s], [e, n]];
}

export const formatCoords = ([lng, lat]: LngLat) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;

export const formatMiles = (m: number) => m.toLocaleString('ru', { maximumFractionDigits: m < 10 ? 1 : 0 });

const rules = new Intl.PluralRules('ru');

/** plural(31, 'миля', 'мили', 'миль') → «31 миля» */
export function plural(n: number, one: string, few: string, many: string): string {
  const form = rules.select(n);
  const word = form === 'one' ? one : form === 'few' || form === 'other' ? few : many;
  return `${n.toLocaleString('ru', { maximumFractionDigits: 1 })} ${word}`;
}

export const milesText = (n: number) => plural(n < 10 ? Math.round(n * 10) / 10 : Math.round(n), 'миля', 'мили', 'миль');

/** [1, 12, 13] → "1, 12–13" */
export function formatRanges(numbers: number[]): string {
  const groups: number[][] = [];
  for (const n of numbers) {
    const last = groups[groups.length - 1];
    if (last && n === last[last.length - 1] + 1) last.push(n);
    else groups.push([n]);
  }
  return groups.map((g) => (g.length > 1 ? `${g[0]}–${g[g.length - 1]}` : String(g[0]))).join(", ");
}
