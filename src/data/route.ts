import generated from './route.generated.json';
import { ALTERNATIVES, DAYS, STOPS, type Day } from './trip';
import { greatCircle, type LngLat } from '../lib/geo';

export interface Drive {
  miles: number;
  hours: number;
  line: LngLat[];
  profile: [number, number, number][]; // lng, lat, высота в метрах
}

const data = generated as unknown as {
  places: Record<string, { lng: number; lat: number; found: string }>;
  drives: Record<string, Drive>;
};

export const coordsOf = (stopId: string): LngLat => [data.places[stopId].lng, data.places[stopId].lat];
// Точки, найденные по номеру дома: первым идёт название случайного заведения, его убираем.
const BY_HOUSE_NUMBER = ['hollywood', 'walkoffame', 'grove'];
export const addressOf = (stopId: string) => {
  const found = data.places[stopId].found;
  return BY_HOUSE_NUMBER.includes(stopId) ? found.slice(found.indexOf(', ') + 2) : found;
};

export interface RouteFlags {
  tiogaClosed: boolean;
  skipDeathValley: boolean;
}

export interface ActiveDay extends Day {
  drive: Drive;
  key: string; // ключ дороги: d5 или d11_alt
}

/** Дни с учётом включённых замен маршрута. */
export function activeDays(flags: RouteFlags): ActiveDay[] {
  return DAYS.map((day) => {
    const key = `d${day.n}`;
    const alt = ALTERNATIVES[key as keyof typeof ALTERNATIVES];
    if (alt && flags[alt.flag]) {
      return {
        ...day,
        title: alt.title,
        stops: alt.stops,
        planMiles: undefined,
        planHours: undefined,
        tasks: [alt.task],
        warning: alt.warning,
        tip: undefined,
        drive: data.drives[`${key}_alt`],
        key: `${key}_alt`,
      };
    }
    return { ...day, drive: data.drives[key], key };
  });
}

export const stopsOfRoute = (days: ActiveDay[]) => [...new Set(days.flatMap((d) => d.stops))].map((id) => STOPS[id]);

export const fullLine = (days: ActiveDay[]): LngLat[] => days.flatMap((d) => d.drive.line);

export const totalMiles = (days: ActiveDay[]) => days.reduce((sum, d) => sum + d.drive.miles, 0);

export const flightArc = greatCircle(coordsOf('was'), coordsOf('las'));
