// Сборка своей поездки в браузере: поиск мест, дороги, высоты, фото, описания, климат.
// Всё на публичных сервисах без ключей. Любой из них может не ответить: поездка всё равно собирается.
import { cumulative, miles, pointAt, type LngLat } from '../lib/geo';
import { stateAt } from '../services/states';
import type { Climate, Drive, Photo, StopKind, TripStop } from './model';
import { stateCode } from './usstates';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Выполняет задания по несколько штук одновременно, не нарушая порядок результатов. */
export async function pool<T, R>(items: T[], size: number, job: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await job(items[i], i);
    }
  }));
  return out;
}

// Поиск мест ---------------------------------------------------------------------------

export interface PlaceHit {
  name: string;
  detail: string;
  coords: LngLat;
  kind: StopKind;
  state: string;
  wiki?: string;
  park?: string;
  address: string;
}

interface NominatimRow {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  category?: string;
  class?: string;
  type?: string;
  addresstype?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string> | null;
}

export function kindOf(category = '', type = '', addresstype = ''): StopKind {
  // У городов в OpenStreetMap часто тип административной границы, а город виден только в addresstype.
  if (category === 'boundary' && type === 'administrative') return ['city', 'town', 'village', 'municipality'].includes(addresstype) ? 'city' : 'landmark';
  if ((category === 'boundary' && type === 'national_park') || (category === 'leisure' && ['nature_reserve', 'park'].includes(type))) return 'park';
  if (category === 'place' && ['city', 'town', 'village', 'hamlet', 'suburb', 'municipality'].includes(type)) return 'city';
  if (category === 'aeroway') return 'airport';
  if (type === 'beach' || type === 'beach_resort' || type === 'coastline') return 'beach';
  if (category === 'natural' || category === 'waterway' || type === 'waterfall') return 'nature';
  return 'landmark';
}

export function toHit(row: NominatimRow): PlaceHit {
  const category = row.category ?? row.class ?? '';
  const type = row.type ?? '';
  const coords: LngLat = [+row.lon, +row.lat];
  const name = row.name || row.display_name.split(', ')[0];
  const state = stateCode(stateAt(coords)) ?? stateCode(row.address?.state) ?? '';
  const kind = kindOf(category, type, row.addresstype);
  return {
    name,
    detail: row.display_name.split(', ').slice(1, 4).join(', '),
    coords,
    kind,
    state,
    wiki: row.extratags?.wikipedia,
    park: (category === 'boundary' && type === 'national_park') || /national (park|monument|memorial|historic|recreation)/i.test(name) ? name : undefined,
    address: row.display_name,
  };
}

/** Поиск мест в США. Вызывать только по нажатию Enter: у Nominatim лимит один запрос в секунду. */
export async function findPlaces(query: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '7', countrycodes: 'us', addressdetails: '1', extratags: '1', 'accept-language': 'en' });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) throw new Error('Поиск мест сейчас не отвечает. Попробуйте ещё раз через минуту.');
  const rows = (await res.json()) as NominatimRow[];
  return rows.map(toHit).filter((h) => h.state);
}

/** Что находится в точке, на которую нажали на карте. */
export async function placeAt([lng, lat]: LngLat, signal?: AbortSignal): Promise<PlaceHit> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '14', addressdetails: '1', extratags: '1', 'accept-language': 'en' });
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, { signal });
  const row = res.ok ? ((await res.json()) as NominatimRow) : null;
  if (!row || !row.display_name) return toHit({ lat: String(lat), lon: String(lng), display_name: `Точка ${lat.toFixed(3)}, ${lng.toFixed(3)}`, category: 'place', type: 'locality' });
  return toHit({ ...row, lat: String(lat), lon: String(lng) });
}

// Дороги --------------------------------------------------------------------------------

const OSRM = ['https://router.project-osrm.org/route/v1/driving', 'https://routing.openstreetmap.de/routed-car/route/v1/driving'];
const SERVICE_ERROR = 'Сервис дорог не отвечает.';

