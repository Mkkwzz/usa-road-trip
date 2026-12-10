import type { LngLat } from '../lib/geo';
import { current } from '../trip/current';
import type { Drive, TripDay } from '../trip/model';

export type { Drive };

export const coordsOf = (stopId: string): LngLat => current.stops[stopId].coords;
export const addressOf = (stopId: string) => current.stops[stopId].address;

export interface RouteFlags {
  tiogaClosed: boolean;
  skipDeathValley: boolean;
}

export type ActiveDay = TripDay;

/** Дни с учётом включённых замен маршрута. У своих поездок замен нет. */
export function activeDays(flags: RouteFlags): ActiveDay[] {
  return current.days.map((day) => {
    const alt = current.alternatives.find((a) => a.day === day.n && flags[a.flag]);
    if (!alt) return day;
    return {
      ...day,
      title: alt.title,
      stops: alt.stops,
      planMiles: undefined,
      planHours: undefined,
      tasks: [alt.task],
      warning: alt.warning,
      tip: undefined,
      drive: alt.drive,
      key: alt.key,
    };
  });
}

export const stopsOfRoute = (days: ActiveDay[]) => [...new Set(days.flatMap((d) => d.stops))].map((id) => current.stops[id]);

export const fullLine = (days: ActiveDay[]): LngLat[] => days.flatMap((d) => d.drive.line);

export const totalMiles = (days: ActiveDay[]) => days.reduce((sum, d) => sum + d.drive.miles, 0);

export const tripFlights = (): LngLat[][] => current.flights;
