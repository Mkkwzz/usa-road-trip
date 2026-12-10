// Модель поездки. Один и тот же формат у встроенного примера и у поездок пользователя.
import type { LngLat } from '../lib/geo';

export type StopKind = 'airport' | 'city' | 'park' | 'nature' | 'landmark' | 'beach';

export interface Photo {
  url: string;
  width: number;
  height: number;
  author: string;
  license: string;
  licenseUrl: string;
  page: string;
}

export interface Climate {
  high: number;
  low: number;
  max: number;
  wetDays: number; // процент дней с дождём
  years: string;
}

export type Station = [mile: number, name: string, lng: number, lat: number];

export interface TripStop {
  id: string;
  name: string;
  kind: StopKind;
  state: string; // двухбуквенный код штата, например CA
  note: string;
  coords: LngLat;
  address: string;
  photos: Photo[];
  fact?: string;
  wiki?: string; // статья английской Википедии
  park?: string; // название национального парка
  sunset?: boolean;
}

export interface Drive {
  miles: number;
  hours: number;
  line: LngLat[];
  profile: [number, number, number][]; // lng, lat, высота в метрах; пусто, если высоты недоступны
  approx?: boolean; // дорога не построена, показана прямая линия
}

export interface TripDay {
  n: number;
  title: string;
  date: string; // ГГГГ-ММ-ДД
  stops: string[];
  planMiles?: string;
  planHours?: string;
  tasks: string[];
  tip?: string;
  warning?: string;
  night?: string;
  nightAt?: string; // остановка, у которой ставится щит ночёвки
  drive: Drive;
  key: string; // ключ дороги дня, по нему хранятся заправки
}

/** Запасной вариант дня: закрытый перевал, жара. Есть только у встроенного примера. */
export interface Alternative {
  flag: 'tiogaClosed' | 'skipDeathValley';
  day: number;
  label: string;
  title: string;
  stops: string[];
  task: string;
  warning: string;
  drive: Drive;
  key: string;
}

export interface Trip {
  id: string;
  name: string;
  subtitle: string;
  builtin?: boolean;
  start: string; // дата первого дня
  people: number;
  mpg: number;
  stops: Record<string, TripStop>;
  days: TripDay[];
  alternatives: Alternative[];
  flights: LngLat[][]; // перелёты, которые рисуются пунктирной дугой
  extras: { climate: Record<string, Climate>; fuel: Record<string, Station[]> };
  createdAt: number;
}