function simplify(points: LngLat[], tolerance = 0.0004): LngLat[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = dx * dx + dy * dy || 1e-12;
    let max = 0;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - ay) * dy) / len));
      const d = Math.hypot(points[i][0] - ax - t * dx, points[i][1] - ay - t * dy);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (max > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const path = (points: LngLat[]) => points.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');

async function osrm(points: LngLat[], overview: 'full' | 'false', signal?: AbortSignal) {
  for (const server of OSRM) {
    try {
      const res = await fetch(`${server}/${path(points)}?overview=${overview}&geometries=geojson`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) });
      const data = await res.json();
      if (data.code === 'Ok') return data.routes[0] as { distance: number; duration: number; geometry?: { coordinates: LngLat[] }; legs: { distance: number; duration: number }[] };
      if (data.code === 'NoRoute') return null;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  throw new Error(SERVICE_ERROR);
}

/** Грубая оценка, когда дорога не построилась: по прямой с поправкой на изгибы. */
const roughLeg = (a: LngLat, b: LngLat) => {
  const m = miles(a, b) * 1.25;
  return { miles: m, hours: m / 50, approx: true };
};

export interface Leg {
  miles: number;
  hours: number;
  approx: boolean;
}

/** Время и расстояние между соседними остановками. Длинные списки разбиваются на части. */
export async function legsOf(points: LngLat[], signal?: AbortSignal): Promise<Leg[]> {
  const legs: Leg[] = [];
  const size = 20;
  for (let i = 0; i < points.length - 1; i += size - 1) {
    const chunk = points.slice(i, i + size);
    if (chunk.length < 2) break;
    let route: Awaited<ReturnType<typeof osrm>> = null;
    try {
      route = await osrm(chunk, 'false', signal);
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    if (route && route.legs.length === chunk.length - 1) {
      legs.push(...route.legs.map((l) => ({ miles: l.distance / 1609.344, hours: l.duration / 3600, approx: false })));
    } else {
      // Не вышло целиком: считаем каждый отрезок отдельно, чтобы один плохой не портил остальные.
      for (let j = 0; j < chunk.length - 1; j++) {
        let one: Awaited<ReturnType<typeof osrm>> = null;
        try {
          one = await osrm([chunk[j], chunk[j + 1]], 'false', signal);
        } catch (error) {
          if (signal?.aborted) throw error;
        }
        legs.push(one ? { miles: one.distance / 1609.344, hours: one.duration / 3600, approx: false } : roughLeg(chunk[j], chunk[j + 1]));
      }
    }
    await sleep(120);
  }
  return legs;
}

/** Дорога одного дня. Если дорогу построить нельзя, рисуем прямые линии и честно помечаем. */
export async function driveOf(points: LngLat[], signal?: AbortSignal): Promise<Drive> {
  try {
    const route = await osrm(points, 'full', signal);
    if (route?.geometry) {
      const line = simplify(route.geometry.coordinates).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as LngLat);
      return { miles: Math.round((route.distance / 1609.344) * 10) / 10, hours: Math.round((route.duration / 3600) * 10) / 10, line, profile: [] };
    }
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  const total = points.slice(1).reduce((sum, p, i) => sum + roughLeg(points[i], p).miles, 0);
  return { miles: Math.round(total * 10) / 10, hours: Math.round((total / 50) * 10) / 10, line: points, profile: [], approx: true };
}

/** Профиль высот вдоль дороги. Без ответа сервиса возвращает пустой список, график тогда скрывается. */
export async function elevationOf(drive: Drive, signal?: AbortSignal): Promise<Drive['profile']> {
  if (drive.approx || drive.line.length < 2) return [];
  const dist = cumulative(drive.line);
  const total = dist[dist.length - 1];
  const count = Math.max(24, Math.min(160, Math.round(drive.miles / 2.5)));
  const points = Array.from({ length: count }, (_, k) => pointAt(drive.line, dist, (total * k) / (count - 1)));
  try {
    const res = await fetch('https://valhalla1.openstreetmap.de/height', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shape: points.map(([lon, lat]) => ({ lat, lon })) }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const { height } = (await res.json()) as { height?: number[] };
    if (!height || height.length !== points.length) return [];
    return points.map(([lng, lat], i) => [+lng.toFixed(4), +lat.toFixed(4), Math.round(height[i] ?? 0)] as [number, number, number]);
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

// Дни ----------------------------------------------------------------------------------

/**
 * Разбивка по дням: набираем отрезки, пока за день не выйдет больше лимита часов.
 * Возвращает индексы остановок, где заканчивается день (ночёвка). Последняя остановка в списке не нужна.
 */
export function splitByHours(legs: Pick<Leg, 'hours'>[], maxHours: number): number[] {
  const breaks: number[] = [];
  let day = 0;
  legs.forEach((leg, i) => {
    // Отрезок i ведёт от остановки i к остановке i+1.
    if (day > 0 && day + leg.hours > maxHours) {
      breaks.push(i);
      day = 0;
    }
    day += leg.hours;
  });
  return breaks;
}

/** Остановки по дням: каждый новый день начинается там, где закончился прошлый. */
export function daysFromBreaks(count: number, breaks: number[]): number[][] {
  const edges = [...new Set(breaks.filter((b) => b > 0 && b < count - 1))].sort((a, b) => a - b);
  const days: number[][] = [];
  let start = 0;
  for (const end of [...edges, count - 1]) {
    days.push(Array.from({ length: end - start + 1 }, (_, i) => start + i));
    start = end;
  }
  return days;
}

// Фото и описания ------------------------------------------------------------------------

const BAD_TITLE = /\b(map|plan|plaque|diagram|construction|improvements|poster|logo|historic american|HABS|HAER|sign|banner|flag|seal)\b/i;
const GOOD_LICENSE = /^(CC0|Public domain|CC BY(-SA)? \d)/i;

interface CommonsPage {
  title: string;
  index?: number;
  imageinfo?: {
    thumburl: string;
    thumbwidth: number;
    thumbheight: number;
    width: number;
    mime: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string }>;
  }[];
}

const stripTags = (html = '') => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

function toPhoto(p: CommonsPage, minWidth: number, minRatio: number): { score: number; photo: Photo } | null {
  const info = p.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const license = meta.LicenseShortName?.value ?? '';
  const ratio = info.thumbwidth / info.thumbheight;
  if (info.mime !== 'image/jpeg' || info.width < minWidth || ratio < minRatio || ratio > 2.1 || !GOOD_LICENSE.test(license) || BAD_TITLE.test(p.title)) return null;
  const assessments = meta.Assessments?.value ?? '';
  const score = (/featured/.test(assessments) ? 30 : 0) + (/quality/.test(assessments) ? 20 : 0) + (/valued/.test(assessments) ? 15 : 0) + Math.min(10, info.width / 600) - (p.index ?? 0) * 0.3;
  return { score, photo: { url: info.thumburl, width: info.thumbwidth, height: info.thumbheight, author: stripTags(meta.Artist?.value).slice(0, 80) || 'автор не указан', license, licenseUrl: meta.LicenseUrl?.value ?? '', page: info.descriptionurl } };
}

async function commonsNear([lng, lat]: LngLat, radius: number, signal?: AbortSignal): Promise<{ photo: Photo; assessed: boolean }[]> {
  const params = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'geosearch', ggscoord: `${lat}|${lng}`, ggsradius: String(radius), ggsnamespace: '6', ggslimit: '40',
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Assessments',
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
  if (!res.ok) return [];
  const pages = Object.values(((await res.json()).query?.pages ?? {}) as Record<string, CommonsPage>);
  return pages
    .flatMap((p) => toPhoto(p, 1600, 1.25) ?? [])
    .sort((a, b) => b.score - a.score)
    // Оценка сообщества (избранное, качественное, ценное) прибавляет не меньше 15 баллов.
    .map((x) => ({ photo: x.photo, assessed: x.score >= 15 }));
}

/** Главная иллюстрация статьи Википедии: обычно самый узнаваемый вид места. Берём только свободный файл с Commons. */
export async function leadPhoto(title: string, signal?: AbortSignal): Promise<Photo | null> {
  const timeout = () => (signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000));
  try {
    const first = new URLSearchParams({ action: 'query', format: 'json', origin: '*', titles: title, prop: 'pageprops', ppprop: 'page_image_free', redirects: '1' });
    const r1 = await fetch(`https://en.wikipedia.org/w/api.php?${first}`, { signal: timeout() });
    if (!r1.ok) return null;
    const file = (Object.values((await r1.json()).query?.pages ?? {}) as { pageprops?: { page_image_free?: string } }[])[0]?.pageprops?.page_image_free;
    if (!file) return null;
    const second = new URLSearchParams({ action: 'query', format: 'json', origin: '*', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Assessments' });
    const r2 = await fetch(`https://commons.wikimedia.org/w/api.php?${second}`, { signal: timeout() });
    if (!r2.ok) return null;
    const page = (Object.values((await r2.json()).query?.pages ?? {}) as CommonsPage[])[0];
    return page ? (toPhoto(page, 1000, 1.0)?.photo ?? null) : null;
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

/** Свободные фото рядом с точкой. Для парков и природы берём радиус шире. */
export async function photosNear(coords: LngLat, kind: StopKind, signal?: AbortSignal, onlyAssessed = false): Promise<Photo[]> {
  const wide = kind === 'park' || kind === 'nature' ? 6000 : 1200;
  try {
    const near = await commonsNear(coords, wide, signal);
    // Когда уже есть главная картинка статьи, добавляем только фото с оценкой сообщества: случайные снимки рядом часто не о том месте.
    return near.filter((x) => !onlyAssessed || x.assessed).slice(0, 3).map((x) => x.photo);
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2);

/** Краткое описание из Википедии. Берём статью только если её название совпадает с названием места. */
export async function wikiInfo(name: string, coords: LngLat, wiki?: string, signal?: AbortSignal): Promise<{ fact: string; title?: string }> {
  const summary = async (lang: string, title: string) => {
    const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) });
    if (!res.ok) return '';
    const data = await res.json();
    return typeof data.extract === 'string' ? data.extract : '';
  };
  const trim = (text: string) => {
    const sentences = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g) ?? [text];
    return sentences.slice(0, 2).join(' ').slice(0, 260).trim();
  };
  try {
    if (wiki?.includes(':')) {
      const [lang, ...rest] = wiki.split(':');
      if (/^[a-z-]{2,8}$/.test(lang)) {
        const text = await summary(lang, rest.join(':'));
        if (text) return { fact: trim(text), title: lang === 'en' ? rest.join(':') : undefined };
      }
    }
    const params = new URLSearchParams({ action: 'query', format: 'json', origin: '*', list: 'geosearch', gscoord: `${coords[1]}|${coords[0]}`, gsradius: '1500', gslimit: '8' });
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) });
    if (!res.ok) return { fact: '' };
    const mine = new Set(words(name));
    const match = ((await res.json()).query?.geosearch ?? []).find((g: { title: string }) => words(g.title).some((w) => mine.has(w)));
    return match ? { fact: trim(await summary('en', match.title)), title: match.title as string } : { fact: '' };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { fact: '' };
  }
}

