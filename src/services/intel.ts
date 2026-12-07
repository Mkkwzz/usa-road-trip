// Дорожная помощь на реальных данных: заправки вдоль дороги, паузы для отдыха, климат и погода.
import generated from '../data/extras.generated.json';
import type { LngLat } from '../lib/geo';

export interface Climate {
  high: number;
  low: number;
  max: number;
  wetDays: number; // процент дней с дождём
  years: string;
}

export type Station = [mile: number, name: string, lng: number, lat: number];

const data = generated as unknown as { climate: Record<string, Climate>; fuel: Record<string, Station[]> };

export const climateOf = (stopId: string): Climate | undefined => data.climate[stopId];
export const stationsOf = (driveKey: string): Station[] | undefined => data.fuel[driveKey];

/** Самый длинный участок без заправки у дороги. Концы дня тоже считаются границами. */
export function longestGap(stationMiles: number[], total: number) {
  const marks = [0, ...[...stationMiles].sort((a, b) => a - b), total];
  let gap = { from: 0, to: 0 };
  for (let i = 1; i < marks.length; i++) {
    if (marks[i] - marks[i - 1] > gap.to - gap.from) gap = { from: marks[i - 1], to: marks[i] };
  }
  return { from: Math.round(gap.from), to: Math.round(gap.to), miles: Math.round(gap.to - gap.from) };
}

/** Паузы примерно каждые два часа руля, по возможности у заправки. */
export function restStops(totalMiles: number, hours: number, stations: Station[], everyHours = 2) {
  const result: { mile: number; hour: number; name?: string; coords?: LngLat }[] = [];
  if (hours <= everyHours * 1.25) return result;
  const speed = totalMiles / hours;
  for (let hour = everyHours; hour < hours - 0.5; hour += everyHours) {
    const mark = speed * hour;
    const near = stations
      .filter((s) => Math.abs(s[0] - mark) < speed * 0.4)
      .sort((a, b) => Math.abs(a[0] - mark) - Math.abs(b[0] - mark))[0];
    result.push(
      near
        ? { mile: Math.round(near[0]), hour, name: near[1], coords: [near[2], near[3]] }
        : { mile: Math.round(mark), hour },
    );
  }
  return result;
}

export interface Forecast {
  high: number;
  low: number;
  rain: number;
}

/** Прогноз есть только на ближайшие 16 дней, дальше возвращает null. */
export async function forecast([lng, lat]: LngLat, date: string, signal?: AbortSignal): Promise<Forecast | null> {
  const ahead = (Date.parse(date) - Date.now()) / 86400000;
  if (ahead < -1 || ahead > 15) return null;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=${date}&end_date=${date}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const { daily } = await res.json();
  return { high: Math.round(daily.temperature_2m_max[0]), low: Math.round(daily.temperature_2m_min[0]), rain: daily.precipitation_probability_max[0] ?? 0 };
}

/** Действующие сейчас предупреждения Национальной метеослужбы США. */
export async function alerts([lng, lat]: LngLat, signal?: AbortSignal): Promise<{ event: string; headline: string }[]> {
  const res = await fetch(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lng.toFixed(4)}`, { signal });
  if (!res.ok) return [];
  const json = await res.json();
  return (json.features as { properties: { event: string; headline: string } }[]).map((f) => ({ event: f.properties.event, headline: f.properties.headline }));
}

export const ROAD_LINKS = [
  { label: 'Дороги Калифорнии: Caltrans QuickMap', url: 'https://quickmap.dot.ca.gov' },
  { label: 'Дороги Аризоны: AZ511', url: 'https://az511.gov' },
  { label: 'Дороги Невады: NVRoads', url: 'https://www.nvroads.com' },
  { label: 'Tioga Road и Yosemite: NPS', url: 'https://www.nps.gov/yose/planyourvisit/conditions.htm' },
  { label: 'Death Valley: NPS', url: 'https://www.nps.gov/deva/planyourvisit/conditions.htm' },
  { label: 'Цены на бензин: AAA', url: 'https://gasprices.aaa.com' },
];