export const factFor = async (name: string, coords: LngLat, wiki?: string, signal?: AbortSignal) => (await wikiInfo(name, coords, wiki, signal)).fact;

// Климат ----------------------------------------------------------------------------------

/** Типичная погода на эти даты за последние пять лет. Это климат, а не прогноз. */
export async function climateFor([lng, lat]: LngLat, date: string, signal?: AbortSignal): Promise<Climate | null> {
  const year = new Date().getUTCFullYear();
  const first = year - 5;
  const mmdd = date.slice(5);
  const base = Date.parse(`2001-${mmdd}T12:00:00Z`);
  if (Number.isNaN(base)) return null;
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lng), start_date: `${first}-01-01`, end_date: `${year - 1}-12-31`,
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum', timezone: 'auto',
  });
  try {
    const res = await fetch(`https://archive-api.open-meteo.com/v1/archive?${params}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(25000)]) : AbortSignal.timeout(25000) });
    if (!res.ok) return null;
    const { daily } = (await res.json()) as { daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] } };
    const highs: number[] = [];
    const lows: number[] = [];
    let wet = 0;
    daily.time.forEach((t, i) => {
      const diff = Math.abs(Date.parse(`2001-${t.slice(5)}T12:00:00Z`) - base) / 86400000;
      if (diff > 6 || daily.temperature_2m_max[i] == null) return;
      highs.push(daily.temperature_2m_max[i]);
      lows.push(daily.temperature_2m_min[i]);
      if ((daily.precipitation_sum[i] ?? 0) >= 1) wet++;
    });
    if (!highs.length) return null;
    const mean = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
    return { high: mean(highs), low: mean(lows), max: Math.round(Math.max(...highs)), wetDays: Math.round((wet / highs.length) * 100), years: `${first}–${year - 1}` };
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

export type { TripStop };
